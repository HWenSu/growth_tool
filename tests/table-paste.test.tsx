import { cleanup, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { countUnreadable, guessHeader, guessTargets, guessType, importRows, MAX_ROWS, parseSheet, toSources } from '@/core/services/tablePaste';
import { addColumn, addRow, addTable, cellText, changeColumnType, setCell } from '@/core/services/tables';
import { loadAll, useTableRows, useTables } from '@/core/store';

beforeEach(async () => {
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const table = () => useTables.getState().items[0]!;
const rows = () => [...useTableRows.getState().items].sort((a, b) => a.sortOrder - b.sortOrder);
const grid = () => rows().map((r) => table().columns.map((c) => cellText(c, r.cells[c.id])));
const run = (text: string) => {
  const parsed = parseSheet(text);
  const header = guessHeader(parsed, table(), rows().length === 0);
  const sources = toSources(parsed, header);
  return importRows(table().id, sources, guessTargets(sources, table(), header));
};
const SHEET = '名稱\t月費\t續訂日\t使用中\nFigma\t"NT$1,200"\t2027/1/5\tTRUE\nNotion\t300\t2027/2/11\tFALSE\n';

it('解析試算表內容：儲存格內換行、引號、空列、不等長與 CSV', () => {
  expect(parseSheet('a\t"第一行\n第二行"\r\nb\t"說 ""好"""\n\t\n')).toEqual([['a', '第一行\n第二行'], ['b', '說 "好"']]);
  expect(parseSheet('a\tb\tc\nd')).toEqual([['a', 'b', 'c'], ['d', '', '']]);
  expect(parseSheet('27" 螢幕\t1\n"沒關的引號\t2')).toEqual([['27" 螢幕', '1'], ['"沒關的引號', '2']]);
  expect(parseSheet('名稱,價格\n"A, B",3')).toEqual([['名稱', '價格'], ['A, B', '3']]);
  expect(parseSheet('你好，世界\nHello, world\n再見')).toEqual([['你好，世界'], ['Hello, world'], ['再見']]);
  expect(parseSheet('  \n')).toEqual([]);
});

it('猜欄位種類；電話、編號與分不清月日的日期保留文字', () => {
  expect(guessType(['1,200', '', '-3.5', '$15'])).toBe('number');
  expect(guessType(['0912345678'])).toBe('text');
  expect(guessType(['12345678901234567'])).toBe('text');
  expect(guessType(['50%'])).toBe('text');
  expect(guessType(['0', '0.5'])).toBe('number');
  expect(guessType(['2026/1/5', '2026-12-24', '2026年3月1日'])).toBe('date');
  expect(guessType(['2026/2/30'])).toBe('text');
  expect(guessType(['03/04/2026'])).toBe('text');
  expect(guessType(['TRUE', 'false'])).toBe('checkbox');
  expect(guessType(['https://figma.com'])).toBe('link');
  expect(guessType(['', ''])).toBe('text');
});

it('貼到新表格：建立欄位、換算內容，可以整批復原', async () => {
  await addTable('訂閱');
  const before = table().columns;
  const undo = await run(SHEET);
  expect(table().columns.map((c) => [c.name, c.type])).toEqual([['名稱', 'text'], ['月費', 'number'], ['續訂日', 'date'], ['使用中', 'checkbox']]);
  expect(grid()).toEqual([['Figma', '1200', '2027/01/05', '使用中'], ['Notion', '300', '2027/02/11', '']]);
  await undo();
  expect(rows()).toEqual([]);
  expect(table().columns).toEqual(before);
  await loadAll();
  expect(rows()).toEqual([]);
});

it('新表格的預設欄位用不到時會換掉', async () => {
  await addTable('訂閱');
  await run('品牌\t價格\nA\t1');
  expect(table().columns.map((c) => c.name)).toEqual(['品牌', '價格']);
});

it('貼到現有表格：依名稱對應，接在最後，單選自動補選項', async () => {
  const t = await addTable('訂閱');
  await addColumn(t.id, '分類');
  await changeColumnType(t.id, table().columns[1]!.id, 'select');
  const row = await addRow(t.id);
  await setCell(row.id, table().columns[0]!.id, '原有的');
  await run('分類\t名稱\n設計\tFigma\n設計\tSketch\n\tNotion');
  expect(grid()).toEqual([['原有的', ''], ['Figma', '設計'], ['Sketch', '設計'], ['Notion', '']]);
  expect(table().columns[1]!.options).toHaveLength(1);
  // 沒有標題列時依順序
  await run('Adobe\t影音');
  expect(grid().at(-1)).toEqual(['Adobe', '影音']);
});

it('內容剛好和一個欄位同名時，不會把第一列當成標題', async () => {
  const t = await addTable('求職');
  await addColumn(t.id, '備註');
  expect(guessHeader(parseSheet('甲\t10\t備註\n乙\t20\t備註'), table(), false)).toBe(false);
  expect(guessHeader(parseSheet('名稱\t薪資\t備註\n乙\t20\t好'), table(), false)).toBe(true);
});

it('不符合種類的內容會提醒，改成文字後仍看得到', async () => {
  const t = await addTable('訂閱');
  await addColumn(t.id, '月費');
  const fee = table().columns[1]!.id;
  await changeColumnType(t.id, fee, 'number');
  const sources = toSources(parseSheet('A\t免費\nB\t10'), false);
  const targets = guessTargets(sources, table(), false);
  expect(countUnreadable(sources[1]!, targets[1]!, table())).toBe(1);
  await importRows(t.id, sources, targets);
  expect(grid().map((r) => r[1])).toEqual(['', '10']);
  await changeColumnType(t.id, fee, 'text');
  expect(grid().map((r) => r[1])).toEqual(['免費', '10']);
});

it('重複對應、全部略過與過多列會擋下；空間不足時不留下半套', async () => {
  const t = await addTable('訂閱');
  const id = table().columns[0]!.id;
  const sources = toSources([['a', 'b']], false);
  await expect(importRows(t.id, sources, [{ to: 'column', id }, { to: 'column', id }])).rejects.toThrow('兩欄都放到');
  await expect(importRows(t.id, sources, [{ to: 'skip' }, { to: 'skip' }])).rejects.toThrow('至少');
  await expect(importRows(t.id, [{ name: 'x', values: Array(MAX_ROWS + 1).fill('1') }], [{ to: 'column', id }])).rejects.toThrow('一次最多');

  const before = table().columns;
  const original = IDBObjectStore.prototype.put;
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value, key) {
    if (key === 'tableRows') throw new DOMException('full', 'QuotaExceededError');
    return original.call(this, value, key);
  });
  await expect(importRows(t.id, sources, [{ to: 'new', type: 'text' }, { to: 'new', type: 'text' }])).rejects.toThrow();
  expect(rows()).toEqual([]);
  expect(table().columns).toEqual(before);
});

it('畫面：貼上、改對應、加入，再從提示復原', async () => {
  const t = await addTable('訂閱');
  window.location.hash = `#/tables?table=${t.id}`;
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: '從試算表貼上' }));
  const drawer = within(screen.getByRole('dialog'));
  fireEvent.paste(drawer.getByLabelText(/^貼上內容/), { clipboardData: { getData: () => SHEET } });
  expect(drawer.getByLabelText<HTMLInputElement>('第一列是欄位名稱').checked).toBe(true);
  fireEvent.change(drawer.getByLabelText('使用中 放到哪裡'), { target: { value: 'skip' } });
  fireEvent.click(drawer.getByRole('button', { name: '加入 2 列' }));
  expect((await screen.findByLabelText<HTMLInputElement>('第 1 列 名稱')).value).toBe('Figma');
  expect(table().columns.map((c) => c.name)).toEqual(['名稱', '月費', '續訂日']);
  fireEvent.click(await screen.findByRole('button', { name: '復原' }));
  await waitFor(() => expect(rows()).toEqual([]));
});

it('在格子裡貼上多欄內容會改用整批貼上，單格則照常', async () => {
  const t = await addTable('訂閱');
  await addRow(t.id);
  window.location.hash = `#/tables?table=${t.id}`;
  render(<App />);
  const cell = screen.getByLabelText('第 1 列 名稱');
  const paste = (text: string) => {
    const event = createEvent.paste(cell, { clipboardData: { getData: () => text } });
    fireEvent(cell, event);
    return event.defaultPrevented;
  };
  expect(paste('Figma')).toBe(false);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(paste('Figma\t1')).toBe(true);
  expect(within(await screen.findByRole('dialog')).getByRole('button', { name: '加入 1 列' })).toBeTruthy();
});
