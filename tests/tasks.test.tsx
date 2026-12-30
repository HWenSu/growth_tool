import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { findExpired } from '@/core/images/purge';
import { addTask, reorderTasks, setTaskStatus, sortTasks } from '@/core/services/tasks';
import { loadAll, useProjects, useTasks } from '@/core/store';
import type { Attachment } from '@/core/types';
import { describeDue, toDateKey } from '@/core/utils/date';
import { reorder } from '@/core/utils/order';
import { htmlToText, toHttpUrl } from '@/core/utils/text';

beforeEach(async () => {
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never; // 新版瀏覽器會回傳 Promise
});
afterEach(cleanup);

const open = (path = '/tasks') => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const task = (title: string) => useTasks.getState().items.find((t) => t.title === title)!;
const rows = () => screen.queryAllByLabelText(/^完成「/).map((el) => el.getAttribute('aria-label')!.slice(3, -1));

describe('排序', () => {
  const items = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, sortOrder: i + 1 }));
  const apply = (visible: string[]) => {
    const patches = new Map(reorder(items, visible).map((p) => [p.id, p.patch.sortOrder]));
    return items
      .map((i) => ({ id: i.id, sortOrder: patches.get(i.id) ?? i.sortOrder }))
      .sort((x, y) => x.sortOrder - y.sortOrder)
      .map((i) => i.id)
      .join('');
  };
  it('全部顯示時依新順序排列', () => expect(apply(['d', 'a', 'b', 'c'])).toBe('dabc'));
  it('有篩選時，看不到的項目不動', () => expect(apply(['d', 'b'])).toBe('adcb'));
  it('只回傳有變動的項目', () => {
    expect(reorder(items, ['a', 'c', 'b', 'd']).map((p) => p.id).sort()).toEqual(['b', 'c']);
  });
  it('儲存後重新載入仍保持', async () => {
    const [a, b, c] = [await addTask({ title: 'a' }), await addTask({ title: 'b' }), await addTask({ title: 'c' })];
    await reorderTasks([c.id, a.id, b.id]);
    await useTasks.getState().load();
    expect(sortTasks(useTasks.getState().items, 'manual').map((t) => t.title)).toEqual(['c', 'a', 'b']);
  });
  it('依截止日與優先級', async () => {
    await addTask({ title: '無', priority: 'low' });
    await addTask({ title: '晚', dueDate: '2027-01-05', priority: 'high' });
    await addTask({ title: '早', dueDate: '2026-12-30' });
    const titles = (by: 'due' | 'priority') => sortTasks(useTasks.getState().items, by).map((t) => t.title);
    expect(titles('due')).toEqual(['早', '晚', '無']);
    expect(titles('priority')).toEqual(['晚', '無', '早']);
  });
});

describe('工具', () => {
  it('截止日文字', () => {
    const now = new Date(2026, 11, 24, 23, 50);
    expect(describeDue('2026-12-22', now)).toEqual({ label: '逾期 2 天', state: 'overdue' });
    expect(describeDue('2026-12-24', now).state).toBe('today');
    expect(describeDue('2026-12-25', now).label).toBe('明天');
    expect(describeDue('2026-12-31', now).label).toBe('12/31');
    expect(describeDue('2027-01-02', now).label).toBe('2027/1/2');
  });
  it('只接受 http 與 https 網址', () => {
    expect(toHttpUrl('figma.com/a')).toBe('https://figma.com/a');
    expect(toHttpUrl('localhost:5173/x')).toBe('http://localhost:5173/x');
    expect(toHttpUrl('http://a.co')).toBe('http://a.co/');
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', '隨便打的字', '', 'a b.com']) {
      expect(toHttpUrl(bad), bad).toBeNull();
    }
  });
  it('富文字轉純文字', () => {
    expect(htmlToText('<p>A &lt;b&gt;</p><ul><li>C</li></ul>')).toBe('A <b>\nC');
    expect(htmlToText('&amp;lt;')).toBe('&lt;');
  });
  it('只清理刪除超過 30 天的圖片', () => {
    const a = (ref: string, ownerId: string, deletedAt: string | null, storage = 'local') =>
      ({ ref, ownerId, deletedAt, storage }) as Attachment;
    const old = '2026-11-01T00:00:00.000Z';
    const recent = '2026-12-20T00:00:00.000Z';
    const owners = new Map([['ok', null], ['old', old], ['recent', recent]]);
    const list = [
      a('1', 'ok', null), a('2', 'ok', old), a('3', 'ok', recent),
      a('4', 'old', null), a('5', 'recent', null), a('6', 'ok', old, 'remote'),
    ];
    expect(findExpired(list, owners, new Date('2026-12-24T00:00:00Z'))).toEqual(['2', '4']);
  });
});

it('狀態改為完成時記錄時間，改回來時清除', async () => {
  const t = await addTask({ title: 'A' });
  await setTaskStatus(t.id, 'done');
  expect(task('A').completedAt).not.toBeNull();
  await setTaskStatus(t.id, 'doing');
  expect(task('A')).toMatchObject({ status: 'doing', completedAt: null });
});

it('新增、完成、復原；進行中的待辦復原後仍是進行中', async () => {
  open();
  fireEvent.change(screen.getByLabelText('新待辦'), { target: { value: '寫週報' } });
  fireEvent.click(button('新增'));
  await screen.findByLabelText('完成「寫週報」');
  await setTaskStatus(task('寫週報').id, 'doing');
  fireEvent.click(await screen.findByLabelText('完成「寫週報」'));
  await screen.findByText(/目前沒有未完成/);
  fireEvent.click(await screen.findByRole('button', { name: '復原' }));
  await waitFor(() => expect(rows()).toEqual(['寫週報']));
  expect(task('寫週報').status).toBe('doing');
});

it('「今天」包含逾期，在那裡新增會設為今天到期', async () => {
  await addTask({ title: '逾期', dueDate: '2020-01-01' });
  await addTask({ title: '以後', dueDate: '2999-01-01' });
  open();
  fireEvent.click(button(/^今天/));
  expect(rows()).toEqual(['逾期']);
  fireEvent.change(screen.getByLabelText('新待辦'), { target: { value: '現在做' } });
  fireEvent.click(button('新增'));
  await waitFor(() => expect(rows()).toEqual(['逾期', '現在做']));
  expect(task('現在做').dueDate).toBe(toDateKey());
});

it('可以搜尋備註與專案名稱，排序非自訂時不能拖曳', async () => {
  const p = await useProjects.getState().add({ title: '作品集' });
  await addTask({ title: 'A', noteHtml: '<p>關於<strong>字體</strong>授權</p>' });
  await addTask({ title: 'B', projectId: p.id });
  open();
  const search = screen.getByLabelText('搜尋待辦');
  fireEvent.change(search, { target: { value: '字體授權' } });
  expect(rows()).toEqual(['A']);
  fireEvent.change(search, { target: { value: '作品集' } });
  expect(rows()).toEqual(['B']);
  expect(screen.queryAllByLabelText(/調整.*順序/)).toHaveLength(1);
  fireEvent.change(screen.getByLabelText('排序'), { target: { value: 'due' } });
  expect(screen.queryAllByLabelText(/調整.*順序/)).toHaveLength(0);
});

it('詳情：修改欄位、加入與復原連結、拒絕危險網址', async () => {
  const t = await addTask({ title: 'A' });
  open(`/tasks?open=${t.id}`);
  const drawer = within(screen.getByRole('dialog'));
  fireEvent.change(drawer.getByLabelText('截止日'), { target: { value: '2026-12-31' } });
  fireEvent.change(drawer.getByLabelText('優先級'), { target: { value: 'high' } });
  await waitFor(() => expect(task('A')).toMatchObject({ dueDate: '2026-12-31', priority: 'high' }));

  const url = drawer.getByLabelText('貼上網址');
  const add = () => fireEvent.click(drawer.getAllByRole('button', { name: '新增' })[0]!);
  fireEvent.change(url, { target: { value: 'javascript:alert(1)' } });
  add();
  expect((await drawer.findByRole('alert')).textContent).toContain('不是網址');
  fireEvent.change(url, { target: { value: '線框圖 figma.com/file/1' } });
  add();
  const link = await drawer.findByRole('link', { name: '線框圖' });
  expect(link.getAttribute('href')).toBe('https://figma.com/file/1');
  fireEvent.click(drawer.getByRole('button', { name: '移除連結 線框圖' }));
  await waitFor(() => expect(task('A').links).toEqual([]));
  fireEvent.click(drawer.getByRole('button', { name: '復原' }));
  await waitFor(() => expect(task('A').links).toHaveLength(1));
});
