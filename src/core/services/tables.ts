import { useTableRows, useTables } from '@/core/store';
import type { Table, TableRow } from '@/core/types';
import { newId } from '@/core/utils/id';
import { moveOne, nextSortOrder } from '@/core/utils/order';

export type Column = Table['columns'][number];
export type ColumnType = Column['type'];
export type CellValue = TableRow['cells'][string];

export const COLUMN_TYPES: { value: ColumnType; label: string }[] = [
  { value: 'text', label: '文字' },
  { value: 'number', label: '數字' },
  { value: 'date', label: '日期' },
  { value: 'checkbox', label: '勾選' },
  { value: 'select', label: '單選' },
  { value: 'link', label: '連結' },
];

/** 接受千分位逗號；不是數字回傳 null */
export function parseNumber(text: string): number | null {
  const clean = text.trim().replaceAll(',', '');
  const value = Number(clean);
  return clean !== '' && Number.isFinite(value) ? value : null;
}

/**
 * 依欄位種類解讀儲存的值。
 * 更改種類時不改寫原本的內容，讀不懂的顯示為空白，改回來就會復原。
 */
export function readCell(column: Column, raw: CellValue | undefined): CellValue {
  if (raw === undefined || raw === null) return null;
  switch (column.type) {
    case 'text':
    case 'link':
      if (typeof raw === 'boolean') return null;
      return column.options.find((o) => o.id === raw)?.label ?? String(raw);
    case 'number':
      return typeof raw === 'number' ? raw : typeof raw === 'string' ? parseNumber(raw) : null;
    case 'date':
      return typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
    case 'checkbox':
      return raw === true;
    case 'select':
      return column.options.find((o) => o.id === raw)?.id ?? null;
  }
}

/** 顯示與搜尋用的文字；沒有內容時是空字串 */
export function cellText(column: Column, raw: CellValue | undefined): string {
  const value = readCell(column, raw);
  if (value === null || value === false) return '';
  if (value === true) return column.name;
  if (column.type === 'select') return column.options.find((o) => o.id === value)!.label;
  if (column.type === 'date') return String(value).replaceAll('-', '/');
  return String(value);
}

export const rowText = (table: Table, row: TableRow) => table.columns.map((c) => cellText(c, row.cells[c.id])).join('\n');

/** 一列的名稱：第一個有內容的欄位 */
export const rowTitle = (table: Table, row: TableRow) =>
  table.columns.map((c) => cellText(c, row.cells[c.id])).find(Boolean) ?? '空白列';

const isEmpty = (value: CellValue) => value === null || value === '';

/** 依欄位排序；不論升冪或降冪，空白都放最後 */
export function sortRows(rows: TableRow[], table: Table): TableRow[] {
  const inOrder = [...rows].sort((a, b) => a.sortOrder - b.sortOrder);
  const column = table.columns.find((c) => c.id === table.sort?.columnId);
  if (!table.sort || !column) return inOrder;
  const direction = table.sort.desc ? -1 : 1;
  const key = (row: TableRow) => {
    const value = readCell(column, row.cells[column.id]);
    // 單選依選項的排列順序，而不是名稱
    return column.type === 'select' && value !== null ? column.options.findIndex((o) => o.id === value) : value;
  };
  return inOrder.sort((rowA, rowB) => {
    const a = key(rowA);
    const b = key(rowB);
    if (isEmpty(a) || isEmpty(b)) return Number(isEmpty(a)) - Number(isEmpty(b));
    const order =
      typeof a === 'string' && typeof b === 'string'
        ? a.localeCompare(b, 'zh-Hant', { numeric: true })
        : Number(a) - Number(b);
    return order * direction;
  });
}

const getTable = (id: string) => {
  const table = useTables.getState().items.find((t) => t.id === id);
  if (!table) throw new Error('找不到這個表格。');
  return table;
};

const newColumn = (name: string, type: ColumnType = 'text'): Column => ({ id: newId('col'), name, type, options: [] });

export const addTable = (title: string) => useTables.getState().add({ title, columns: [newColumn('名稱')] });

export const addRow = (tableId: string) => {
  const { items, add } = useTableRows.getState();
  return add({ tableId, sortOrder: nextSortOrder(items.filter((r) => r.tableId === tableId)) });
};

/** visibleIds 是拖曳後畫面上的順序 */
export const moveRow = async (tableId: string, visibleIds: string[], rowId: string) => {
  const { items, updateMany } = useTableRows.getState();
  await updateMany(moveOne(items.filter((r) => r.tableId === tableId), visibleIds, rowId));
};

/** 每次都從最新資料改，連續編輯不同欄位才不會互相蓋掉 */
export const setCell = async (rowId: string, columnId: string, value: CellValue) => {
  const { items, update } = useTableRows.getState();
  const row = items.find((r) => r.id === rowId);
  if (!row) throw new Error('找不到這一列。');
  await update(rowId, { cells: { ...row.cells, [columnId]: value } });
};

export const editColumns = async (tableId: string, edit: (columns: Column[]) => Column[]) =>
  useTables.getState().update(tableId, { columns: edit(getTable(tableId).columns) });

export const editColumn = (tableId: string, columnId: string, patch: Partial<Column>) =>
  editColumns(tableId, (list) => list.map((c) => (c.id === columnId ? { ...c, ...patch } : c)));

export const addColumn = (tableId: string, name: string) => editColumns(tableId, (list) => [...list, newColumn(name)]);

/** 新增選項並回傳 ID；同名的選項直接沿用 */
export async function addOption(tableId: string, columnId: string, label: string): Promise<string> {
  const column = getTable(tableId).columns.find((c) => c.id === columnId);
  if (!column) throw new Error('找不到這個欄位。');
  const clean = label.trim();
  const same = column.options.find((o) => o.label === clean);
  if (same) return same.id;
  const option = { id: newId('opt'), label: clean };
  await editColumn(tableId, columnId, { options: [...column.options, option] });
  return option.id;
}

/** 更改欄位種類。改成單選時，用現有的內容建立選項 */
export async function changeColumnType(tableId: string, columnId: string, type: ColumnType): Promise<void> {
  const column = getTable(tableId).columns.find((c) => c.id === columnId);
  if (!column) throw new Error('找不到這個欄位。');
  if (type === 'select' && column.type !== 'checkbox') {
    const rows = useTableRows.getState().items.filter((r) => r.tableId === tableId);
    const texts = rows.map((r) => ({ row: r, text: cellText(column, r.cells[columnId]).trim() })).filter((x) => x.text);
    const options = [...column.options];
    for (const { text } of texts) {
      if (!options.some((o) => o.label === text)) options.push({ id: newId('opt'), label: text });
    }
    await editColumn(tableId, columnId, { type, options });
    await useTableRows.getState().updateMany(
      texts.map(({ row, text }) => ({
        id: row.id,
        patch: { cells: { ...row.cells, [columnId]: options.find((o) => o.label === text)!.id } },
      })),
    );
    return;
  }
  await editColumn(tableId, columnId, { type });
}

/** 篩選條件；null 是不篩選。單選的 value 是選項 ID，勾選是 true／false */
export interface CellFilter {
  columnId: string;
  value: string | boolean;
}

export function matchesFilter(table: Table, row: TableRow, filter: CellFilter | null): boolean {
  const column = table.columns.find((c) => c.id === filter?.columnId);
  if (!filter || !column) return true;
  return (readCell(column, row.cells[column.id]) ?? false) === filter.value;
}

export const tableSearchText = (table: Table) => [table.title, ...table.columns.map((c) => c.name)].join('\n');
