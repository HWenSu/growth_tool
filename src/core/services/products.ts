import { useMemo } from 'react';
import { useFocusSessions, useMoney, useProducts, useProjects } from '@/core/store';
import type { FocusSession, Money, Product } from '@/core/types';
import { toDateKey } from '@/core/utils/date';
import { addProject } from './projects';
import { inPeriod } from './review';

/** 依照平常想看到的順序：會帶來收入的在前 */
export const PRODUCT_STATUSES: { value: Product['status']; label: string }[] = [
  { value: 'selling', label: '販售中' },
  { value: 'making', label: '製作中' },
  { value: 'validating', label: '驗證中' },
  { value: 'idea', label: '構想' },
  { value: 'retired', label: '已停售' },
];

export const productStatusLabel = (status: Product['status']) => PRODUCT_STATUSES.find((s) => s.value === status)!.label;

const compareKey = (title: string) => title.normalize('NFKC').replace(/\s/g, '').toLowerCase();
export const findProduct = <T extends { title: string }>(products: T[], title: string): T | undefined => products.find((p) => compareKey(p.title) === compareKey(title));

export async function addProduct(title: string): Promise<Product> {
  const same = findProduct(useProducts.getState().items, title);
  if (same) throw new Error(`「${same.title}」已經在「${productStatusLabel(same.status)}」裡。`);
  return useProducts.getState().add({ title });
}

const getProduct = (id: string) => {
  const product = useProducts.getState().items.find((p) => p.id === id);
  if (!product) throw new Error('找不到這個產品。');
  return product;
};

/** 第一次改成販售中時記下日期，改回來不會清掉 */
export const setProductStatus = async (id: string, status: Product['status']) =>
  useProducts.getState().update(id, {
    status,
    ...(status === 'selling' && { launchedOn: getProduct(id).launchedOn ?? toDateKey() }),
  });

/** 一個專案只屬於一個產品，時數才不會重複計算 */
export async function linkProject(id: string, projectId: string) {
  const taken = useProducts.getState().items.find((p) => p.projectIds.includes(projectId));
  if (taken) throw new Error(`這個專案已經連到「${taken.title}」。`);
  await useProducts.getState().update(id, { projectIds: [...getProduct(id).projectIds, projectId] });
}

export const unlinkProject = async (id: string, projectId: string) =>
  useProducts.getState().update(id, { projectIds: getProduct(id).projectIds.filter((x) => x !== projectId) });

export async function createProjectFor(id: string) {
  const { title, tagIds } = getProduct(id);
  const project = await addProject({ title: `製作 ${title}`, status: 'active', tagIds });
  try {
    await linkProject(id, project.id);
  } catch (e) {
    await useProjects.getState().remove(project.id); // 不要留下沒連上的專案
    throw e;
  }
  return project;
}

// ── 計算 ──────────────────────────────

export interface Totals {
  income: number;
  expense: number;
  net: number;
  seconds: number;
}

const cents = (n: number) => Math.round(n * 100) / 100;

export function sumMoney(entries: Pick<Money, 'kind' | 'amount'>[]): Omit<Totals, 'seconds'> {
  let income = 0;
  let expense = 0;
  for (const e of entries) {
    if (e.kind === 'income') income += e.amount;
    else expense += e.amount;
  }
  return { income: cents(income), expense: cents(expense), net: cents(income - expense) };
}

/** 時數太短時算出來的數字沒有意義，回傳 null */
export const hourlyRate = ({ net, seconds }: Pick<Totals, 'net' | 'seconds'>): number | null =>
  seconds >= 3600 ? Math.round(net / (seconds / 3600)) : null;

export interface ProductTotals extends Totals {
  /** null 是沒有指定產品（或產品已刪除）的收支 */
  productId: string | null;
}

/**
 * 每個產品的收支與投入時數。key 是年或月，不給就是全部。
 * 時數來自連結的專案，所以專注時選對專案就會自動累計。
 */
export function totalsByProduct(products: Product[], money: Money[], sessions: FocusSession[], key?: string): ProductTotals[] {
  const productOf = new Map(products.flatMap((p) => p.projectIds.map((projectId) => [projectId, p.id] as const)));
  const seconds = new Map<string, number>();
  for (const s of sessions) {
    const id = s.projectId && productOf.get(s.projectId);
    if (id && (!key || inPeriod(toDateKey(new Date(s.startedAt)), key))) seconds.set(id, (seconds.get(id) ?? 0) + s.focusedSeconds);
  }
  const known = new Set(products.map((p) => p.id));
  const entries = new Map<string | null, Money[]>();
  for (const m of money) {
    if (key && !inPeriod(m.date, key)) continue;
    const id = m.productId && known.has(m.productId) ? m.productId : null;
    const list = entries.get(id);
    if (list) list.push(m);
    else entries.set(id, [m]);
  }
  return [...products.map((p) => p.id), null].map((productId) => ({
    productId, ...sumMoney(entries.get(productId) ?? []), seconds: productId ? (seconds.get(productId) ?? 0) : 0,
  }));
}

export function useProductTotals(key?: string): ProductTotals[] {
  const products = useProducts((s) => s.items);
  const money = useMoney((s) => s.items);
  const sessions = useFocusSessions((s) => s.items);
  return useMemo(() => totalsByProduct(products, money, sessions, key), [products, money, sessions, key]);
}
