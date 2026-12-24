import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { addChapters, addCourse, editChapters, reorderChapters, setChapterDone } from '@/core/services/courses';
import { addColumn, addRow, addTable, moveRow, setCell, sortRows } from '@/core/services/tables';
import { loadAll, useCourses, useTableRows, useTables } from '@/core/store';
import { moveOne, rearrange } from '@/core/utils/order';

beforeEach(async () => {
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const open = (path: string) => {
  window.location.hash = `#${path}`;
  render(<App />);
};

describe('只移動一項', () => {
  const list = (...orders: number[]) => orders.map((sortOrder, i) => ({ id: 'abcdef'[i]!, sortOrder }));
  const apply = (items: ReturnType<typeof list>, visible: string, moved: string) => {
    const patches = moveOne(items, [...visible], moved);
    const map = new Map(patches.map((p) => [p.id, p.patch.sortOrder]));
    const order = items.map((i) => ({ ...i, sortOrder: map.get(i.id) ?? i.sortOrder })).sort((x, y) => x.sortOrder - y.sortOrder);
    return [order.map((i) => i.id).join(''), patches.length];
  };
  it('移到最前、中間、最後都只改一筆', () => {
    expect(apply(list(1, 2, 3, 4), 'dabc', 'd')).toEqual(['dabc', 1]);
    expect(apply(list(1, 2, 3, 4), 'acbd', 'b')).toEqual(['acbd', 1]);
    expect(apply(list(1, 2, 3, 4), 'bcda', 'a')).toEqual(['bcda', 1]);
  });
  it('有篩選時放在看得到的前一項後面', () => expect(apply(list(1, 2, 3, 4), 'bda', 'a')).toEqual(['bcda', 1]));
  it('數值相同或沒有空隙時重新編號', () => {
    expect(apply(list(1, 1, 1), 'acb', 'c')[0]).toBe('acb');
    expect(apply(list(1, 1 + Number.EPSILON, 5), 'acb', 'c')).toEqual(['acb', 2]);
  });
  it('反覆移到同一個位置，順序仍正確', () => {
    let items = list(1, 2, 3);
    for (let i = 0; i < 200; i++) {
      const [first, second, third] = [...items].sort((a, b) => a.sortOrder - b.sortOrder).map((x) => x.id) as [string, string, string];
      const map = new Map(moveOne(items, [first, third, second], third).map((p) => [p.id, p.patch.sortOrder]));
      items = items.map((x) => ({ ...x, sortOrder: map.get(x.id) ?? x.sortOrder }));
      expect([...items].sort((a, b) => a.sortOrder - b.sortOrder).map((x) => x.id)).toEqual([first, third, second]);
    }
  });
  it('已不存在的項目不影響重排', () => {
    expect(rearrange(list(1, 2, 3), ['c', '不存在', 'a']).map((x) => x.id)).toEqual(['c', 'b', 'a']);
    expect(moveOne(list(1, 2), ['a'], '不存在')).toEqual([]);
  });
});

it('章節重排後保留完成狀態，收起來的留在原位', async () => {
  const course = await addCourse('課程');
  const [a, b, c] = await addChapters(course.id, '一\n二\n三');
  await setChapterDone(course.id, a!, true);
  await reorderChapters(course.id, [c!, b!]);
  const chapters = () => useCourses.getState().items[0]!.chapters.map((x) => x.title + (x.done ? '✓' : ''));
  expect(chapters()).toEqual(['一✓', '三', '二']);
  await loadAll();
  expect(chapters()).toEqual(['一✓', '三', '二']);
});

it('章節有兩章以上才顯示把手', async () => {
  const course = await addCourse('課程');
  await addChapters(course.id, '一');
  open(`/courses?open=${course.id}`);
  await screen.findByLabelText('完成「一」');
  expect(screen.queryByRole('button', { name: /的順序$/ })).toBeNull();
  await editChapters(course.id, (list) => [...list, { id: 'x', title: '二', done: false }]);
  expect(await screen.findByRole('button', { name: '調整「二」的順序' })).toBeTruthy();
});

it('表格：依欄位排序時不能拖曳，改用自訂順序後可以', async () => {
  const t = await addTable('清單');
  await addColumn(t.id, '月費');
  const [name, fee] = useTables.getState().items[0]!.columns;
  const ids: string[] = [];
  for (const [n, v] of [['b', 2], ['a', 3], ['c', 1]] as const) {
    const row = await addRow(t.id);
    ids.push(row.id);
    await setCell(row.id, name!.id, n);
    await setCell(row.id, fee!.id, v);
  }
  await moveRow(t.id, [ids[1]!, ids[0]!, ids[2]!], ids[1]!);
  const names = () => screen.getAllByLabelText<HTMLInputElement>(/^第 \d 列 名稱$/).map((x) => x.value).join('');
  open(`/tables?table=${t.id}`);
  expect(names()).toBe('abc');
  expect(sortRows(useTableRows.getState().items, useTables.getState().items[0]!).map((r) => r.id)).toEqual([ids[1], ids[0], ids[2]]);
  expect(screen.getAllByRole('button', { name: /的順序$/ })).toHaveLength(3);

  fireEvent.click(screen.getByRole('button', { name: '名稱' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: /的順序$/ })).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: '改用自訂順序' }));
  await waitFor(() => expect(screen.getAllByRole('button', { name: /的順序$/ })).toHaveLength(3));
  expect(names()).toBe('abc');
});
