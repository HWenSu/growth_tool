import type { z } from 'zod';
import { create } from 'zustand';
import type { Repository } from '@/core/repository/types';
import type { BaseEntity } from '@/core/types';
import { newId } from '@/core/utils/id';

type Managed = 'id' | 'createdAt' | 'updatedAt' | 'deletedAt';
/** 對 union 的每個成員分別 Omit，保留 period 與 periodKey 這類配對關係 */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export interface CollectionState<T extends BaseEntity, Input> {
  /** 未刪除的資料 */
  items: T[];
  status: 'idle' | 'ready' | 'error';
  error: Error | null;
  load: () => Promise<void>;
  /**
   * 只需填必要欄位，其餘用預設值。
   * 通常不需要指定 id；同一件事可能被多個分頁重複寫入時才指定，相同 id 只會有一筆。
   */
  add: (input: DistributiveOmit<Input, Managed>, id?: string) => Promise<T>;
  /** 一次新增多筆，只寫入一次 */
  addMany: (inputs: DistributiveOmit<Input, Managed>[]) => Promise<T[]>;
  update: (id: string, patch: Partial<DistributiveOmit<T, Managed>>) => Promise<void>;
  /** 一次更新多筆，例如拖曳排序 */
  updateMany: (patches: { id: string; patch: Partial<DistributiveOmit<T, Managed>> }[]) => Promise<void>;
  remove: (id: string) => Promise<void>;
  removeMany: (ids: string[]) => Promise<void>;
  /** 復原剛刪除的資料 */
  restore: (id: string) => Promise<void>;
  restoreMany: (ids: string[]) => Promise<void>;
}

/**
 * 為一種資料建立 store。畫面會先更新，再寫入 repository；
 * 寫入失敗時還原成實際存到的內容並丟出錯誤，不會讓人誤以為已存檔。
 */
export function createCollection<T extends BaseEntity, Input>(
  idPrefix: string,
  schema: z.ZodType<T, Input>,
  repository: Repository<T>,
) {
  const useCollection = create<CollectionState<T, Input>>()((set, get) => {
    /** 每次編輯加 1。讀取途中有新的編輯時要重讀，否則畫面會退回編輯前的內容 */
    let edits = 0;

    const load = async (): Promise<void> => {
      const before = edits;
      try {
        const items = await repository.list();
        if (edits !== before) return load();
        set({ items, status: 'ready', error: null });
      } catch (error) {
        set({ status: 'error', error: error as Error });
      }
    };

    const save = async (nextItems: T[], persist: () => Promise<void>) => {
      edits++;
      set({ items: nextItems });
      try {
        await persist();
      } catch (error) {
        await load();
        throw error;
      }
    };

    const updateMany: CollectionState<T, Input>['updateMany'] = async (patches) => {
      const now = new Date().toISOString();
      const changed = new Map<string, T>();
      for (const { id, patch } of patches) {
        const current = changed.get(id) ?? get().items.find((item) => item.id === id);
        if (!current) throw new Error(`找不到要更新的資料：${id}`);
        changed.set(id, schema.parse({ ...current, ...patch, id, updatedAt: now }));
      }
      await save(
        get().items.map((item) => changed.get(item.id) ?? item),
        () => repository.upsertMany([...changed.values()]),
      );
    };

    const restoreMany = async (ids: string[]) => {
      const targets = new Set(ids);
      const found = (await repository.list({ includeDeleted: true })).filter((x) => targets.has(x.id));
      if (found.length < targets.size) throw new Error('找不到要復原的資料。');
      const now = new Date().toISOString();
      await repository.upsertMany(found.map((item) => ({ ...item, deletedAt: null, updatedAt: now })));
      await load();
    };

    const removeMany = async (ids: string[]) => {
      const now = new Date().toISOString();
      const targets = new Set(ids);
      const removed = get().items.filter((item) => targets.has(item.id));
      await save(
        get().items.filter((item) => !targets.has(item.id)),
        () => repository.upsertMany(removed.map((item) => ({ ...item, deletedAt: now, updatedAt: now }))),
      );
    };

    return {
      items: [],
      status: 'idle',
      error: null,
      load,
      updateMany,
      update: (id, patch) => updateMany([{ id, patch }]),
      add: async (input, id = newId(idPrefix)) => {
        const now = new Date().toISOString();
        const item = schema.parse({
          ...input, id, createdAt: now, updatedAt: now, deletedAt: null,
        });
        await save([...get().items.filter((x) => x.id !== id), item], () => repository.upsertMany([item]));
        return item;
      },
      addMany: async (inputs) => {
        const now = new Date().toISOString();
        const added = inputs.map((input) =>
          schema.parse({ ...input, id: newId(idPrefix), createdAt: now, updatedAt: now, deletedAt: null }),
        );
        await save([...get().items, ...added], () => repository.upsertMany(added));
        return added;
      },
      removeMany,
      remove: (id) => removeMany([id]),
      restore: (id) => restoreMany([id]),
      restoreMany,
    };
  });

  repository.subscribe(() => void useCollection.getState().load());
  return useCollection;
}
