import { format, getDate, getDaysInMonth, parseISO } from 'date-fns';
import { useReviews } from '@/core/store';
import type { Book, Course, Goal, Project, ReviewNote, Task } from '@/core/types';
import { describeWeek, isoWeekday, shiftWeek, toDateKey, weekOf } from '@/core/utils/date';
import { describePeriod, shiftPeriod } from './review';

export type ReviewPeriod = ReviewNote['period'];
type Answers = Pick<ReviewNote, 'good' | 'learned' | 'next'>;

export const QUESTIONS: { field: keyof Answers; label: string }[] = [
  { field: 'good', label: '做得好的事' },
  { field: 'learned', label: '學到什麼' },
  { field: 'next', label: '接下來要調整什麼' },
];

export const findReview = (reviews: ReviewNote[], period: ReviewPeriod, key: string) =>
  reviews.find((r) => r.period === period && r.periodKey === key);

export const isWritten = (review: ReviewNote | undefined) => !!review && QUESTIONS.some((q) => review[q.field].trim());

/** 同一段期間固定用同一個 ID，兩台裝置各自開始寫也不會變成兩篇 */
export async function saveReview(period: ReviewPeriod, periodKey: string, patch: Partial<Answers>): Promise<void> {
  const { items, add, update } = useReviews.getState();
  const existing = findReview(items, period, periodKey);
  if (existing) await update(existing.id, patch);
  else await add({ period, periodKey, ...patch }, `review_${periodKey}`);
}

export const previousKey = (period: ReviewPeriod, key: string) => (period === 'week' ? shiftWeek(key, -1) : shiftPeriod(key, -1));

export const describeReview = ({ period, periodKey }: { period: ReviewPeriod; periodKey: string }) =>
  period === 'week' ? `${periodKey.slice(0, 4)} 年第 ${Number(periodKey.slice(6))} 週` : describePeriod(periodKey);

export const reviewPath = ({ period, periodKey }: { period: ReviewPeriod; periodKey: string }) =>
  `/plan?${period}=${periodKey}&review=1`;

/** 期末前後幾天提醒寫回顧，一次只提醒一件，期間長的優先 */
export function reviewToWrite(reviews: ReviewNote[], today: string): { period: ReviewPeriod; periodKey: string; label: string } | null {
  const date = parseISO(today);
  const month = today.slice(0, 7);
  const monthDay = today.slice(5);
  const options: { period: ReviewPeriod; periodKey: string }[] = [];
  if (monthDay >= '12-26') options.push({ period: 'year', periodKey: today.slice(0, 4) });
  if (monthDay <= '01-10') options.push({ period: 'year', periodKey: shiftPeriod(today.slice(0, 4), -1) });
  if (getDate(date) >= getDaysInMonth(date) - 1) options.push({ period: 'month', periodKey: month });
  if (getDate(date) <= 3) options.push({ period: 'month', periodKey: shiftPeriod(month, -1) });
  if (isoWeekday(today) === 7) options.push({ period: 'week', periodKey: weekOf(today) });
  if (isoWeekday(today) === 1) options.push({ period: 'week', periodKey: shiftWeek(weekOf(today), -1) });

  const next = options.find((o) => !isWritten(findReview(reviews, o.period, o.periodKey)));
  if (!next) return null;
  return { ...next, label: next.period === 'week' ? describeWeek(next.periodKey, date) : describePeriod(next.periodKey) };
}

export interface DoneItem {
  id: string;
  date: string;
  kind: string;
  title: string;
  to: string;
}

interface Sources {
  tasks: Task[];
  projects: Project[];
  goals: Goal[];
  books: Book[];
  courses: Course[];
}

/** 這段期間完成的事，由早到晚。目標沒有記完成日期，依所屬期間列在最前面 */
export function doneIn({ tasks, projects, goals, books, courses }: Sources, period: ReviewPeriod, key: string): DoneItem[] {
  const inside = (date: string | null): date is string =>
    date !== null && (period === 'week' ? weekOf(date) === key : date.startsWith(key));
  const dated: DoneItem[] = [
    ...tasks.flatMap((t) => {
      const date = t.status === 'done' && t.completedAt ? toDateKey(new Date(t.completedAt)) : null;
      return inside(date) ? [{ id: t.id, date, kind: '待辦', title: t.title, to: `/tasks?open=${t.id}` }] : [];
    }),
    ...projects.flatMap((p) =>
      p.milestones.flatMap((m) =>
        m.done && inside(m.doneOn) ? [{ id: m.id, date: m.doneOn, kind: '里程碑', title: `${p.title}：${m.title}`, to: `/projects?open=${p.id}` }] : [],
      ),
    ),
    ...books.flatMap((b) =>
      b.status === 'done' && inside(b.finishedOn) ? [{ id: b.id, date: b.finishedOn, kind: '閱讀', title: b.title, to: `/books?open=${b.id}` }] : [],
    ),
    ...courses.flatMap((c) =>
      c.status === 'done' && inside(c.finishedOn) ? [{ id: c.id, date: c.finishedOn, kind: '課程', title: c.title, to: `/courses?open=${c.id}` }] : [],
    ),
  ];
  return [
    ...goals
      .filter((g) => g.period === period && g.periodKey === key && g.status === 'done')
      .map((g) => ({ id: g.id, date: '', kind: '目標', title: g.title, to: `/plan?${g.period}=${g.periodKey}&open=${g.id}` })),
    ...dated.sort((a, b) => a.date.localeCompare(b.date)),
  ];
}

export const shortDate = (date: string) => (date ? format(parseISO(date), 'M/d') : '');
