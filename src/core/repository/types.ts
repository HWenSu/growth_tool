import type { BaseEntity } from '@/core/types';

/**
 * 資料存取的統一介面。畫面與 store 只認得這個介面，
 * 之後要接 Google Sheets 或 Firebase，只需要再寫一個符合它的實作。
 */
export interface Repository<T extends BaseEntity> {
  /** 預設不含已刪除的資料；備份與同步時才需要 includeDeleted */
  list(options?: { includeDeleted?: boolean }): Promise<T[]>;
  /** 有相同 ID 就更新，沒有就新增 */
  upsertMany(items: T[]): Promise<void>;
  /** 原樣寫入，不調整更新時間；只給同步使用 */
  replaceMany(items: T[]): Promise<void>;
  /** 軟刪除 */
  remove(id: string): Promise<void>;
  /** 資料在別處被改動時通知（例如另一個分頁），回傳取消訂閱的函式 */
  subscribe(onChange: () => void): () => void;
}

/** 已存的資料無法辨識。丟出這個錯誤時不會寫入任何東西，原始資料會保留 */
export class DataUnreadableError extends Error {
  constructor(
    collection: string,
    /** 原始內容，備份時會原封不動保留 */
    readonly raw: string,
    cause?: unknown,
  ) {
    super(`「${collection}」的資料無法讀取。為了避免覆蓋，已停止寫入，原始資料仍保留在瀏覽器中。`, { cause });
    this.name = 'DataUnreadableError';
  }
}

export class StorageFullError extends Error {
  constructor(cause?: unknown) {
    super('瀏覽器的儲存空間已滿，這次的變更沒有存入。', { cause });
    this.name = 'StorageFullError';
  }
}
