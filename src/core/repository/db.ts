import { StorageFullError } from './types';

/*
 * 文字資料存在 IndexedDB，每種資料一筆，內容是 { version, items } 的 JSON 文字。
 *
 * localStorage 只剩兩個用途：
 * 1. 舊版的資料（growth-os:data:*）。搬過來之後先留 7 天，期間舊版畫面若還有編輯，會依更新時間合併。
 * 2. 寫入中的內容（growth-os:pending:*）。IndexedDB 不是立即寫完，先記一份，剛改完就關掉分頁時下次能補上。
 */

export const LEGACY_PREFIX = 'growth-os:data:';
const PENDING_PREFIX = 'growth-os:pending:';
const MOVED_KEY = 'growth-os:movedAt';
const KEEP_LEGACY_MS = 7 * 86_400_000;
/** 舊資料太大時不多留，否則 localStorage 沒有空間記錄其他東西 */
const LEGACY_CHAR_LIMIT = 3_000_000;

const DB_NAME = 'growth-os-data';
const STORE = 'collections';
const OPEN_TIMEOUT_MS = 10_000;
/** 資料格式有「無法靠預設值補齊」的改變時才加 1，並撰寫轉換程式 */
export const FORMAT_VERSION = 1;

/** 一種資料實際存進去的內容 */
export const serialize = (items: unknown[]) => JSON.stringify({ version: FORMAT_VERSION, items });

type Texts = Record<string, string>;

// ── 連線 ──────────────────────────────────────

let connection: Promise<IDBDatabase> | null = null;

function connect(): Promise<IDBDatabase> {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    // Safari 偶爾會一直沒有回應
    const timer = setTimeout(() => reject(new Error('timeout')), OPEN_TIMEOUT_MS);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      clearTimeout(timer);
      const db = request.result;
      db.onclose = () => (connection = null);
      db.onversionchange = () => {
        db.close();
        connection = null;
      };
      resolve(db);
    };
  }).catch((error) => {
    connection = null;
    throw error;
  });
  return connection;
}

/** 在同一個交易裡執行。work 的結果要等交易真的完成才回傳；work 丟出錯誤時不會寫入任何東西 */
function attempt<T>(db: IDBDatabase, mode: IDBTransactionMode, names: string[] | null, work: (texts: Texts, store: IDBObjectStore) => T): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    let result: T;
    let failure: unknown;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? tx.error);
    const run = (texts: Texts) => {
      try {
        result = work(texts, store);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    const texts: Texts = {};
    if (names) {
      let left = names.length;
      if (left === 0) run(texts);
      for (const name of names) {
        const request = store.get(name);
        request.onsuccess = () => {
          if (request.result !== undefined) texts[name] = request.result as string;
          if (--left === 0) run(texts);
        };
      }
      return;
    }
    const keys = store.getAllKeys();
    const values = store.getAll();
    values.onsuccess = () => {
      keys.result.forEach((key, i) => (texts[key as string] = values.result[i] as string));
      run(texts);
    };
  });
}

const isLostConnection = (error: unknown) =>
  error instanceof DOMException && ['InvalidStateError', 'UnknownError', 'AbortError'].includes(error.name);

async function transact<T>(mode: IDBTransactionMode, names: string[] | null, work: (texts: Texts, store: IDBObjectStore) => T): Promise<T> {
  for (let retried = false; ; retried = true) {
    try {
      return await attempt(await connect(), mode, names, work);
    } catch (error) {
      // iPhone 從背景切回來時，連線可能已經失效；重新連線再試一次
      if (isLostConnection(error) && !retried) {
        connection = null;
        continue;
      }
      if (error instanceof DOMException && error.name === 'QuotaExceededError') throw new StorageFullError(error);
      if (error instanceof DOMException || (error as Error)?.message === 'timeout') {
        throw new Error('無法使用瀏覽器的資料庫。資料沒有遺失，請關閉後重新開啟這個網站。', { cause: error });
      }
      throw error;
    }
  }
}

// ── 讀寫 ──────────────────────────────────────

export async function readText(name: string): Promise<string | undefined> {
  await prepare();
  return transact('readonly', [name], (texts) => texts[name]);
}

/** 讀取最新的內容再改寫，其他分頁無法在中間插入。change 回傳 null 表示不需要寫入 */
export async function changeText(name: string, change: (text: string | undefined) => string | null): Promise<void> {
  await prepare();
  const written = await transact('readwrite', [name], (texts, store) => {
    const next = change(texts[name]);
    if (next !== null) store.put(next, name);
    return next !== null;
  });
  if (written) channel?.postMessage([name]);
}

export async function readAllTexts(): Promise<Texts> {
  await prepare();
  return transact('readonly', null, (texts) => texts);
}

/** 一次取代全部資料；任何一種失敗，就全部維持原樣 */
export async function replaceAllTexts(contents: Texts): Promise<void> {
  await prepare();
  await transact('readwrite', [], (_, store) => {
    store.clear();
    for (const [name, text] of Object.entries(contents)) store.put(text, name);
  });
  // 舊的內容已經被取代，不能再合併回來
  for (const key of keysWith(LEGACY_PREFIX, PENDING_PREFIX)) localStorage.removeItem(key);
  channel?.postMessage(Object.keys(contents));
}

// ── 其他分頁的變更 ────────────────────────────

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(DB_NAME);

export function onTextChange(name: string, onChange: () => void): () => void {
  const onMessage = (e: MessageEvent) => {
    if ((e.data as string[]).includes(name)) onChange();
  };
  // 還沒更新的舊版分頁存到 localStorage 時，重新合併一次
  const onStorage = (e: StorageEvent) => {
    if (e.key !== LEGACY_PREFIX + name || e.newValue === null) return;
    prepared = null;
    onChange();
  };
  channel?.addEventListener('message', onMessage);
  window.addEventListener('storage', onStorage);
  return () => {
    channel?.removeEventListener('message', onMessage);
    window.removeEventListener('storage', onStorage);
  };
}

// ── 寫入中的內容 ──────────────────────────────

/** 立即記下要寫入的內容，回傳寫完後的清除函式 */
export function markPending(name: string, items: unknown[]): () => void {
  const key = `${PENDING_PREFIX}${name}:${crypto.randomUUID()}`;
  try {
    localStorage.setItem(key, serialize(items));
  } catch {
    // 記不下時仍會正常寫入，只是少了突然關閉的保護
  }
  return () => localStorage.removeItem(key);
}

// ── 啟動時：搬移舊資料、補上沒寫完的內容 ──────

const keysWith = (...prefixes: string[]) =>
  Object.keys(localStorage).filter((key) => prefixes.some((prefix) => key.startsWith(prefix)));

let prepared: Promise<void> | null = null;

/** 所有讀寫都會先等它完成，才不會把「還沒搬完」當成「沒有資料」 */
function prepare(): Promise<void> {
  prepared ??= importLocal().catch((error) => {
    prepared = null;
    throw error;
  });
  return prepared;
}

async function importLocal(): Promise<void> {
  const found = keysWith(LEGACY_PREFIX, PENDING_PREFIX).map((key) => ({
    key,
    legacy: key.startsWith(LEGACY_PREFIX),
    name: key.startsWith(LEGACY_PREFIX) ? key.slice(LEGACY_PREFIX.length) : key.slice(PENDING_PREFIX.length).split(':')[0]!,
    text: localStorage.getItem(key)!,
  }));
  if (found.length === 0) return;

  const names = [...new Set(found.map((f) => f.name))];
  const conflicts = await transact('readwrite', names, (texts, store) => {
    const failed = new Set<string>();
    // 先搬舊資料，再補上沒寫完的內容
    for (const { key, name, text } of [...found].sort((a, b) => Number(b.legacy) - Number(a.legacy))) {
      const next = mergeTexts(texts[name], text);
      if (next === null) failed.add(key);
      else if (next !== texts[name]) store.put((texts[name] = next), name);
    }
    return failed;
  });

  const legacy = found.filter((f) => f.legacy);
  const done = found.filter((f) => !f.legacy);
  if (legacy.length > 0 && legacyExpired(legacy.reduce((sum, f) => sum + f.text.length, 0))) done.push(...legacy);
  for (const { key, text } of done) {
    // 合併不了的，或剛才又被舊版分頁改過的，留到下次
    if (!conflicts.has(key) && localStorage.getItem(key) === text) localStorage.removeItem(key);
  }
}

function legacyExpired(chars: number): boolean {
  if (chars > LEGACY_CHAR_LIMIT) return true;
  const movedAt = localStorage.getItem(MOVED_KEY);
  if (movedAt) return Date.now() - Date.parse(movedAt) > KEEP_LEGACY_MS;
  try {
    localStorage.setItem(MOVED_KEY, new Date().toISOString());
    return false;
  } catch {
    return true; // 已經滿了，清掉才有空間
  }
}

interface Item {
  id: string;
  updatedAt: string;
}

function parseItems(text: string): Item[] | null {
  try {
    const { version, items } = JSON.parse(text) as { version: number; items: Item[] };
    return version === FORMAT_VERSION && Array.isArray(items) ? items : null;
  } catch {
    return null;
  }
}

/** 同一筆以較新的為準。任一邊讀不懂時回傳 null；還沒有資料時原樣搬移，讀不懂的內容也會保留 */
function mergeTexts(current: string | undefined, incoming: string): string | null {
  if (current === undefined || current === incoming) return incoming;
  const items = parseItems(current);
  const others = parseItems(incoming);
  if (!items || !others) return null;
  const byId = new Map(items.map((item) => [item.id, item]));
  const newer = others.filter((item) => item.updatedAt > (byId.get(item.id)?.updatedAt ?? ''));
  if (newer.length === 0) return current;
  for (const item of newer) byId.set(item.id, item);
  return serialize([...byId.values()]);
}
