import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { LocalRepository } from '@/core/repository/local';
import { DataUnreadableError, StorageFullError } from '@/core/repository/types';
import { loadAll, useGoals, useIdeas, useTasks } from '@/core/store';
import { taskSchema, type Task } from '@/core/types';
import { toDateKey, toWeekKey } from '@/core/utils/date';
import { newId } from '@/core/utils/id';
import { fitWithin } from '@/core/images/compress';
import { readStored, writeStored } from './storage';

const repo = () => new LocalRepository<Task>('tasks', taskSchema);
const tasks = () => useTasks.getState();

beforeEach(async () => {
  localStorage.clear();
  await loadAll();
});
afterEach(() => vi.restoreAllMocks());

describe('store', () => {
  it('新增時補上預設值，重新載入後資料還在', async () => {
    const task = await tasks().add({ title: '寫文案' });
    expect(task).toMatchObject({ status: 'todo', priority: 'none', dueDate: null, tagIds: [] });
    expect(task.id).toMatch(/^task_/);
    useTasks.setState({ items: [] }); // 模擬重新整理
    await tasks().load();
    expect(tasks().items).toEqual([task]);
  });

  it('更新只改指定欄位', async () => {
    const task = await tasks().add({ title: 'A', priority: 'high' });
    await tasks().update(task.id, { title: 'B' });
    expect((await repo().list())[0]).toMatchObject({ id: task.id, title: 'B', priority: 'high' });
  });

  it('連續更新不等待，兩次變更都保留', async () => {
    const task = await tasks().add({ title: 'A' });
    await Promise.all([
      tasks().update(task.id, { title: 'B' }),
      tasks().update(task.id, { priority: 'low' }),
    ]);
    expect((await repo().list())[0]).toMatchObject({ title: 'B', priority: 'low' });
  });

  it('刪除後看不到，但可以復原', async () => {
    const task = await tasks().add({ title: 'A' });
    await tasks().remove(task.id);
    expect(tasks().items).toEqual([]);
    expect(await repo().list()).toEqual([]);
    expect(await repo().list({ includeDeleted: true })).toHaveLength(1);
    await tasks().restore(task.id);
    expect(tasks().items[0]?.title).toBe('A');
  });

  it('不合格的資料不會寫入', async () => {
    await expect(tasks().add({ title: '' })).rejects.toThrow();
    const task = await tasks().add({ title: 'A' });
    await expect(tasks().update(task.id, { dueDate: '12/31' })).rejects.toThrow();
    expect((await repo().list())[0]?.dueDate).toBeNull();
  });

  it('目標的期間格式必須相符', async () => {
    await useGoals.getState().add({ title: '週', period: 'week', periodKey: '2026-W52' });
    await expect(
      useGoals.getState().add({ title: '錯', period: 'week', periodKey: '2026-12' }),
    ).rejects.toThrow();
  });

  it('各種資料分開儲存', async () => {
    await useIdeas.getState().add({ content: '想法' });
    expect(tasks().items).toEqual([]);
  });

  it('空間不足時還原畫面並回報錯誤', async () => {
    const task = await tasks().add({ title: 'A' });
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    await expect(tasks().add({ title: 'B' })).rejects.toThrow(StorageFullError);
    expect(tasks().items).toEqual([task]);
  });

  it('另一個分頁修改後會自動更新', async () => {
    const task = await tasks().add({ title: 'A' });
    await repo().upsertMany([{ ...task, title: '別的分頁' }]);
    const other = new BroadcastChannel('growth-os-data');
    other.postMessage(['tasks']);
    await vi.waitFor(() => expect(tasks().items[0]?.title).toBe('別的分頁'));
    other.close();
  });
});

describe('資料保護', () => {
  it.each(['{壞掉', '{"version":1,"items":[{"id":"x"}]}', '{"version":99,"items":[]}'])(
    '無法辨識的內容不會被覆蓋：%s',
    async (raw) => {
      await writeStored('tasks', raw);
      await loadAll();
      expect(tasks().error).toBeInstanceOf(DataUnreadableError);
      await expect(tasks().add({ title: '新' })).rejects.toThrow(DataUnreadableError);
      expect(await readStored('tasks')).toBe(raw);
    },
  );

  it('舊資料缺少新欄位時自動補預設值', async () => {
    const now = new Date().toISOString();
    await writeStored(
      'tasks',
      JSON.stringify({ version: 1, items: [{ id: 'task_1', title: '舊', createdAt: now, updatedAt: now }] }),
    );
    expect((await repo().list())[0]).toMatchObject({ title: '舊', links: [], deletedAt: null });
  });
});

describe('工具', () => {
  it('日期使用當地時間', () => {
    expect(toDateKey(new Date(2026, 11, 23, 0, 30))).toBe('2026-12-23');
  });
  it('週從週一開始，跨年正確', () => {
    expect(toWeekKey(new Date(2026, 11, 20))).toBe('2026-W51'); // 週日
    expect(toWeekKey(new Date(2026, 11, 21))).toBe('2026-W52'); // 週一
    expect(toWeekKey(new Date(2027, 0, 1))).toBe('2026-W53');
  });
  it('ID 不重複', () => {
    expect(new Set(Array.from({ length: 1000 }, () => newId('x'))).size).toBe(1000);
  });
  it('圖片等比例縮小、不放大', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

it('型別：待辦狀態只能是三種之一', () => {
  expectTypeOf<Task['status']>().toEqualTypeOf<'todo' | 'doing' | 'done'>();
});
