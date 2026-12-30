import type { BaseEntity } from '@/core/types';
import { mergeDuplicateTags } from '@/core/services/tags';
import { COLLECTIONS, type CollectionInfo } from '@/core/store';
import { abortCalls, callApi, SyncError, type Change, type SyncResult } from './api';
import {
  emptyState, markSynced, readConfig, readState, saveConfig, useSync, watchConfig, writeState, type SyncConfig, type SyncState,
} from './config';
import { syncImages } from './images';

/*
 * 同步流程：上傳有改過的 → 下載別台改過的 → 圖片。
 * 本機資料永遠是使用者看到的版本，同步在背景進行，離線時照常使用。
 * 每一步都可以重複執行，中途斷線下次接著做，不會重複或遺漏。
 */

const BATCH_COUNT = 100;
const BATCH_CHARS = 1_000_000;
const EDIT_DELAY_MS = 3_000;
/** 畫面開著時多久抓一次別台裝置的變更。Apps Script 每天約有 90 分鐘額度，這個頻率一天開 8 小時也夠用 */
const INTERVAL_MS = 30_000;
const FAILURES_BEFORE_ALERT = 3;

/** 比較用的更新時間，縮短以節省空間 */
const stamp = (item: BaseEntity) => Date.parse(item.updatedAt).toString(36);

/** 試算表「標題」欄顯示的文字，只給人看 */
function titleOf(item: BaseEntity): string {
  const { title, name, content } = item as { title?: string; name?: string; content?: string };
  return (title ?? name ?? content ?? '').split('\n')[0]!;
}

const toChange = (collection: string, item: BaseEntity): Change => ({
  collection, id: item.id, updatedAt: item.updatedAt, deletedAt: item.deletedAt,
  title: titleOf(item), json: JSON.stringify(item),
});

async function readLocal(): Promise<{ info: CollectionInfo; item: BaseEntity }[]> {
  const lists = await Promise.all(COLLECTIONS.map((c) => c.repository.list({ includeDeleted: true })));
  return COLLECTIONS.flatMap((info, i) => lists[i]!.map((item) => ({ info, item })));
}

function takeBatch(changes: Change[]): Change[] {
  let chars = 0;
  const end = changes.findIndex((c, i) => i >= BATCH_COUNT || (i > 0 && (chars += c.json.length) > BATCH_CHARS));
  return end === -1 ? changes : changes.slice(0, end);
}

/** 依種類整理下載的資料；格式不符的（來自較新的版本）略過 */
function parseRecords(records: SyncResult['records']) {
  const groups = new Map<CollectionInfo, BaseEntity[]>();
  let skipped = false;
  for (const record of records) {
    const info = COLLECTIONS.find((c) => c.name === record.collection);
    let data: unknown;
    try {
      data = JSON.parse(record.json);
    } catch {
      // 內容被手動改壞，視為讀不懂
    }
    const parsed = info?.schema.safeParse(data);
    if (!info || !parsed?.success) skipped = true;
    else groups.set(info, [...(groups.get(info) ?? []), parsed.data]);
  }
  return { groups, skipped };
}

async function applyRecords(groups: Map<CollectionInfo, BaseEntity[]>, state: SyncState) {
  for (const [info, items] of groups) {
    const local = new Map((await info.repository.list({ includeDeleted: true })).map((x) => [x.id, x]));
    // 下載途中使用者又改了同一筆時，保留較新的本機版本，下一輪會上傳
    const newer = items.filter((x) => x.updatedAt >= (local.get(x.id)?.updatedAt ?? ''));
    const changed = newer.filter((x) => JSON.stringify(x) !== JSON.stringify(local.get(x.id)));
    if (changed.length > 0) {
      await info.repository.replaceMany(changed);
      await info.store.getState().load();
    }
    for (const item of newer) state.synced[item.id] = stamp(item);
  }
}

/** 使用者在途中中斷連線、換了試算表或匯入備份 */
class Cancelled extends Error {}

let firstRun = true;

async function run(config: SyncConfig, onlyIfChanged: boolean) {
  const isCurrent = () => {
    const now = readConfig();
    return !!now && !now.paused && now.url === config.url && now.key === config.key;
  };
  let state = readState();
  if (firstRun && state.skipped) state = { ...state, cursor: 0, skipped: false };
  firstRun = false;

  const attempted = new Set<string>();
  let tagsChanged = false;
  for (let round = 0; ; round++) {
    const local = await readLocal();
    if (local.length === 0 && Object.keys(state.synced).length > 0) {
      // 刪除的資料也會留著，所以完全空白代表瀏覽器把資料清掉了，要從雲端重新下載
      state = emptyState();
    }
    const pending = local
      .filter(({ item }) => state.synced[item.id] !== stamp(item) && !attempted.has(item.id + stamp(item)))
      .map(({ info, item }) => toChange(info.name, item));
    if (onlyIfChanged && round === 0 && pending.length === 0) return;

    const batch = takeBatch(pending);
    const result = await callApi(config, 'sync', { since: state.cursor, changes: batch });
    if (!isCurrent()) throw new Cancelled();

    if (state.storeId && state.storeId !== result.storeId) {
      // 試算表的分頁換過了，從頭比對一次
      state = { ...emptyState(), storeId: result.storeId };
      attempted.clear();
      continue;
    }
    state.storeId = result.storeId;

    for (const change of batch) {
      const sent = Date.parse(change.updatedAt).toString(36);
      attempted.add(change.id + sent);
      if (result.accepted.includes(change.id)) state.synced[change.id] = sent;
    }
    const { groups, skipped } = parseRecords(result.records);
    await applyRecords(groups, state);
    tagsChanged ||= [...groups.keys()].some((c) => c.name === 'tags');
    state.skipped ||= skipped;
    state.cursor = result.cursor;
    writeState(state);

    if (!result.more && batch.length === pending.length) break;
  }
  // 兩台裝置各自建立過同名標籤時合併；產生的變更會觸發下一次同步
  if (tagsChanged) await mergeDuplicateTags();

  await syncImages(config, state, () => isCurrent() && writeState(state), isCurrent);
  if (!isCurrent()) throw new Cancelled();
  markSynced(new Date().toISOString());
  if (state.skipped) {
    useSync.setState({ error: '有些資料來自較新的版本，請重新整理頁面更新程式。', needsAttention: true });
  }
}

/** 同一個瀏覽器開多個分頁時，一次只讓一個分頁同步 */
async function withLock(task: () => Promise<void>) {
  if (!navigator.locks) return task();
  await navigator.locks.request('growth-os-sync', { ifAvailable: true }, async (lock) => {
    if (lock) await task();
  });
}

let running: Promise<void> | null = null;
let failures = 0;

/** 立即同步。失敗不會丟出錯誤，原因記在 useSync 的 error */
export function syncNow({ onlyIfChanged = false } = {}): Promise<void> {
  if (running) return running;
  const config = readConfig();
  if (!config || config.paused) return Promise.resolve();
  useSync.setState({ phase: 'syncing' });
  running = withLock(() => run(config, onlyIfChanged))
    .then(() => {
      failures = 0;
    })
    .catch((error: Error) => {
      if (error instanceof Cancelled) return;
      failures++;
      // 不是連線問題（例如空間已滿、資料讀不出來）時，重試也沒用
      const needsUser = !(error instanceof SyncError) || error.needsUser;
      useSync.setState({
        error: error.message,
        needsAttention: needsUser || (navigator.onLine && failures >= FAILURES_BEFORE_ALERT),
      });
    })
    .finally(() => {
      running = null;
      useSync.setState({ phase: 'idle' });
    });
  return running;
}

/** 測試連線，成功後儲存並做第一次同步 */
export async function connect(url: string, key: string): Promise<void> {
  await callApi({ url, key }, 'ping', {});
  saveConfig({ url, key, paused: false });
  await running; // 舊設定的同步會自己取消
  await syncNow();
}

/** 停止同步。這台裝置與試算表上的資料都會保留 */
export const disconnect = () => saveConfig(null);

/**
 * 匯入備份後恢復同步。
 * merge：兩邊合併，同一筆以較新的為準
 * overwrite：以這台裝置為準，雲端多出來的資料標記為刪除
 */
export async function resumeSync(mode: 'merge' | 'overwrite'): Promise<void> {
  const config = readConfig();
  if (!config) return;
  if (mode === 'overwrite') {
    const remote: SyncResult['records'] = [];
    for (let since = 0, more = true; more; ) {
      const page = await callApi(config, 'sync', { since, changes: [] });
      remote.push(...page.records);
      ({ cursor: since, more } = page);
    }
    const { groups } = parseRecords(remote);
    for (const info of COLLECTIONS) {
      const local = await info.repository.list({ includeDeleted: true });
      const onCloud = groups.get(info) ?? [];
      // 要比雲端的任何版本都新，才會被接受
      const now = new Date(Math.max(Date.now(), ...onCloud.map((x) => Date.parse(x.updatedAt) + 1))).toISOString();
      const ids = new Set(local.map((x) => x.id));
      const extra = onCloud.filter((x) => !ids.has(x.id)).map((x) => ({ ...x, deletedAt: x.deletedAt ?? now }));
      const next = [...local, ...extra].map((x) => ({ ...x, updatedAt: now }));
      if (next.length > 0) await info.repository.replaceMany(next);
      await info.store.getState().load();
    }
  }
  saveConfig({ ...config, paused: false });
  await running;
  await syncNow();
}

/** 啟動自動同步：開啟時、切回來時、恢復連線時、編輯後幾秒，以及固定間隔 */
export function startAutoSync(): () => void {
  let editTimer: ReturnType<typeof setTimeout> | undefined;
  const pushSoon = () => {
    if (!readConfig()) return;
    clearTimeout(editTimer);
    editTimer = setTimeout(async () => {
      await running; // 等進行中的那次結束，才不會漏掉剛才的編輯
      await syncNow({ onlyIfChanged: true });
    }, EDIT_DELAY_MS);
  };
  const onVisibility = async () => {
    if (document.hidden) {
      await syncNow({ onlyIfChanged: true }); // 離開前把還沒上傳的送出
      return;
    }
    // 離開時還沒完成的同步可能已經被凍結，放棄後重新開始；每一步都能重做，不會遺漏
    if (running) {
      abortCalls();
      await running;
    }
    await syncNow();
  };
  const onOnline = () => void syncNow();
  const interval = setInterval(() => {
    if (!document.hidden) void syncNow();
  }, INTERVAL_MS);
  const stops = [watchConfig(), ...COLLECTIONS.map(({ store }) => store.subscribe(pushSoon))];
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('online', onOnline);
  void syncNow();
  return () => {
    clearTimeout(editTimer);
    clearInterval(interval);
    stops.forEach((stop) => stop());
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('online', onOnline);
  };
}
