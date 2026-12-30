import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serialize } from '@/core/repository/db';
import { loadAll, useTasks } from '@/core/store';
import { taskSchema, type Task } from '@/core/types';
import { dumpStored, readStored } from './storage';

/** 重新開啟網站：模組全部重新載入，瀏覽器裡的資料留著 */
async function reopen() {
  vi.resetModules();
  const [store, backup, images] = await Promise.all([import('@/core/store'), import('@/core/backup'), import('@/core/images/purge')]);
  return { ...store, ...backup, ...images, titles: () => store.useTasks.getState().items.map((t) => t.title) };
}
const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 0, minute)).toISOString();
const task = (id: string, title: string, minute = 0, extra: Partial<Task> = {}) =>
  taskSchema.parse({ id, title, createdAt: at(0), updatedAt: at(minute), deletedAt: null, ...extra });
const LEGACY = 'growth-os:data:tasks';
const legacy = (...items: Task[]) => localStorage.setItem(LEGACY, serialize(items));
const pendingKeys = () => Object.keys(localStorage).filter((k) => k.startsWith('growth-os:pending:'));

beforeEach(() => loadAll());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('搬移舊資料', () => {
  it('第一次開啟就看得到原本的資料，已刪除的也一起搬；舊的那份先留著', async () => {
    legacy(task('t1', '原本'), task('t2', '刪掉的', 1, { deletedAt: at(1) }));
    const app = await reopen();
    await app.loadAll();
    expect(app.titles()).toEqual(['原本']);
    expect(JSON.parse((await readStored('tasks'))!).items).toHaveLength(2);
    expect(localStorage.getItem(LEGACY)).not.toBeNull();
  });

  it('留著的舊資料不會蓋掉新的修改或刪除；舊版畫面之後的編輯會合併進來', async () => {
    legacy(task('t1', '甲'), task('t2', '乙'), task('t3', '丙'));
    let app = await reopen();
    await app.loadAll();
    await app.useTasks.getState().update('t1', { title: '甲改過' });
    await app.useTasks.getState().remove('t2');
    app = await reopen();
    await app.loadAll();
    expect(app.titles()).toEqual(['甲改過', '丙']);

    const later = new Date(Date.now() + 60_000).toISOString();
    const text = serialize([task('t1', '甲'), task('t2', '乙'), { ...task('t3', '丙'), title: '舊版改的', updatedAt: later }]);
    localStorage.setItem(LEGACY, text);
    window.dispatchEvent(new StorageEvent('storage', { key: LEGACY, newValue: text }));
    await vi.waitFor(() => expect(app.titles()).toEqual(['甲改過', '舊版改的']));
  });

  it('七天後清掉舊的那份，資料都還在', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T00:00:00Z') });
    legacy(task('t1', '原本'));
    await (await reopen()).loadAll();
    vi.setSystemTime(new Date('2027-01-05T00:00:00Z'));
    await (await reopen()).loadAll();
    expect(localStorage.getItem(LEGACY)).not.toBeNull();
    vi.setSystemTime(new Date('2027-01-07T00:00:00Z'));
    const app = await reopen();
    await app.loadAll();
    expect(localStorage.getItem(LEGACY)).toBeNull();
    expect(app.titles()).toEqual(['原本']);
  });

  it('讀不懂的舊資料原樣搬過去，不會遺失', async () => {
    localStorage.setItem(LEGACY, '{壞掉');
    const app = await reopen();
    await app.loadAll();
    expect(app.useTasks.getState().error?.message).toContain('tasks');
    expect((await app.createBackup()).unreadable).toEqual({ tasks: '{壞掉' });
  });

  it('搬移時空間不足，舊資料不動，下次再試', async () => {
    legacy(task('t1', '原本'));
    const before = localStorage.getItem(LEGACY);
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const app = await reopen();
    await app.loadAll();
    expect(app.useTasks.getState().error?.message).toContain('儲存空間已滿');
    await expect(app.purgeExpiredImages()).rejects.toThrow(); // 讀不到資料時不能清圖片
    expect(localStorage.getItem(LEGACY)).toBe(before);
    vi.restoreAllMocks();
    await app.loadAll();
    expect(app.titles()).toEqual(['原本']);
  });

  it('匯入備份後，舊的那份不會把已經取代的資料帶回來', async () => {
    legacy(task('t1', '原本'));
    let app = await reopen();
    await app.loadAll();
    const backup = await app.createBackup();
    backup.collections.tasks = [task('t9', '備份的')];
    await app.restoreBackup(backup);
    app = await reopen();
    await app.loadAll();
    expect(app.titles()).toEqual(['備份的']);
  });
});

describe('寫入', () => {
  it('還沒寫完就關掉分頁，下次開啟會補上；寫完後不留紀錄', async () => {
    const saving = useTasks.getState().add({ title: '剛打完' });
    expect(pendingKeys()).toHaveLength(1);
    const left = { ...localStorage };
    await saving;
    expect(pendingKeys()).toEqual([]);

    // 還原成「寫到一半」的狀態
    const { resetStorage } = await import('./storage');
    await resetStorage();
    Object.entries(left).forEach(([k, v]) => localStorage.setItem(k, v));
    const app = await reopen();
    await app.loadAll();
    expect(app.titles()).toEqual(['剛打完']);
    expect(pendingKeys()).toEqual([]);
  });

  it('localStorage 記不下時仍然正常存檔', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    await useTasks.getState().add({ title: 'A' });
    expect(await readStored('tasks')).toContain('"A"');
  });

  it('重新讀取途中的編輯不會被舊內容蓋掉', async () => {
    const t = await useTasks.getState().add({ title: '舊' });
    const loading = useTasks.getState().load();
    const saving = useTasks.getState().update(t.id, { title: '新' });
    await Promise.all([loading, saving]);
    expect(useTasks.getState().items[0]!.title).toBe('新');
  });

  it('連續編輯合併寫入，每一筆都保留；失敗後可以繼續存', async () => {
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    const { add, update } = useTasks.getState();
    const t = await add({ title: '一' });
    put.mockClear();
    await Promise.all([...'abcdefghij'].map((title) => update(t.id, { title })).concat(add({ title: '二' }).then(() => {})));
    expect(put.mock.calls.length).toBeLessThan(3);
    expect(JSON.parse((await readStored('tasks'))!).items.map((x: Task) => x.title)).toEqual(['j', '二']);

    put.mockImplementationOnce(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    await expect(add({ title: '三' })).rejects.toThrow('空間已滿');
    await add({ title: '四' });
    expect(useTasks.getState().items.map((x) => x.title)).toEqual(['j', '二', '四']);
  });

  it('兩個分頁同時各改一筆，兩邊都保留', async () => {
    const [a, b] = [await reopen(), await reopen()];
    await Promise.all([a.loadAll(), b.loadAll()]);
    await Promise.all([a.useTasks.getState().add({ title: 'A' }), b.useTasks.getState().add({ title: 'B' })]);
    expect(JSON.parse((await dumpStored()).tasks!).items).toHaveLength(2);
    await vi.waitFor(() => expect(a.titles().sort()).toEqual(['A', 'B']));
    await vi.waitFor(() => expect(b.titles().sort()).toEqual(['A', 'B']));
  });

  it('資料庫暫時無法使用時會說明，恢復後可以繼續存', async () => {
    const broken = vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => {
      throw new DOMException('closed', 'InvalidStateError');
    });
    await expect(useTasks.getState().add({ title: 'A' })).rejects.toThrow('無法使用瀏覽器的資料庫');
    broken.mockRestore();
    await useTasks.getState().load();
    await useTasks.getState().add({ title: 'B' });
    expect(useTasks.getState().items.map((x) => x.title)).toEqual(['B']);
  });

  it('連線失效時會重新連線再存一次', async () => {
    const original = IDBDatabase.prototype.transaction;
    let failed = 0;
    vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(function (this: IDBDatabase, ...args) {
      if (failed++ === 0) throw new DOMException('closed', 'InvalidStateError');
      return original.apply(this, args);
    });
    await useTasks.getState().add({ title: 'A' });
    expect(failed).toBeGreaterThan(1);
    expect(await readStored('tasks')).toContain('"A"');
  });
});
