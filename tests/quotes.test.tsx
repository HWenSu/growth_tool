import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { addBook, addExcerpt } from '@/core/services/books';
import { captureIdea } from '@/core/services/ideas';
import { addQuote, quoteOfDay, splitSource } from '@/core/services/quotes';
import { loadAll, useBooks, useIdeas, useQuotes, useTags } from '@/core/store';
import { quoteSchema } from '@/core/types';
import { shiftDay } from '@/core/utils/date';

beforeEach(async () => {
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
});
afterEach(cleanup);
const open = (path = '/quotes') => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const quotes = () => useQuotes.getState().items;

it('拆出句尾的出處，句中的破折號不動', () => {
  expect(splitSource('生活是自己的。——某作家')).toEqual({ text: '生活是自己的。', source: '某作家' });
  expect(splitSource('第一行\n第二行\n— 詩集')).toEqual({ text: '第一行\n第二行', source: '詩集' });
  expect(splitSource('Stay hungry. -- Whole Earth')).toEqual({ text: 'Stay hungry.', source: 'Whole Earth' });
  expect(splitSource('人生——就是這樣')).toEqual({ text: '人生——就是這樣', source: '' });
});

it('新增金句，標點不同也算同一句', async () => {
  open();
  const field = screen.getByLabelText('新金句');
  fireEvent.change(field, { target: { value: '慢慢來，比較快。——俗語' } });
  fireEvent.submit(field.closest('form')!);
  await screen.findByRole('button', { name: /^慢慢來/ });
  expect(quotes()[0]).toMatchObject({ text: '慢慢來，比較快。', source: '俗語' });
  await expect(addQuote({ text: '慢慢來 比較快' })).rejects.toThrow('收藏過');
});

it('今日金句同一天固定，刪掉別的不會換，而且每則都輪得到', () => {
  const list = Array.from({ length: 5 }, (_, i) =>
    quoteSchema.parse({ id: `quote_${i}`, text: `${i}`, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }));
  const day = '2026-12-24';
  const picked = quoteOfDay(list, day)!;
  expect(quoteOfDay([...list].reverse(), day)).toBe(picked);
  expect(quoteOfDay([picked, list.find((q) => q !== picked)!], day)).toBe(picked);
  const counts = new Map<string, number>();
  for (let i = 0; i < 200; i++) {
    const { id } = quoteOfDay(list, shiftDay(day, i))!;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  expect(counts.size).toBe(5);
  expect(Math.min(...counts.values())).toBeGreaterThan(15);
  expect(quoteOfDay([], day)).toBeUndefined();
});

it('從書的摘錄收進金句，帶入出處並連回書', async () => {
  const b = await addBook('原子習慣');
  await useBooks.getState().update(b.id, { author: 'James Clear' });
  await addExcerpt(b.id, '系統比目標重要。', 27);
  open(`/books?open=${b.id}`);
  fireEvent.click(screen.getByRole('button', { name: '收進金句' }));
  await screen.findByRole('link', { name: '已收進金句' });
  expect(quotes()[0]).toMatchObject({ text: '系統比目標重要。', source: 'James Clear《原子習慣》' });
  cleanup();
  open(`/quotes?open=${quotes()[0]!.id}`);
  await waitFor(() => expect(within(screen.getByRole('dialog')).getByRole('link', { name: /閱讀.*原子習慣/ })).toBeTruthy());
  cleanup();
  open('/');
  expect(screen.getByRole('link', { name: /今日金句.*系統比目標重要/ })).toBeTruthy();
});

it('修辭是共用標籤，可以加上與取消', async () => {
  const q = await addQuote({ text: '時間是河' });
  open(`/quotes?open=${q.id}`);
  const button = () => within(screen.getByRole('dialog')).getByRole('button', { name: '譬喻', pressed: undefined });
  fireEvent.click(button());
  await waitFor(() => expect(quotes()[0]!.tagIds).toEqual([useTags.getState().items[0]!.id]));
  expect(useTags.getState().items[0]!.name).toBe('譬喻');
  await waitFor(() => expect(button().getAttribute('aria-pressed')).toBe('true'));
  fireEvent.click(button());
  await waitFor(() => expect(quotes()[0]!.tagIds).toEqual([]));
});

it('金句可以啟發靈感，靈感也能收進金句', async () => {
  const q = await addQuote({ text: '時間是河' });
  open(`/quotes?open=${q.id}`);
  const field = screen.getByLabelText('這句話讓我想到');
  fireEvent.change(field, { target: { value: '做一個河流動畫' } });
  fireEvent.submit(field.closest('form')!);
  await within(screen.getByRole('dialog')).findByRole('link', { name: /靈感.*河流動畫/ });
  const idea = useIdeas.getState().items[0]!;
  expect(idea.status).toBe('inbox');
  cleanup();
  open(`/ideas?open=${idea.id}`);
  expect(within(screen.getByRole('dialog')).getByRole('link', { name: /金句.*時間是河/ })).toBeTruthy();
  cleanup();
  const other = await captureIdea('山不轉路轉。\n——俗語');
  open(`/inbox?open=${other.id}`);
  fireEvent.click(screen.getByRole('button', { name: '收進金句' }));
  await waitFor(() => expect(quotes().at(-1)).toMatchObject({ text: '山不轉路轉。', source: '俗語' }));
});
