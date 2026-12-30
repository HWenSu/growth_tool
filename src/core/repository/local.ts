import { z } from 'zod';
import type { BaseEntity } from '@/core/types';
import { changeText, FORMAT_VERSION, markPending, onTextChange, readText, serialize } from './db';
import { DataUnreadableError, type Repository } from './types';

/** 把一種資料存在這個瀏覽器裡 */
export class LocalRepository<T extends BaseEntity> implements Repository<T> {
  /** 上次讀寫的內容。沒有被改過就不用重新解析整份資料，存檔才不會越來越慢 */
  private cache: { raw: string; items: T[] } | null = null;
  private readonly file: z.ZodType<{ version: number; items: T[] }>;
  /** 依呼叫順序一件一件做，後面的讀取一定看得到前面的寫入 */
  private last: Promise<unknown> = Promise.resolve();

  /** 排隊中、還沒開始寫的編輯。資料很多時連續打字，合成一次寫入才跟得上 */
  private batch: { items: T[]; saved: Promise<void> } | null = null;

  constructor(
    private readonly collection: string,
    private readonly schema: z.ZodType<T>,
  ) {
    this.file = z.object({ version: z.literal(FORMAT_VERSION), items: z.array(schema) });
  }

  async list({ includeDeleted = false } = {}): Promise<T[]> {
    const items = await this.enqueue(async () => this.parse(await readText(this.collection)));
    return includeDeleted ? [...items] : items.filter((item) => item.deletedAt === null);
  }

  async upsertMany(items: T[]): Promise<void> {
    const valid = items.map((item) => this.schema.parse(item));
    if (valid.length === 0) return;
    const clear = markPending(this.collection, valid);
    try {
      if (this.batch) this.batch.items.push(...valid);
      else {
        const items = [...valid];
        const saved = this.change((byId) => {
          for (const item of items) byId.set(item.id, { ...item, updatedAt: laterThan(byId.get(item.id), item.updatedAt) });
        });
        this.batch = { items, saved };
      }
      await this.batch.saved;
    } finally {
      clear();
    }
  }

  async replaceMany(items: T[]): Promise<void> {
    const valid = items.map((item) => this.schema.parse(item));
    await this.change((byId) => {
      for (const item of valid) {
        // 寫入前使用者又改了同一筆時，保留較新的本機版本
        if (item.updatedAt >= (byId.get(item.id)?.updatedAt ?? '')) byId.set(item.id, item);
      }
    });
  }

  subscribe(onChange: () => void): () => void {
    return onTextChange(this.collection, onChange);
  }

  private enqueue<R>(task: () => Promise<R>): Promise<R> {
    const result = this.last.then(task);
    this.last = result.catch(() => {});
    return result;
  }

  /** 每次都以最新存著的內容合併，才不會蓋掉另一個分頁剛存的資料 */
  private change(apply: (byId: Map<string, T>) => void): Promise<void> {
    return this.enqueue(async () => {
      this.batch = null; // 輪到了，之後的編輯放到下一批；這次失敗也不影響下一批
      let next: { raw: string; items: T[] } | null = null;
      await changeText(this.collection, (raw) => {
        const byId = new Map(this.parse(raw).map((item) => [item.id, item]));
        apply(byId);
        const items = [...byId.values()];
        next = { raw: serialize(items), items };
        return next.raw;
      });
      this.cache = next; // 確定寫入後才記住
    });
  }

  private parse(raw: string | undefined): T[] {
    if (raw === undefined) return [];
    if (raw === this.cache?.raw) return this.cache.items;
    try {
      const { items } = this.file.parse(JSON.parse(raw));
      this.cache = { raw, items };
      return items;
    } catch (error) {
      throw new DataUnreadableError(this.collection, raw, error);
    }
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
