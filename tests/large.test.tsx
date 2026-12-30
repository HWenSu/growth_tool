import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { LocalRepository } from '@/core/repository/local';
import { loadAll, useArticles, useTasks } from '@/core/store';
import { tagSchema } from '@/core/types';
import { toDateKey } from '@/core/utils/date';
import { resetStorage } from './storage';

beforeEach(async () => {
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
});
afterEach(cleanup);
const open = (path: string) => {
  window.location.hash = `#${path}`;
  render(<App />);
};

it('長清單先顯示 50 筆，可以繼續顯示；搜尋仍涵蓋全部，換條件會從頭開始', async () => {
  await useArticles.getState().addMany(Array.from({ length: 120 }, (_, i) => ({ title: `文章 ${i}x` })));
  open('/articles');
  const count = () => screen.queryAllByRole('button', { name: /^文章 \d+x/ }).length;
  expect(count()).toBe(50);
  fireEvent.click(screen.getByRole('button', { name: '再顯示 50 筆，共 120 筆' }));
  expect(count()).toBe(100);
  fireEvent.click(screen.getByRole('button', { name: '再顯示 20 筆，共 120 筆' }));
  expect(count()).toBe(120);
  expect(screen.queryByRole('button', { name: /再顯示/ })).toBeNull();
  const search = screen.getByLabelText('搜尋文章');
  fireEvent.change(search, { target: { value: '119x' } });
  expect(count()).toBe(1);
  fireEvent.change(search, { target: { value: 'x' } });
  expect(count()).toBe(50);
  fireEvent.change(search, { target: { value: '' } });
  expect(count()).toBe(120); // 清掉搜尋會回到剛才展開的位置
});

it('待辦也是先顯示 50 件', async () => {
  await useTasks.getState().addMany(Array.from({ length: 51 }, (_, i) => ({ title: `事 ${i}`, sortOrder: i })));
  open('/tasks');
  expect(screen.getByRole('button', { name: '再顯示 1 件，共 51 件' })).toBeTruthy();
});

it('儲存的內容被其他分頁或匯入改過時，會讀到新的內容', async () => {
  const a = new LocalRepository('tags', tagSchema);
  const b = new LocalRepository('tags', tagSchema);
  const now = new Date().toISOString();
  const tag = (id: string, name: string) => tagSchema.parse({ id, name, createdAt: now, updatedAt: now, deletedAt: null });
  await a.upsertMany([tag('1', 'A')]);
  await b.upsertMany([tag('2', 'B')]);
  await a.upsertMany([tag('3', 'C')]);
  expect((await b.list()).map((t) => t.name)).toEqual(['A', 'B', 'C']);
  (await a.list({ includeDeleted: true })).pop(); // 呼叫的人改動陣列不影響資料
  expect(await a.list()).toHaveLength(3);
  await resetStorage();
  expect(await a.list()).toEqual([]);
});

it('日期一律補零並使用當地時間', () => {
  expect(toDateKey(new Date(2027, 0, 5, 0, 30))).toBe('2027-01-05');
});
