import { useTableRows, useTables } from '@/core/store';
import type { Table } from '@/core/types';
import { newId } from '@/core/utils/id';
import { toHttpUrl } from '@/core/utils/text';
import { parseNumber, type CellValue, type Column, type ColumnType } from './tables';

/** 一次貼太多會塞滿瀏覽器的儲存空間 */
export const MAX_ROWS = 2000;

function split(text: string, delimiter: string, quotes: boolean): string[][] | null {
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (quotes && char === '"' && cell === '') quoted = true;
    else if (char === delimiter || char === '\n') {
      rows.at(-1)!.push(cell);
      cell = '';
      if (char === '\n') rows.push([]);
    } else cell += char;
  }
  if (quoted) return null; // 引號沒有成對，代表它只是普通文字
  rows.at(-1)!.push(cell);
  return rows;
}

/**
 * 解析從試算表複製的內容（以 Tab 分隔，儲存格內有換行時會加引號），也接受 CSV。
 * 去掉整列空白的，並把每一列補到一樣多欄。
 */
export function parseSheet(input: string): string[][] {
  const text = input.replace(/\r\n?/g, '\n');
  const read = (delimiter: string) =>
    (split(text, delimiter, true) ?? split(text, delimiter, false)!)
      .map((row) => row.map((cell) => cell.trim()))
      .filter((row) => row.some(Boolean));

  let rows = read('\t');
  if (!text.includes('\t')) {
    // 每一列的逗號數都相同才當成 CSV，否則一句有逗號的話會被拆開
    const csv = read(',');
    if (csv.length > 1 && csv[0]!.length > 1 && csv.every((r) => r.length === csv[0]!.length)) rows = csv;
  }
  const width = Math.max(0, ...rows.map((r) => r.length));
  return rows.map((r) => [...r, ...Array<string>(width - r.length).fill('')]);
}

/** 可以帶貨幣符號；電話、編號這類開頭是 0 或位數太長的不當成數字，避免改掉內容 */
export function toNumber(text: string): number | null {
  const clean = text.replace(/^(NT\$|US\$|[$¥€£])\s*/i, '');
  if (/^[-+]?0\d/.test(clean) || clean.replace(/\D/g, '').length > 15 || !/^[-+]?[\d,]*\.?\d+$/.test(clean)) return null;
  return parseNumber(clean);
}

/** 只接受年份在前的日期；03/04/2026 分不清月日，寧可保留原文 */
function toDate(text: string): string | null {
  const match = /^(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?$/.exec(text);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

const YES = ['true', 'yes', 'y', 'v', '1', '是', '✓', '✔', '☑', '✅'];
const NO = ['false', 'no', 'n', '0', '否', '☐', '✗'];

/** 換成欄位種類的值；讀不懂回傳 undefined */
function convert(text: string, type: ColumnType): CellValue | undefined {
  if (text === '') return null;
  switch (type) {
    case 'number':
      return toNumber(text) ?? undefined;
    case 'date':
      return toDate(text) ?? undefined;
    case 'checkbox':
      return YES.includes(text.toLowerCase()) ? true : NO.includes(text.toLowerCase()) ? false : undefined;
    default:
      return text;
  }
}

export function guessType(values: string[]): ColumnType {
  const filled = values.filter(Boolean);
  if (filled.length === 0) return 'text';
  if (filled.every((v) => /^(true|false)$/i.test(v))) return 'checkbox';
  if (filled.every((v) => toNumber(v) !== null)) return 'number';
  if (filled.every((v) => toDate(v) !== null)) return 'date';
  if (filled.every((v) => /^https?:\/\//i.test(v) && toHttpUrl(v))) return 'link';
  return 'text';
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** 猜第一列是不是欄位名稱；猜錯可以在畫面上改 */
export function guessHeader(rows: string[][], table: Table, isEmpty: boolean): boolean {
  if (rows.length < 2) return false;
  const [first, ...rest] = rows as [string[], ...string[][]];
  // 內容可能剛好和某個欄位同名，至少一半相同才算標題
  const names = first.filter(Boolean);
  const matched = names.filter((name) => table.columns.some((c) => sameName(c.name, name)));
  if (matched.length > 0 && matched.length * 2 >= names.length) return true;
  if (first.some((cell) => cell !== '' && guessType([cell]) !== 'text')) return false;
  return isEmpty || first.some((_, i) => guessType(rest.map((r) => r[i]!)) !== 'text');
}

/** 每一欄要放到哪裡 */
export type Target = { to: 'column'; id: string } | { to: 'new'; type: ColumnType } | { to: 'skip' };

export interface Source {
  name: string;
  values: string[];
}

export function toSources(rows: string[][], header: boolean): Source[] {
  const body = header ? rows.slice(1) : rows;
  return (rows[0] ?? []).map((first, i) => ({
    name: (header && first.replace(/\s+/g, ' ')) || `欄位 ${i + 1}`,
    values: body.map((r) => r[i]!),
  }));
}

/** 有標題就用名稱對應現有欄位，沒有就依順序；對不到的建立新欄位 */
export function guessTargets(sources: Source[], table: Table, header: boolean): Target[] {
  const used = new Set<string>();
  return sources.map((source, i) => {
    const column = header
      ? table.columns.find((c) => sameName(c.name, source.name) && !used.has(c.id))
      : table.columns[i];
    if (!column) return { to: 'new', type: guessType(source.values) };
    used.add(column.id);
    return { to: 'column', id: column.id };
  });
}

const typeOf = (target: Target, table: Table): ColumnType | undefined =>
  target.to === 'new' ? target.type : target.to === 'column' ? table.columns.find((c) => c.id === target.id)?.type : undefined;

/** 有幾格的內容不符合欄位種類 */
export function countUnreadable(source: Source, target: Target, table: Table): number {
  const type = typeOf(target, table);
  return type ? source.values.filter((v) => convert(v, type) === undefined).length : 0;
}

/** 加到表格最後面，回傳復原用的函式。讀不懂的內容保留原文，把欄位改成文字就看得到 */
export async function importRows(tableId: string, sources: Source[], targets: Target[]): Promise<() => Promise<void>> {
  const table = useTables.getState().items.find((t) => t.id === tableId);
  if (!table) throw new Error('找不到這個表格。');
  const count = sources[0]?.values.length ?? 0;
  if (count === 0) throw new Error('沒有可以加入的內容。');
  if (count > MAX_ROWS) throw new Error(`一次最多 ${MAX_ROWS} 列，請分批貼上。`);
  const chosen = targets.flatMap((t) => (t.to === 'column' ? [t.id] : []));
  const twice = table.columns.find((c) => chosen.filter((id) => id === c.id).length > 1);
  if (twice) throw new Error(`有兩欄都放到「${twice.name}」，請改掉其中一欄。`);
  if (targets.every((t) => t.to === 'skip')) throw new Error('至少要選一欄加入。');

  const existing = useTableRows.getState().items.filter((r) => r.tableId === tableId);
  // 剛建立的表格只有一個預設欄位，用不到就直接換掉
  const isFresh = existing.length === 0 && table.columns.length === 1 && chosen.length === 0;
  const columns: Column[] = isFresh ? [] : structuredClone(table.columns);
  const cells: Record<string, CellValue>[] = Array.from({ length: count }, () => ({}));

  sources.forEach((source, i) => {
    const target = targets[i]!;
    if (target.to === 'skip') return;
    let column = target.to === 'column' ? columns.find((c) => c.id === target.id) : undefined;
    if (!column) {
      column = { id: newId('col'), name: source.name, type: target.to === 'new' ? target.type : 'text', options: [] };
      columns.push(column);
    }
    const { id, type, options } = column;
    const optionId = (label: string) => {
      let option = options.find((o) => o.label === label);
      if (!option) options.push((option = { id: newId('opt'), label }));
      return option.id;
    };
    source.values.forEach((text, row) => {
      if (text === '') return;
      cells[row]![id] = type === 'select' ? optionId(text) : (convert(text, type) ?? text);
    });
  });

  const { update } = useTables.getState();
  const start = Math.max(0, ...existing.map((r) => r.sortOrder)) + 1;
  await update(tableId, { columns });
  try {
    const added = await useTableRows.getState().addMany(cells.map((c, i) => ({ tableId, cells: c, sortOrder: start + i })));
    return async () => {
      await useTableRows.getState().removeMany(added.map((r) => r.id));
      await update(tableId, { columns: table.columns });
    };
  } catch (e) {
    await update(tableId, { columns: table.columns }); // 空間不足等情況，不要只留下空欄位
    throw e;
  }
}
