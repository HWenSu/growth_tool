import { z } from 'zod';
import type { BaseEntity } from '@/core/types';
import { DataUnreadableError, StorageFullError, type Repository } from './types';

export const STORAGE_PREFIX = 'growth-os:data:';
/** 資料格式有「無法靠預設值補齊」的改變時才加 1，並撰寫轉換程式 */
const FORMAT_VERSION = 1;

/** 把一種資料存成 localStorage 裡的一個 key */
export class LocalRepository<T extends BaseEntity> implements Repository<T> {
  private readonly key: string;
  /** 上次讀寫的內容。沒有被改過就不用重新解析整份資料，存檔才不會越來越慢 */
  private cache: { raw: string; items: T[] } | null = null;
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
    return includeDeleted ? [...items] : items.filter((item) => item.deletedAt === null);
  }

  async upsertMany(items: T[]): Promise<void> {
    // 每次都重新讀取再合併，才不會蓋掉另一個分頁剛存的資料
    const byId = new Map(this.read().map((item) => [item.id, item]));
    for (const item of items) {
      const updatedAt = laterThan(byId.get(item.id), item.updatedAt);
      byId.set(item.id, this.schema.parse({ ...item, updatedAt }));
    }
    this.write([...byId.values()]);
  }

  async replaceMany(items: T[]): Promise<void> {
    const byId = new Map(this.read().map((item) => [item.id, item]));
    for (const item of items) byId.set(item.id, this.schema.parse(item));
    this.write([...byId.values()]);
  }

  async remove(id: string): Promise<void> {
    const now = new Date().toISOString();
    this.write(
      this.read().map((item) => (item.id === id ? { ...item, deletedAt: now, updatedAt: laterThan(item, now) } : item)),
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
    if (raw === this.cache?.raw) return this.cache.items;
    try {
      const { items } = this.file.parse(JSON.parse(raw));
      this.cache = { raw, items };
      return items;
    } catch (error) {
      throw new DataUnreadableError(this.collection, raw, error);
    }
  }

  private write(items: T[]): void {
    const raw = serialize(items);
    setItem(this.key, raw);
    this.cache = { raw, items };
  }
}

/**
 * 新版本的更新時間一定要比舊版本晚，同步時才不會被當成舊資料。
 * 兩台裝置的時鐘可能差幾分鐘，所以不能只看現在時間。
 */
const laterThan = (previous: BaseEntity | undefined, updatedAt: string) =>
  previous && previous.updatedAt >= updatedAt
    ? new Date(Date.parse(previous.updatedAt) + 1).toISOString()
    : updatedAt;

/** 一種資料實際寫進 localStorage 的內容 */
export const serialize = (items: unknown[]) => JSON.stringify({ version: FORMAT_VERSION, items });

function setItem(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    if (error instanceof DOMException && /quota/i.test(error.name)) throw new StorageFullError(error);
    throw error;
  }
}

/** 一次取代多種資料。任何一種寫入失敗，就全部還原成原本的內容 */
export function replaceCollections(contents: Record<string, string>): void {
  const keys = Object.keys(contents).map((name) => STORAGE_PREFIX + name);
  const previous = keys.map((key) => [key, localStorage.getItem(key)] as const);
  const clear = () => keys.forEach((key) => localStorage.removeItem(key));
  try {
    clear(); // 先清空再寫入，新舊資料才不會同時佔用空間
    for (const [name, content] of Object.entries(contents)) setItem(STORAGE_PREFIX + name, content);
  } catch (error) {
    clear();
    for (const [key, content] of previous) if (content !== null) localStorage.setItem(key, content);
    throw error;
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
