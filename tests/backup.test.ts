import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createBackup, parseBackup, restoreBackup, type Backup } from '@/core/backup';
import { STORAGE_PREFIX } from '@/core/repository/local';
import { StorageFullError } from '@/core/repository/types';
import { loadAll, useIdeas, useTasks } from '@/core/store';

// jsdom 沒有 IndexedDB，這裡用記憶體代替
const db = vi.hoisted(() => ({ images: new Map<string, Blob>(), snapshots: [] as unknown[] }));
vi.mock('@/core/images', () => ({
  readAllImages: async () => [...db.images],
  writeImages: async (list: [string, Blob][]) => list.forEach(([k, v]) => db.images.set(k, v)),
  deleteImages: async (refs: string[]) => refs.forEach((r) => db.images.delete(r)),
}));
vi.mock('@/core/backup/snapshots', () => ({
  saveSnapshot: vi.fn(async (b: unknown) => void db.snapshots.push(b)),
}));

beforeEach(async () => {
  localStorage.clear();
  db.images.clear();
  db.snapshots.length = 0;
  await loadAll();
});
afterEach(() => vi.restoreAllMocks());

const titles = () => useTasks.getState().items.map((t) => t.title);
const dump = () => JSON.stringify({ ...localStorage });
const roundTrip = async () => parseBackup(JSON.stringify(await createBackup()));

it('清空後可以完整還原，包含已刪除的資料與圖片', async () => {
  const a = await useTasks.getState().add({ title: 'A' });
  await useTasks.getState().add({ title: 'B' });
  await useTasks.getState().remove(a.id);
  await useIdeas.getState().add({ content: '想法' });
  db.images.set('img_1', new Blob(['圖片內容'], { type: 'image/jpeg' }));
  const before = await createBackup();
  const file = JSON.stringify(before);

  localStorage.clear();
  db.images.clear();
  await loadAll();
  await restoreBackup(parseBackup(file));

  expect(titles()).toEqual(['B']);
  const after = await createBackup();
  expect(after.collections).toEqual(before.collections);
  expect(after.images).toEqual(before.images);
  await useTasks.getState().restore(a.id);
  expect(titles()).toContain('A');
});

it('匯入會取代現有資料，並先保留一份', async () => {
  const empty = await roundTrip();
  await useTasks.getState().add({ title: '現有' });
  db.images.set('img_old', new Blob(['x'], { type: 'image/png' }));
  await restoreBackup(empty);
  expect(titles()).toEqual([]);
  expect(db.images.size).toBe(0);
  await restoreBackup(db.snapshots[0] as Backup);
  expect(titles()).toEqual(['現有']);
  expect(db.images.has('img_old')).toBe(true);
});

it('有問題的檔案會被拒絕並說明原因', async () => {
  await useTasks.getState().add({ title: 'A' });
  const good = await createBackup();
  const task = good.collections.tasks![0] as object;
  const file = (change: object) => JSON.stringify({ ...good, ...change });
  const before = dump();

  expect(() => parseBackup(JSON.stringify(good).slice(0, 80))).toThrow('不是完整的 JSON');
  expect(() => parseBackup('{"foo":1}')).toThrow('不是成長 OS');
  expect(() => parseBackup(file({ backupVersion: 2 }))).toThrow('較新的版本');
  expect(() => parseBackup(file({ collections: { future: [] } }))).toThrow('較新的版本');
  expect(() => parseBackup(file({ collections: { tasks: [task, { ...task, id: 'x', title: '' }] } }))).toThrow(
    '「待辦」的第 2 筆',
  );
  expect(() => parseBackup(file({ collections: { tasks: [task, task] } }))).toThrow('第 2 筆');
  expect(dump()).toBe(before);
});

it('寫入途中空間不足，全部還原', async () => {
  await useIdeas.getState().add({ content: '新想法' });
  const backup = await roundTrip();
  await useTasks.getState().add({ title: '現有' });
  const before = dump();
  const original = Storage.prototype.setItem;
  let calls = 0;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) {
    if (++calls === 4) throw new DOMException('full', 'QuotaExceededError');
    original.call(this, k, v);
  });
  await expect(restoreBackup(backup)).rejects.toThrow(StorageFullError);
  expect(JSON.parse(dump())).toEqual(JSON.parse(before));
});

it('自動備份失敗時不會動到現有資料', async () => {
  const { saveSnapshot } = await import('@/core/backup/snapshots');
  const empty = await roundTrip();
  await useTasks.getState().add({ title: '現有' });
  vi.mocked(saveSnapshot).mockRejectedValueOnce(new StorageFullError());
  await expect(restoreBackup(empty)).rejects.toThrow(StorageFullError);
  expect(titles()).toEqual(['現有']);
});

it('損壞的資料也會原封不動進入備份', async () => {
  localStorage.setItem(`${STORAGE_PREFIX}tasks`, '{壞掉');
  const backup = await roundTrip();
  expect(backup.unreadable).toEqual({ tasks: '{壞掉' });
  localStorage.clear();
  await restoreBackup(backup);
  expect(localStorage.getItem(`${STORAGE_PREFIX}tasks`)).toBe('{壞掉');
});
