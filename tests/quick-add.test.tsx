import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { QuickAddForm } from '@/ui/QuickAddForm';

afterEach(cleanup);
const input = () => screen.getByLabelText<HTMLInputElement>('新待辦');
const type = (value: string) => fireEvent.change(input(), { target: { value } });
const submit = () => fireEvent.submit(input().closest('form')!);

it('存檔期間可以接著打下一筆，連按兩次也只新增一筆', async () => {
  let finish = () => {};
  const onAdd = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
  render(<QuickAddForm label="新待辦" onAdd={onAdd} />);
  type('第一筆');
  submit();
  submit();
  expect(onAdd).toHaveBeenCalledTimes(1);
  type('第二筆');
  finish();
  await new Promise((resolve) => setTimeout(resolve));
  expect(input().value).toBe('第二筆');
});

it('存不進去時把文字放回來；已經在打別的就不蓋掉', async () => {
  const onAdd = vi.fn(async () => {
    await Promise.resolve();
    throw new Error('空間已滿');
  });
  render(<QuickAddForm label="新待辦" onAdd={onAdd} />);
  type('第一筆');
  submit();
  expect((await screen.findByRole('alert')).textContent).toBe('空間已滿');
  await waitFor(() => expect(input().value).toBe('第一筆'));
  submit();
  type('別的');
  await screen.findByRole('alert');
  expect(input().value).toBe('別的');
});
