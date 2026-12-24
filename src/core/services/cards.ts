import { differenceInCalendarDays, parseISO } from 'date-fns';
import { useCards } from '@/core/store';
import type { Card } from '@/core/types';
import { shiftDay, toDateKey } from '@/core/utils/date';

export type Rating = 'forgot' | 'ok' | 'easy';

export const CARD_KINDS: { value: Card['kind']; label: string }[] = [
  { value: 'word', label: '單字' },
  { value: 'pattern', label: '句型' },
];

export const cardKindLabel = (kind: Card['kind']) => CARD_KINDS.find((k) => k.value === kind)!.label;

/** 一輪最多幾張，避免一次加很多張時看不到盡頭 */
export const ROUND_SIZE = 20;
const MAX_INTERVAL = 365;

/**
 * 簡易間隔重複：記得的間隔越拉越長，忘了就從頭來。
 * 普通：1、3、6、12、24 天…；簡單：4、12、36 天…；忘了：0（當天再出現）。
 */
export function nextInterval(current: number, rating: Rating): number {
  if (rating === 'forgot') return 0;
  if (rating === 'easy') return Math.min(current === 0 ? 4 : current * 3, MAX_INTERVAL);
  return Math.min(current === 0 ? 1 : current === 1 ? 3 : current * 2, MAX_INTERVAL);
}

/** 沒有日期的是新卡片，馬上就能複習 */
export const isDue = (card: Card, today: string) => card.dueOn === null || card.dueOn <= today;

/** 到期最久的先複習，新卡片排在後面，依加入順序 */
export const dueCards = (cards: Card[], today: string): Card[] =>
  cards
    .filter((c) => isDue(c, today))
    .sort((a, b) => (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999') || a.createdAt.localeCompare(b.createdAt));

export function describeReview(card: Card, today: string): string {
  if (card.dueOn === null) return '新卡片';
  if (isDue(card, today)) return '該複習了';
  return `${differenceInCalendarDays(parseISO(card.dueOn), parseISO(today))} 天後複習`;
}

const compareKey = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

export async function addCard(input: Pick<Card, 'front' | 'back' | 'kind'>): Promise<Card> {
  const { items, add } = useCards.getState();
  const same = items.find((c) => compareKey(c.front) === compareKey(input.front));
  if (same) throw new Error(`已經有「${same.front}」這張卡片了。`);
  return add({ ...input, front: input.front.trim(), back: input.back.trim() });
}

/** 記下複習結果，回傳復原用的函式 */
export async function reviewCard(id: string, rating: Rating): Promise<() => Promise<void>> {
  const { items, update } = useCards.getState();
  const card = items.find((c) => c.id === id);
  if (!card) throw new Error('找不到這張卡片。');
  const today = toDateKey();
  const intervalDays = nextInterval(card.intervalDays, rating);
  await update(id, {
    intervalDays,
    dueOn: shiftDay(today, intervalDays),
    lastReviewedOn: today,
    reviewCount: card.reviewCount + 1,
  });
  const { intervalDays: before, dueOn, lastReviewedOn, reviewCount } = card;
  return () => useCards.getState().update(id, { intervalDays: before, dueOn, lastReviewedOn, reviewCount });
}
