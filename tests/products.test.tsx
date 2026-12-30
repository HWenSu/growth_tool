import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { createBackup } from '@/core/backup';
import { guessMapping, importMoney, parseAmount, parseDay, planPaste, readSheet, formatMoney } from '@/core/services/money';
import { addProduct, createProjectFor, hourlyRate, linkProject, setProductStatus, totalsByProduct } from '@/core/services/products';
import { loadAll, useFocusSessions, useMoney, useProducts, useProjects } from '@/core/store';
import { toDateKey } from '@/core/utils/date';

beforeEach(async () => {
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
});
afterEach(cleanup);
const open = (path = '/products') => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const products = () => useProducts.getState().items;
const money = () => useMoney.getState().items;
const focus = (projectId: string, hours: number, startedAt = new Date().toISOString()) =>
  useFocusSessions.getState().add({ projectId, startedAt, endedAt: startedAt, focusedSeconds: hours * 3600, result: 'completed' });
const paste = (text: string, options = { rate: 1, productId: null as string | null }) => {
  const sheet = readSheet(text);
  return planPaste(sheet, guessMapping(sheet, products()), products(), money(), options);
};

describe('讀懂金額與日期', () => {
  it.each([
    ['1200', 1200], ['1,200.5', 1200.5], ['NT$ 1,200', 1200], ['$0.99', 0.99], ['-$12.50', -12.5], ['($12.50)', -12.5], ['１２００', 1200], ['12 USD', 12],
    ['', null], ['免費', null], ['1.2.3', null], ['--5', null],
  ])('%s', (text, value) => expect(parseAmount(text)).toBe(value));

  it.each([
    ['2026-12-30', '2026-12-30'], ['2026/1/5', '2026-01-05'], ['2026-12-30 08:11:00 UTC', '2026-12-30'], ['2026-12-30T08:11:00Z', '2026-12-30'], ['2026年12月3日', '2026-12-03'],
    ['12/30/2026', null], ['2026-02-30', null], ['2026-12-305', null],
  ])('%s', (text, value) => expect(parseDay(text)).toBe(value));

  it('顯示金額', () => {
    expect([formatMoney(1234567), formatMoney(-300), formatMoney(12.5), formatMoney(0)]).toEqual(['NT$1,234,567', '-NT$300', 'NT$12.5', 'NT$0']);
  });
});

describe('產品', () => {
  it('同名不重複；第一次販售時記下日期，改回來再販售不會改掉', async () => {
    const p = await addProduct('Icon Kit');
    await expect(addProduct('icon  kit')).rejects.toThrow('已經在「構想」裡');
    await setProductStatus(p.id, 'selling');
    expect(products()[0]!.launchedOn).toBe(toDateKey());
    await useProducts.getState().update(p.id, { launchedOn: '2026-01-01' });
    await setProductStatus(p.id, 'retired');
    await setProductStatus(p.id, 'selling');
    expect(products()[0]!.launchedOn).toBe('2026-01-01');
  });

  it('一個專案只能屬於一個產品；時數與收支分開計算，刪掉的產品歸到未指定', async () => {
    const a = await addProduct('A');
    const b = await addProduct('B');
    const project = await createProjectFor(a.id);
    expect(project.title).toBe('製作 A');
    await expect(linkProject(b.id, project.id)).rejects.toThrow('已經連到「A」');
    await focus(project.id, 2);
    await focus('other', 5);
    const add = useMoney.getState().add;
    await add({ kind: 'income', amount: 1000.1, date: '2026-12-01', productId: a.id });
    await add({ kind: 'income', amount: 0.2, date: '2026-12-01', productId: a.id });
    await add({ kind: 'expense', amount: 300, date: '2026-11-01', productId: a.id });
    await add({ kind: 'expense', amount: 90, date: '2026-12-01', productId: 'gone' });
    const totals = (key?: string) => totalsByProduct(products(), money(), useFocusSessions.getState().items, key);
    expect(totals()).toEqual([
      { productId: a.id, income: 1000.3, expense: 300, net: 700.3, seconds: 7200 },
      { productId: b.id, income: 0, expense: 0, net: 0, seconds: 0 },
      { productId: null, income: 0, expense: 90, net: -90, seconds: 0 },
    ]);
    expect(totals('2026-11')[0]).toMatchObject({ net: -300 });
    expect(hourlyRate(totals()[0]!)).toBe(350);
    expect(hourlyRate({ net: 700, seconds: 1800 })).toBeNull();
  });

  it('從畫面新增、改狀態、建立製作專案、記一筆收入', async () => {
    open();
    fireEvent.change(screen.getByLabelText('新產品'), { target: { value: '簡報模板' } });
    fireEvent.click(screen.getByRole('button', { name: '新增' }));
    fireEvent.click(await screen.findByRole('button', { name: /簡報模板/ }));
    const drawer = within(screen.getByRole('dialog', { name: '產品' }));
    fireEvent.change(drawer.getByLabelText('狀態'), { target: { value: 'selling' } });
    expect(await drawer.findByLabelText('上架日')).toBeTruthy();
    fireEvent.change(drawer.getByLabelText('售價（台幣）'), { target: { value: '1,290' } });
    await waitFor(() => expect(products()[0]!.price).toBe(1290));
    fireEvent.click(drawer.getByRole('button', { name: '建立製作專案' }));
    expect(await drawer.findByRole('link', { name: /製作 簡報模板/ })).toBeTruthy();
    fireEvent.change(drawer.getByLabelText('金額（台幣）'), { target: { value: '1,150' } });
    fireEvent.click(drawer.getByRole('button', { name: '記下收入' }));
    expect(await drawer.findByText(/已記下 .* 收入 NT\$1,150/)).toBeTruthy();
    expect(money()[0]).toMatchObject({ kind: 'income', amount: 1150, productId: products()[0]!.id, date: toDateKey() });
  });
});

describe('收支', () => {
  it('擋下不正確的金額；記下後可以修改與刪除復原', async () => {
    open('/products?view=money');
    const amount = screen.getByLabelText<HTMLInputElement>('金額（台幣）');
    const submit = () => fireEvent.click(screen.getByRole('button', { name: /^記下/ }));
    for (const bad of ['', '0', '-5', 'abc']) {
      fireEvent.change(amount, { target: { value: bad } });
      submit();
      expect(screen.getByRole('alert').textContent).toContain('請輸入金額');
    }
    fireEvent.click(screen.getByRole('button', { name: '支出' }));
    fireEvent.change(amount, { target: { value: '480' } });
    fireEvent.change(screen.getByLabelText('說明（選填）'), { target: { value: 'Figma 訂閱' } });
    submit();
    expect(amount.value).toBe('');
    fireEvent.click(await screen.findByRole('button', { name: /Figma 訂閱/ }));
    const drawer = within(screen.getByRole('dialog', { name: '收支紀錄' }));
    fireEvent.change(drawer.getByLabelText('金額（台幣）'), { target: { value: '500' } });
    await waitFor(() => expect(money()[0]!.amount).toBe(500));
    fireEvent.change(drawer.getByLabelText('金額（台幣）'), { target: { value: '' } });
    expect(money()[0]!.amount).toBe(500);
    fireEvent.click(drawer.getByRole('button', { name: '刪除紀錄' }));
    fireEvent.click(await screen.findByRole('button', { name: '復原' }));
    await waitFor(() => expect(money()).toHaveLength(1));
  });

  it('月與年的合計、每月表格可以點進該月；補記過去的月份預設月底', async () => {
    const p = await addProduct('模板');
    const add = useMoney.getState().add;
    await add({ kind: 'income', amount: 3000, date: '2026-02-10', productId: p.id });
    await add({ kind: 'expense', amount: 500, date: '2026-02-11' });
    await add({ kind: 'income', amount: 200, date: '2026-01-31', productId: p.id });
    open('/products?view=money&period=2026');
    expect(screen.getByText('淨利', { selector: 'dt' }).parentElement!.textContent).toContain('NT$2,700');
    fireEvent.click(screen.getByRole('button', { name: '2 月' }));
    const tile = screen.getByText('淨利', { selector: 'dt' }).parentElement!;
    expect(tile.textContent).toContain('NT$2,500');
    expect(tile.textContent).toContain('前一個月 NT$200');
    expect(screen.getByLabelText<HTMLInputElement>('日期').value).toBe('2026-02-28');
  });
});

describe('從報表貼上', () => {
  it('認得欄位名稱，優先用淨收入；退款算支出，免費的略過，換算匯率', async () => {
    const p = await addProduct('Icon Kit');
    const plan = paste(
      'Purchase Date\tItem Name\tEmail\tSale Price ($)\tNet Total ($)\n2026-12-01 10:00:00\ticon kit\ta@x.com\t10\t8.55\n2026-12-02\tNew One\tb@x.com\t10\t$8.55\n2026-12-03\tIcon Kit\tc@x.com\t10\t-8.55\n2026-12-04\tIcon Kit\td@x.com\t0\t0\n12/05/2026\tIcon Kit\te@x.com\t10\t8.55',
      { rate: 31.5, productId: null },
    );
    expect(plan.drafts).toEqual([
      { kind: 'income', date: '2026-12-01', amount: 269.33, productId: p.id, newProduct: '', note: '' },
      { kind: 'income', date: '2026-12-02', amount: 269.33, productId: null, newProduct: 'New One', note: '' },
      { kind: 'expense', date: '2026-12-03', amount: 269.33, productId: p.id, newProduct: '', note: '' },
    ]);
    expect(plan.unreadable).toEqual([5]);
  });

  it('重貼同一份不會重複；同一天賣出兩份相同的都保留；復原會連新產品一起拿掉', async () => {
    const text = '日期\t產品\t金額\n2026-12-01\t模板\t100\n2026-12-01\t模板\t100\n2026-12-02\t模 板\t100';
    const undo = await importMoney(paste(text).drafts);
    expect(products()).toHaveLength(1);
    expect(money()).toHaveLength(3);
    expect(paste(text)).toMatchObject({ drafts: [], duplicates: 3 });
    expect(paste(`${text}\n2026-12-01\t模板\t100`)).toMatchObject({ drafts: [{ amount: 100 }], duplicates: 3 });
    await undo();
    expect([products().length, money().length]).toEqual([0, 0]);
  });

  it('沒有欄位名稱、沒有產品欄時，可以指定產品', async () => {
    const p = await addProduct('模板');
    open('/products?view=money&period=2026-12');
    fireEvent.click(screen.getByRole('button', { name: '從平台報表貼上' }));
    const drawer = within(screen.getByRole('dialog', { name: '從平台報表貼上' }));
    fireEvent.change(drawer.getByLabelText(/貼上內容/), { target: { value: '2026-12-01\t300\n2026-12-02\t450' } });
    fireEvent.change(drawer.getByLabelText('全部記在哪個產品'), { target: { value: p.id } });
    expect(drawer.getByText('NT$750')).toBeTruthy();
    fireEvent.click(drawer.getByRole('button', { name: '加入 2 筆' }));
    expect(await screen.findByText('已加入 2 筆紀錄')).toBeTruthy();
    expect(money().map((m) => m.productId)).toEqual([p.id, p.id]);
  });
});

it('備份包含產品與收支；專案與最近刪除都看得到', async () => {
  const p = await addProduct('模板');
  const project = await createProjectFor(p.id);
  const m = await useMoney.getState().add({ kind: 'income', amount: 100, date: '2026-12-01', productId: p.id });
  const backup = await createBackup();
  expect(backup.collections.products).toHaveLength(1);
  expect(backup.collections.money).toHaveLength(1);
  await useMoney.getState().remove(m.id);
  open(`/projects?open=${project.id}`);
  expect(screen.getByRole('link', { name: '模板' }).getAttribute('href')).toContain(`/products?open=${p.id}`);
  cleanup();
  open('/trash');
  expect(await screen.findByText('2026/12/01 收入 NT$100')).toBeTruthy();
  expect(useProjects.getState().items).toHaveLength(1);
});
