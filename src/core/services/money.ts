import { useMoney, useProducts } from '@/core/store';
import type { Money, Product } from '@/core/types';
import { findProduct } from './products';
import { parseSheet, toNumber } from './tablePaste';

export const MONEY_KINDS: { value: Money['kind']; label: string }[] = [
  { value: 'income', label: '收入' },
  { value: 'expense', label: '支出' },
];
export const moneyKindLabel = (kind: Money['kind']) => (kind === 'income' ? '收入' : '支出');

const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
/** 例：NT$1,200、-NT$300 */
export const formatMoney = (value: number) => `${value < 0 ? '-' : ''}NT$${format.format(Math.abs(value))}`;

const round = (n: number) => Math.round(n * 100) / 100;

/** 接受 1,200、NT$1200、-$12.5、(12.5) 這些寫法；讀不懂回傳 null */
export function parseAmount(input: string): number | null {
  let text = input.normalize('NFKC').trim().replace(/\s*(TWD|USD|元)$/i, '').replace(/^(TWD|USD)\s*/i, '');
  const wrapped = /^\((.+)\)$/.exec(text);
  const minus = /^[-−]/.test(text);
  text = wrapped ? wrapped[1]! : minus ? text.slice(1) : text;
  const value = toNumber(text.trim());
  if (value === null || (value < 0 && (wrapped || minus))) return null;
  return round(wrapped || minus ? -value : value);
}

/** 日期後面帶時間也可以，例如平台匯出的 2026-12-30 08:11:00 UTC */
export function parseDay(text: string): string | null {
  const match = /^(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})(?:日|(?=[T\s])|$)/.exec(text.trim());
  if (!match) return null;
  const [y, m, d] = match.slice(1).map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.toISOString().slice(0, 10) : null;
}

export const sortMoney = (list: Money[]) =>
  [...list].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

// ── 從平台報表貼上 ─────────────────────

export const MAX_PASTE = 2000;
export const ROLES = ['date', 'amount', 'product', 'note'] as const;
export type Role = (typeof ROLES)[number];
/** 每種內容在第幾欄；null 代表沒有 */
export type Mapping = Record<Role, number | null>;

const NAMES: Record<Role, RegExp[]> = {
  date: [/日期|date|時間|time|created/i],
  // 實際入帳的欄位優先於售價
  amount: [/淨|實收|入帳|\bnet\b|payout|earning|proceeds/i, /金額|amount|total|收入|price|售價/i],
  product: [/產品|商品|品名|product|item|title/i],
  note: [/備註|說明|note|description|memo/i],
};

export interface Sheet {
  header: string[];
  rows: string[][];
}

/** 第一列沒有日期和金額，後面才有，就當作欄位名稱 */
export function readSheet(text: string): Sheet {
  const all = parseSheet(text);
  const isData = (row: string[]) => row.some((c) => parseDay(c) !== null) && row.some((c) => parseAmount(c) !== null);
  const hasHeader = all.length > 1 && !isData(all[0]!);
  return { header: hasHeader ? all[0]! : (all[0] ?? []).map((_, i) => `第 ${i + 1} 欄`), rows: hasHeader ? all.slice(1) : all };
}

export function guessMapping({ header, rows }: Sheet, products: Product[]): Mapping {
  const used = new Set<number>();
  const columns = header.map((name, i) => ({ i, name, values: rows.map((r) => r[i]!).filter(Boolean) }));
  const most = (values: string[], ok: (v: string) => boolean) => values.length > 0 && values.filter(ok).length * 2 >= values.length;
  const isAmount = (v: string) => parseAmount(v) !== null;
  const isDay = (v: string) => parseDay(v) !== null;
  const fits: Record<Role, (values: string[]) => boolean> = {
    date: (v) => most(v, isDay),
    amount: (v) => most(v, isAmount),
    product: (v) => most(v, (x) => !isAmount(x) && !isDay(x)),
    note: () => true,
  };
  const take = (role: Role): number | null => {
    const free = columns.filter((c) => !used.has(c.i) && fits[role](c.values));
    const named = NAMES[role].map((name) => free.find((c) => name.test(c.name))).find(Boolean);
    const guessed =
      role === 'date' ? free[0]
      : role === 'amount' ? free.at(-1)
      : role === 'product' ? free.find((c) => most(c.values, (v) => !!findProduct(products, v)))
      : undefined;
    const found = named ?? guessed;
    if (found) used.add(found.i);
    return found?.i ?? null;
  };
  return { date: take('date'), amount: take('amount'), product: take('product'), note: take('note') };
}

export interface Draft {
  kind: Money['kind'];
  date: string;
  amount: number;
  productId: string | null;
  /** 還沒建立的產品 */
  newProduct: string;
  note: string;
}

export interface Plan {
  drafts: Draft[];
  /** 看不懂日期或金額的列，從 1 開始 */
  unreadable: number[];
  /** 和已有的紀錄完全相同，不會再加一次 */
  duplicates: number;
}

const keyOf = (d: Pick<Draft, 'kind' | 'date' | 'amount' | 'productId' | 'note'>) => [d.kind, d.date, d.amount, d.productId ?? '', d.note].join('|');

/**
 * 看看貼上的內容會變成哪些紀錄。負數（例如退款）算支出。
 * 報表常常會重複匯出同一段時間，所以已經有的不再加；同一天賣出兩份相同的則兩筆都保留。
 */
export function planPaste(
  sheet: Sheet, mapping: Mapping, products: Product[], existing: Money[],
  options: { rate: number; productId: string | null },
): Plan {
  const plan: Plan = { drafts: [], unreadable: [], duplicates: 0 };
  const have = new Map<string, number>();
  for (const m of existing) have.set(keyOf(m), (have.get(keyOf(m)) ?? 0) + 1);
  sheet.rows.forEach((row, i) => {
    const cell = (role: Role) => (mapping[role] === null ? '' : row[mapping[role]!]!);
    const date = parseDay(cell('date'));
    const raw = parseAmount(cell('amount'));
    if (!date || raw === null) return void plan.unreadable.push(i + 1);
    const amount = round(Math.abs(raw) * options.rate);
    if (amount === 0) return; // 免費下載等沒有金額的列
    const name = cell('product');
    const product = name ? findProduct(products, name) : undefined;
    const draft: Draft = {
      kind: raw < 0 ? 'expense' : 'income', date, amount, note: cell('note'),
      productId: name ? (product?.id ?? null) : options.productId, newProduct: name && !product ? name : '',
    };
    const count = draft.newProduct ? 0 : (have.get(keyOf(draft)) ?? 0);
    if (count > 0) {
      have.set(keyOf(draft), count - 1);
      plan.duplicates++;
    } else plan.drafts.push(draft);
  });
  return plan;
}

/** 找不到的產品會一起建立。回傳復原用的函式 */
export async function importMoney(drafts: Draft[]): Promise<() => Promise<void>> {
  if (drafts.length === 0) throw new Error('沒有可以加入的紀錄。');
  if (drafts.length > MAX_PASTE) throw new Error(`一次最多 ${MAX_PASTE} 筆，請分批貼上。`);
  const names: string[] = [];
  for (const { newProduct } of drafts) {
    // 報表裡大小寫或空白不同的，視為同一個產品
    if (newProduct && !names.some((n) => findProduct([{ title: n }], newProduct))) names.push(newProduct);
  }
  const created = names.length > 0 ? await useProducts.getState().addMany(names.map((title) => ({ title, status: 'selling' as const }))) : [];
  const undoProducts = async () => {
    if (created.length > 0) await useProducts.getState().removeMany(created.map((p) => p.id));
  };
  try {
    const added = await useMoney.getState().addMany(
      drafts.map(({ newProduct, productId, ...rest }) => ({ ...rest, productId: newProduct ? findProduct(created, newProduct)!.id : productId })),
    );
    return async () => {
      await useMoney.getState().removeMany(added.map((m) => m.id));
      await undoProducts();
    };
  } catch (e) {
    await undoProducts();
    throw e;
  }
}
