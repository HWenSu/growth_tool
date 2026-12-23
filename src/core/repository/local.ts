import { z } from 'zod';
import type { BaseEntity } from '@/core/types';
import { DataUnreadableError, StorageFullError, type Repository } from './types';

export const STORAGE_PREFIX = 'growth-os:data:';
/** 資料格式有「無法靠預設值補齊」的改變時才加 1，並撰寫轉換程式 */
const FORMAT_VERSION = 1;

/** 把一種資料存成 localStorage 裡的一個 key */
export class LocalRepository<T extends BaseEntity> implements Repository<T> {
  private readonly key: string;
  private readonly file: z.ZodType<{ version: number; items: T[] }>;

  constructor(
    private readonly collection: string,
    private readonly schema: z.ZodType<T>,
  ) {
    this.key = STORAGE_PREFIX + collection;
    this.file = z.object({ version: z.literal(FORMAT_VERSION), items: z.array(schema) });
  }

  async list({ includeDeleted = false } = {}): Promise<T[]> {
    const items = this.read();
    return includeDeleted ? items : items.filter((item) => item.deletedAt === null);
  }

  async upsertMany(items: T[]): Promise<void> {
    // 每次都重新讀取再合併，才不會蓋掉另一個分頁剛存的資料
    const byId = new Map(this.read().map((item) => [item.id, item]));
    for (const item of items) byId.set(item.id, this.schema.parse(item));
    this.write([...byId.values()]);
  }

  async remove(id: string): Promise<void> {
    const now = new Date().toISOString();
    this.write(
      this.read().map((item) => (item.id === id ? { ...item, deletedAt: now, updatedAt: now } : item)),
    );
  }

  subscribe(onChange: () => void): () => void {
    // storage 事件只在「其他分頁」修改時觸發；key 為 null 代表整個被清空
    const handler = (e: StorageEvent) => {
      if (e.key === this.key || e.key === null) onChange();
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }

  private read(): T[] {
    const raw = localStorage.getItem(this.key);
    if (raw === null) return [];
    try {
      return this.file.parse(JSON.parse(raw)).items;
    } catch (error) {
      throw new DataUnreadableError(this.collection, error);
    }
  }

  private write(items: T[]): void {
    try {
      localStorage.setItem(this.key, JSON.stringify({ version: FORMAT_VERSION, items }));
    } catch (error) {
      if (error instanceof DOMException && /quota/i.test(error.name)) throw new StorageFullError(error);
      throw error;
    }
  }
}

/** 多數瀏覽器的 localStorage 上限約為 500 萬個字元 */
export const LOCAL_CHAR_LIMIT = 5_000_000;

/** localStorage 目前存了多少字元 */
export function localCharsUsed(): number {
  let chars = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)!;
    chars += key.length + (localStorage.getItem(key)?.length ?? 0);
  }
  return chars;
}
