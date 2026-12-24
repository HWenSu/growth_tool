import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import {
  addColumn, addOption, addRow, addTable, cellText, changeColumnType, editColumn, parseNumber, readCell, setCell, sortRows, type Column, type ColumnType,
} from '@/core/services/tables';
import { loadAll, useTableRows, useTables } from '@/core/store';

const wide = (on: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: on && query.includes('min-width'), addEventListener: () => {}, removeEventListener: () => {},
  }));
beforeEach(async () => {
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
  wide(true);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const open = (path = '/tables') => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const table = () => useTables.getState().items[0]!;
const rows = () => useTableRows.getState().items;
const col = (i: number) => table().columns[i]!;

/** 建立表格：第一欄「名稱」，第二欄自訂種類 */
async function setup(type: ColumnType, values: [string, string | number | boolean | null][]) {
  const t = await addTable('清單');
  await addColumn(t.id, '內容');
  await changeColumnType(t.id, col(1).id, type);
  for (const [name, value] of values) {
    const row = await addRow(t.id);
    await setCell(row.id, col(0).id, name);
    await setCell(row.id, col(1).id, value);
  }
  return t;
}
const names = () => sortRows(rows(), table()).map((r) => r.cells[col(0).id]);
const sortBy = (desc: boolean) => useTables.getState().update(table().id, { sort: { columnId: col(1).id, desc } });

it('依欄位種類解讀內容，讀不懂就空白', () => {
  const column = (type: ColumnType): Column => ({ id: 'c', name: '欄', type, options: [{ id: 'o', label: '選項' }] });
  expect(parseNumber('1,234.5')).toBe(1234.5);
  expect(parseNumber('12 元')).toBeNull();
  expect(readCell(column('number'), '1,200')).toBe(1200);
  expect(readCell(column('date'), '昨天')).toBeNull();
  expect(readCell(column('text'), 12)).toBe('12');
  expect(cellText(column('text'), 'o')).toBe('選項'); // 單選改成文字
  expect(cellText(column('select'), 'gone')).toBe('');
  expect(cellText(column('date'), '2026-12-24')).toBe('2026/12/24');
  expect(readCell(column('checkbox'), undefined)).toBeNull();
});

it('數字、單選依正確順序排序，空白永遠在最後', async () => {
  await setup('number', [['a', 10], ['空', null], ['b', 9], ['c', 100]]);
  await sortBy(false);
  expect(names()).toEqual(['b', 'a', 'c', '空']);
  await sortBy(true);
  expect(names()).toEqual(['c', 'a', 'b', '空']);
});

it('文字改成單選會用現有內容建立選項，改回來不會遺失', async () => {
  const t = await setup('text', [['a', '進行中'], ['b', '完成'], ['c', '進行中'], ['d', null]]);
  await changeColumnType(t.id, col(1).id, 'select');
  expect(col(1).options.map((o) => o.label)).toEqual(['進行中', '完成']);
  const texts = () => rows().map((r) => cellText(col(1), r.cells[col(1).id]));
  expect(texts()).toEqual(['進行中', '完成', '進行中', '']);
  await editColumn(t.id, col(1).id, { options: col(1).options.map((o) => ({ ...o, label: `${o.label}了` })) });
  expect(texts()[0]).toBe('進行中了');
  await changeColumnType(t.id, col(1).id, 'number');
  expect(texts()[0]).toBe('');
  await changeColumnType(t.id, col(1).id, 'text');
  expect(texts()[0]).toBe('進行中了');
  expect(await addOption(t.id, col(1).id, '完成了 ')).toBe(col(1).options[1]!.id);
});

it('同時改同一列的不同欄位不會互相蓋掉', async () => {
  await setup('number', [['a', 1]]);
  const id = rows()[0]!.id;
  await Promise.all([setCell(id, col(0).id, 'x'), setCell(id, col(1).id, 5)]);
  expect(rows()[0]!.cells).toEqual({ [col(0).id]: 'x', [col(1).id]: 5 });
});

it('電腦：建立表格、加列、直接在格子裡編輯', async () => {
  open();
  const field = screen.getByLabelText('新表格名稱');
  fireEvent.change(field, { target: { value: '訂閱' } });
  fireEvent.submit(field.closest('form')!);
  await screen.findByRole('heading', { level: 1, name: '訂閱' });
  fireEvent.click(screen.getByRole('button', { name: '新增一列' }));
  fireEvent.change(await screen.findByLabelText('第 1 列 名稱'), { target: { value: 'Figma' } });
  await waitFor(() => expect(rows()[0]!.cells[col(0).id]).toBe('Figma'));

  fireEvent.click(screen.getByRole('button', { name: '設定欄位' }));
  const drawer = within(screen.getByRole('dialog'));
  fireEvent.change(drawer.getByLabelText('新欄位'), { target: { value: '月費' } });
  fireEvent.submit(drawer.getByLabelText('新欄位').closest('form')!);
  fireEvent.change(await drawer.findByLabelText('月費 的種類'), { target: { value: 'number' } });
  await waitFor(() => expect(col(1).type).toBe('number'));
  fireEvent.click(drawer.getByRole('button', { name: '關閉' }));

  const fee = await screen.findByLabelText('第 1 列 月費');
  fireEvent.change(fee, { target: { value: '15' } });
  await waitFor(() => expect(rows()[0]!.cells[col(1).id]).toBe(15));
  fireEvent.change(fee, { target: { value: '15x' } });
  expect(fee.getAttribute('aria-invalid')).toBe('true');
  fireEvent.blur(fee);
  expect((fee as HTMLInputElement).value).toBe('15');
});

it('編輯途中不會因為排序或篩選而跳走；新增的空白列在篩選時仍看得到', async () => {
  const t = await setup('number', [['a', 1], ['b', 2]]);
  await sortBy(false);
  open(`/tables?table=${t.id}`);
  const first = () => screen.getByLabelText<HTMLInputElement>('第 1 列 名稱').value;
  fireEvent.change(screen.getByLabelText('第 1 列 內容'), { target: { value: '9' } });
  await waitFor(() => expect(rows()[0]!.cells[col(1).id]).toBe(9));
  expect(first()).toBe('a');
  fireEvent.change(screen.getByLabelText('搜尋這個表格'), { target: { value: 'b' } });
  expect(first()).toBe('b');
  fireEvent.click(screen.getByRole('button', { name: '新增一列' }));
  expect(await screen.findByLabelText('第 2 列 名稱')).toBeTruthy();
});

it('單選可以直接新增選項，並用來篩選', async () => {
  const t = await setup('select', [['a', null], ['b', null]]);
  open(`/tables?table=${t.id}`);
  fireEvent.change(screen.getByLabelText('第 1 列 內容'), { target: { value: '__new' } });
  const input = screen.getByLabelText('新選項名稱');
  fireEvent.change(input, { target: { value: '想要' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  await waitFor(() => expect(cellText(col(1), rows()[0]!.cells[col(1).id])).toBe('想要'));
  expect(col(1).options).toHaveLength(1);
  const filter = await screen.findByLabelText('篩選');
  fireEvent.change(filter, { target: { value: '1' } }); // 未選擇
  expect(screen.getByLabelText<HTMLInputElement>('第 1 列 名稱').value).toBe('b');
  expect(screen.queryByLabelText('第 2 列 名稱')).toBeNull();
});

it('手機：一列一張卡片，在詳情編輯與刪除，可以復原', async () => {
  wide(false);
  const t = await setup('number', [['Figma', 15]]);
  open(`/tables?table=${t.id}`);
  expect(screen.queryByRole('table')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Figma.*內容.*15/ }));
  const drawer = within(await screen.findByRole('dialog'));
  fireEvent.change(drawer.getByLabelText('內容'), { target: { value: '20' } });
  await waitFor(() => expect(rows()[0]!.cells[col(1).id]).toBe(20));
  fireEvent.click(drawer.getByRole('button', { name: '刪除這一列' }));
  await waitFor(() => expect(rows()).toEqual([]));
  fireEvent.click(await screen.findByRole('button', { name: '復原' }));
  await waitFor(() => expect(rows()).toHaveLength(1));
});

it('每一列都能從全域搜尋找到；表格刪除後不再列出', async () => {
  const t = await setup('text', [['Figma', '介面設計']]);
  open('/search?q=介面設計');
  expect(screen.getByRole('link', { name: /Figma/ }).getAttribute('href')).toContain(`/tables?table=${t.id}&open=${rows()[0]!.id}`);
  cleanup();
  await useTables.getState().remove(t.id);
  open('/search?q=介面設計');
  expect(screen.queryByRole('link', { name: /Figma/ })).toBeNull();
});
