import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { addCard, describeReview, dueCards, nextInterval, reviewCard, ROUND_SIZE } from '@/core/services/cards';
import { loadAll, useCards } from '@/core/store';

const TODAY = '2026-12-24';
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24, 8) });
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const open = (path = '/cards') => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const cards = () => useCards.getState().items;
const word = (front: string) => addCard({ front, back: `${front} 的意思`, kind: 'word' });
const flip = () => fireEvent.click(screen.getByRole('button', { name: '翻開' }));
const rate = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));

it('間隔越拉越長，忘了從頭來，最多一年', () => {
  const run = (rating: 'ok' | 'easy') => {
    const days = [0];
    for (let i = 0; i < 4; i++) days.push(nextInterval(days.at(-1)!, rating));
    return days.slice(1);
  };
  expect(run('ok')).toEqual([1, 3, 6, 12]);
  expect(run('easy')).toEqual([4, 12, 36, 108]);
  expect(nextInterval(48, 'forgot')).toBe(0);
  expect(nextInterval(300, 'easy')).toBe(365);
});

it('複習結果決定下次日期，可以復原；到期最久的排前面', async () => {
  const a = await word('a');
  await word('b');
  expect(describeReview(a, TODAY)).toBe('新卡片');
  const undo = await reviewCard(a.id, 'easy');
  expect(cards()[0]).toMatchObject({ dueOn: '2026-12-28', intervalDays: 4, reviewCount: 1, lastReviewedOn: TODAY });
  expect(describeReview(cards()[0]!, TODAY)).toBe('4 天後複習');
  expect(dueCards(cards(), TODAY).map((c) => c.front)).toEqual(['b']);
  expect(dueCards(cards(), '2026-12-28').map((c) => c.front)).toEqual(['a', 'b']);
  await undo();
  expect(cards()[0]).toMatchObject({ dueOn: null, intervalDays: 0, reviewCount: 0, lastReviewedOn: null });
});

it('新增卡片，重複會提醒', async () => {
  open();
  fireEvent.change(screen.getByLabelText('新卡片正面'), { target: { value: 'Serendipity' } });
  fireEvent.change(screen.getByLabelText('新卡片解釋'), { target: { value: '意外的好運' } });
  fireEvent.submit(screen.getByLabelText('新卡片正面').closest('form')!);
  await screen.findByRole('button', { name: /^Serendipity/ });
  await expect(word('serendipity ')).rejects.toThrow('已經有');
});

it('完整複習一輪：翻開才看得到答案，忘了的最後再出現', async () => {
  await word('a');
  await word('b');
  open('/cards?review=1');
  expect(screen.queryByText('a 的意思')).toBeNull();
  fireEvent.keyDown(document.body, { key: '2', code: 'Digit2' }); // 還沒翻開，按數字不算
  flip();
  expect(screen.getByText('a 的意思')).toBeTruthy();
  rate(/^忘了/);
  await screen.findByText('b');
  expect(screen.queryByText('b 的意思')).toBeNull();
  flip();
  fireEvent.keyDown(document.body, { key: '3', code: 'Digit3' });
  await screen.findByText('a');
  flip();
  rate(/^普通.*1 天後/);
  await screen.findByText('這一輪完成了，共 2 張。');
  expect(cards().map((c) => [c.intervalDays, c.reviewCount])).toEqual([[1, 2], [4, 1]]);
});

it('按錯可以回到上一張重選', async () => {
  await word('a');
  open('/cards?review=1');
  flip();
  rate(/^簡單/);
  fireEvent.click(await screen.findByRole('button', { name: '回到上一張重選' }));
  expect(await screen.findByText('a 的意思')).toBeTruthy();
  rate(/^普通/);
  await screen.findByText('這一輪完成了，共 1 張。');
  expect(cards()[0]).toMatchObject({ intervalDays: 1, reviewCount: 1 });
});

it('一輪有張數上限，做完可以繼續；今日頁顯示張數', async () => {
  for (let i = 0; i <= ROUND_SIZE; i++) await word(`w${i}`);
  open('/');
  expect(screen.getByRole('link', { name: `有 ${ROUND_SIZE + 1} 張語言卡片要複習` }).getAttribute('href')).toContain('/cards?review=1');
  cleanup();
  open('/cards?review=1');
  for (let i = 0; i < ROUND_SIZE; i++) {
    await waitFor(() => flip());
    rate(/^簡單/);
  }
  fireEvent.click(await screen.findByRole('button', { name: '繼續複習，還有 1 張' }));
  expect(screen.getByText(`w${ROUND_SIZE}`)).toBeTruthy();
});

it('解釋與例句可以清空，正面不行', async () => {
  const c = await word('a');
  open(`/cards?open=${c.id}`);
  const drawer = within(screen.getByRole('dialog'));
  fireEvent.change(drawer.getByLabelText('解釋'), { target: { value: '' } });
  await waitFor(() => expect(cards()[0]!.back).toBe(''));
  fireEvent.change(drawer.getByLabelText('正面'), { target: { value: '' } });
  expect(cards()[0]!.front).toBe('a');
});
