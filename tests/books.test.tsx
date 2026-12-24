import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { addBook, addExcerpt, finishedInYear, setBookStatus, setCurrentPage, sortBooks } from '@/core/services/books';
import { loadAll, useBooks } from '@/core/store';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24, 8) });
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const open = (path = '/books') => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const book = (i = 0) => useBooks.getState().items[i]!;
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

it('先填書名就能加入，去掉書名號，不重複', async () => {
  open();
  type('書名', '《原子習慣》');
  fireEvent.submit(screen.getByLabelText('書名').closest('form')!);
  await screen.findByRole('button', { name: /^原子習慣/ });
  expect(book()).toMatchObject({ title: '原子習慣', status: 'want', currentPage: 0, rating: null });
  await expect(addBook('原子習慣')).rejects.toThrow('已經在「想讀」裡');
  expect((await addBook('讀《紅樓夢》')).title).toBe('讀《紅樓夢》');
});

it('更改書況會記下日期，改回來不會遺失', async () => {
  const b = await addBook('A');
  await setCurrentPage(b.id, 10);
  expect(book()).toMatchObject({ status: 'reading', startedOn: '2026-12-24', currentPage: 10, finishedOn: null });
  vi.setSystemTime(new Date(2026, 11, 30, 8));
  await setBookStatus(b.id, 'done');
  await setBookStatus(b.id, 'reading');
  expect(book()).toMatchObject({ startedOn: '2026-12-24', finishedOn: '2026-12-30', currentPage: 10 });
  expect(finishedInYear([book()], '2026')).toBe(0);
  await setBookStatus(b.id, 'done');
  expect(finishedInYear([book()], '2026')).toBe(1);
  expect(finishedInYear([book()], '2027')).toBe(0);
  const old = { ...book(), id: 'old', finishedOn: '2025-01-01' };
  const none = { ...book(), id: 'none', finishedOn: null };
  expect(sortBooks([none, old, book()], 'done').map((x) => x.id)).toEqual([b.id, 'old', 'none']);
});

it('頁數檢查：超過總頁數不會存，讀到最後可以標為讀完', async () => {
  const b = await addBook('A');
  open(`/books?open=${b.id}`);
  type('總頁數', '200');
  await waitFor(() => expect(book().totalPages).toBe(200));
  for (const bad of ['201', 'abc', '-5']) {
    const field = screen.getByLabelText('讀到第幾頁');
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: bad } });
    expect(screen.queryByRole('alert')).toBeNull(); // 打到一半不報錯
    fireEvent.blur(field);
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(book().currentPage).toBe(0);
    fireEvent.change(field, { target: { value: '' } });
    fireEvent.blur(field);
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  }
  type('讀到第幾頁', '200');
  fireEvent.click(await screen.findByRole('button', { name: '標為讀完' }));
  await waitFor(() => expect(book()).toMatchObject({ status: 'done', finishedOn: '2026-12-24' }));
});

it('評分可以給也可以清除', async () => {
  const b = await addBook('A');
  open(`/books?open=${b.id}`);
  fireEvent.click(screen.getByLabelText('4 顆星'));
  await waitFor(() => expect(book().rating).toBe(4));
  fireEvent.click(await screen.findByRole('button', { name: '清除' }));
  await waitFor(() => expect(book().rating).toBeNull());
});

it('摘錄可以新增、移除、復原；沒按新增就關掉也會保留', async () => {
  const b = await addBook('A');
  open(`/books?open=${b.id}`);
  const drawer = within(screen.getByRole('dialog'));
  type('新摘錄', '第一段\n第二段');
  type('摘錄頁碼', '35');
  fireEvent.click(drawer.getByRole('button', { name: '新增摘錄' }));
  await waitFor(() => expect(book().excerpts).toMatchObject([{ text: '第一段\n第二段', page: 35 }]));
  fireEvent.click(await drawer.findByRole('button', { name: /^移除摘錄/ }));
  await waitFor(() => expect(book().excerpts).toEqual([]));
  fireEvent.click(drawer.getByRole('button', { name: '復原' }));
  await waitFor(() => expect(book().excerpts).toHaveLength(1));
  type('新摘錄', '還沒按新增');
  cleanup();
  await waitFor(() => expect(book().excerpts.map((x) => x.text)).toEqual(['第一段\n第二段', '還沒按新增']));
});

it('摘錄可以從全域搜尋找到', async () => {
  const b = await addBook('原子習慣');
  await addExcerpt(b.id, '你不會提升到目標的高度', 27);
  open('/search?q=目標的高度');
  expect(screen.getByRole('link', { name: /原子習慣/ }).getAttribute('href')).toContain(`/books?open=${b.id}`);
});
