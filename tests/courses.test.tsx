import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { addChapters, addCourse, parseChapters, setChapterDone } from '@/core/services/courses';
import { loadAll, useCourses } from '@/core/store';

beforeEach(async () => {
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
});
afterEach(cleanup);
const open = (path = '/courses') => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const course = (i = 0) => useCourses.getState().items[i]!;
const done = () => course().chapters.filter((c) => c.done).map((c) => c.title);

it('整份目錄一次貼上：去掉空行、項目符號與影片長度', () => {
  expect(parseChapters('1. 前言\n\n12:34\n• 設計原則\r\n1:02:03\n- 字級\n5 分鐘\n  3 分鐘看懂配色  ')).toEqual(['1. 前言', '設計原則', '字級', '3 分鐘看懂配色']);
});

it('只打名稱、只貼網址或一起貼都能加入，不重複', async () => {
  expect(await addCourse('UX 研究入門')).toMatchObject({ title: 'UX 研究入門', url: '', status: 'want' });
  expect(await addCourse('動態設計 https://hahow.in/courses/1?utm_source=x')).toMatchObject({ title: '動態設計', url: 'https://hahow.in/courses/1' });
  expect(await addCourse('https://hahow.in/courses/2')).toMatchObject({ title: 'hahow.in/courses/2' });
  await expect(addCourse('別的名稱 https://hahow.in/courses/1')).rejects.toThrow('「動態設計」已經在「想學」裡');
  await expect(addCourse('UX 研究入門')).rejects.toThrow('已經在');
});

it('勾選章節會開始學，全部完成可以標為學完', async () => {
  const c = await addCourse('A');
  open(`/courses?open=${c.id}`);
  const drawer = within(screen.getByRole('dialog'));
  fireEvent.change(drawer.getByLabelText('新章節'), { target: { value: '一\n二' } });
  fireEvent.click(drawer.getByRole('button', { name: '新增章節' }));
  await drawer.findByText('已加入 2 章');
  fireEvent.click(drawer.getByLabelText('完成「一」'));
  fireEvent.click(drawer.getByLabelText('完成「二」')); // 連續勾選不會互相蓋掉
  fireEvent.click(await drawer.findByRole('button', { name: '標為學完' }));
  await waitFor(() => expect(course().status).toBe('done'));
  expect(done()).toEqual(['一', '二']);
});

it('誤貼的章節可以整批復原，移除單章會回到原位', async () => {
  const c = await addCourse('A');
  await addChapters(c.id, '一\n二\n三');
  open(`/courses?open=${c.id}`);
  const drawer = within(screen.getByRole('dialog'));
  const titles = () => course().chapters.map((x) => x.title);
  fireEvent.change(drawer.getByLabelText('新章節'), { target: { value: '錯的\n也是錯的' } });
  fireEvent.click(drawer.getByRole('button', { name: '新增章節' }));
  fireEvent.click(await drawer.findByRole('button', { name: '復原' }));
  await waitFor(() => expect(titles()).toEqual(['一', '二', '三']));
  fireEvent.click(drawer.getByRole('button', { name: '移除章節 二' }));
  await waitFor(() => expect(titles()).toEqual(['一', '三']));
  fireEvent.click(drawer.getByRole('button', { name: '復原' }));
  await waitFor(() => expect(titles()).toEqual(['一', '二', '三']));
});

it('之前完成的章節會收起，剛勾選的留在原位；清單顯示下一章', async () => {
  const c = await addCourse('A');
  await addChapters(c.id, '1\n2\n3\n4\n5\n6\n7');
  for (const x of course().chapters.slice(0, 5)) await setChapterDone(c.id, x.id, true);
  open(`/courses?open=${c.id}`);
  const drawer = within(screen.getByRole('dialog'));
  expect(screen.getByText('下一章：6')).toBeTruthy();
  expect(drawer.queryByLabelText('完成「1」')).toBeNull();
  fireEvent.click(drawer.getByLabelText('完成「6」'));
  await waitFor(() => expect(done()).toHaveLength(6));
  expect(drawer.getByLabelText('完成「6」')).toBeTruthy();
  fireEvent.click(drawer.getByRole('button', { name: '顯示之前完成的 5 章' }));
  expect(drawer.getByLabelText('完成「1」')).toBeTruthy();
});

it('章節可以從全域搜尋找到', async () => {
  const c = await addCourse('設計系統');
  await addChapters(c.id, '色彩變數命名');
  open('/search?q=變數命名');
  expect(screen.getByRole('link', { name: /設計系統/ }).getAttribute('href')).toContain(`/courses?open=${c.id}`);
});
