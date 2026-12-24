import { create } from 'zustand';

/*
 * 同步設定與進度，只存在這台裝置，不會進備份檔，也不會寫進程式碼。
 */

export interface SyncConfig {
  url: string;
  key: string;
  /** 匯入備份後會暫停，等使用者決定要合併還是覆蓋 */
  paused: boolean;
}

/** 目前同步到哪裡 */
export interface SyncState {
  /** 試算表分頁的 ID；分頁被刪掉重建時會不同，需要重新上傳全部 */
  storeId: string;
  /** 已經下載到第幾版 */
  cursor: number;
  /** 每筆資料已同步的更新時間；與目前不同就代表需要上傳 */
  synced: Record<string, string>;
  /** 已經上傳到雲端硬碟的圖片 */
  images: string[];
  /** 有讀不懂的資料（來自較新的版本），程式更新後要重新下載 */
  skipped: boolean;
}

const CONFIG_KEY = 'growth-os:sync';
const STATE_KEY = 'growth-os:syncState';
const LAST_KEY = 'growth-os:lastSync';
export const emptyState = (): SyncState => ({ storeId: '', cursor: 0, synced: {}, images: [], skipped: false });

function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

export const readConfig = () => readJson<SyncConfig>(CONFIG_KEY);
export const readState = (): SyncState => ({ ...emptyState(), ...readJson<SyncState>(STATE_KEY) });

/** 進度存不了也沒關係，下次會從上一個進度重做，結果相同 */
export function writeState(state: SyncState) {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // 空間已滿
  }
}

interface SyncStatus {
  config: SyncConfig | null;
  phase: 'idle' | 'syncing';
  /** 上一次同步失敗的原因，成功後清除 */
  error: string | null;
  /** 需要使用者處理，或已經連續失敗多次 */
  needsAttention: boolean;
  lastSyncedAt: string | null;
}

export const useSync = create<SyncStatus>(() => ({
  config: readConfig(), phase: 'idle', error: null, needsAttention: false,
  lastSyncedAt: localStorage.getItem(LAST_KEY),
}));

export function markSynced(iso: string) {
  try {
    localStorage.setItem(LAST_KEY, iso);
  } catch {
    // 只是顯示用
  }
  useSync.setState({ lastSyncedAt: iso, error: null, needsAttention: false });
}

/** 更換設定，並忘記先前的進度 */
export function saveConfig(config: SyncConfig | null) {
  localStorage.removeItem(STATE_KEY);
  if (config) localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  else {
    localStorage.removeItem(CONFIG_KEY);
    localStorage.removeItem(LAST_KEY);
  }
  useSync.setState({
    config, error: null, needsAttention: false, ...(config ? {} : { lastSyncedAt: null }),
  });
}

/** 匯入備份前呼叫，避免還原的內容馬上被雲端的版本蓋掉 */
export function pauseSync() {
  const config = readConfig();
  if (config) saveConfig({ ...config, paused: true });
}

/** 其他分頁連線、中斷或完成同步時跟著更新 */
export function watchConfig(): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === CONFIG_KEY || e.key === null) useSync.setState({ config: readConfig() });
    if (e.key === LAST_KEY && e.newValue) useSync.setState({ lastSyncedAt: e.newValue, error: null, needsAttention: false });
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

// ── 連線碼：把網址與金鑰合成一串，第二台裝置只要貼一次 ──

const CODE_PREFIX = 'growth-os-sync:';

export const toConnectCode = ({ url, key }: SyncConfig) => CODE_PREFIX + btoa(`${key} ${url}`);

export function parseConnectCode(text: string): { url: string; key: string } | null {
  if (!text.trim().startsWith(CODE_PREFIX)) return null;
  try {
    const [key, url] = atob(text.trim().slice(CODE_PREFIX.length)).split(' ');
    return key && url ? { key, url } : null;
  } catch {
    return null;
  }
}

/** 檢查部署網址，有問題時回傳說明 */
export function checkUrl(url: string): string | null {
  if (/^https:\/\/script\.google\.com\/(a\/)?macros\/([^/]+\/)?s\/[\w-]+\/exec$/.test(url)) return null;
  if (/\/dev$/.test(url)) return '這是測試用的網址。請使用「部署」後得到、結尾是 /exec 的網址。';
  return '請貼上部署後得到的網址，開頭是 https://script.google.com，結尾是 /exec。';
}
