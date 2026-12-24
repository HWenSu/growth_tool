import { addMonths, format, getDaysInMonth, parseISO } from 'date-fns';
import type { Course, FocusSession, Habit, Project, Task } from '@/core/types';
import { isoWeekday, shiftDay, toDateKey, WEEKDAY_NAMES } from '@/core/utils/date';
import { isScheduled } from './habits';
import type { ProjectMilestone } from './milestones';

/** month 的 key 是 2026-12，year 的 key 是 2026；日期開頭相同就是在這段期間內 */
export type Period = 'month' | 'year';

export const isPeriodKey = (period: Period, key: string) =>
  (period === 'year' ? /^\d{4}$/ : /^\d{4}-(0[1-9]|1[0-2])$/).test(key);

export const inPeriod = (date: string | null, key: string): date is string => date !== null && date.startsWith(key);

export function shiftPeriod(key: string, step: number): string {
  if (key.length === 4) return String(Number(key) + step).padStart(4, '0');
  return format(addMonths(parseISO(`${key}-01`), step), 'yyyy-MM');
}

export const describePeriod = (key: string) =>
  key.length === 4 ? `${key} 年` : `${key.slice(0, 4)} 年 ${Number(key.slice(5))} 月`;

export interface Slot {
  key: string;
  /** 圖表下方的短標籤 */
  label: string;
  /** 完整說法，例：12 月 24 日（週四） */
  name: string;
}

/** 月看每天、年看每月 */
export function slotsOf(key: string): Slot[] {
  if (key.length === 4) {
    return Array.from({ length: 12 }, (_, i) => ({
      key: `${key}-${String(i + 1).padStart(2, '0')}`, label: String(i + 1), name: `${i + 1} 月`,
    }));
  }
  const month = Number(key.slice(5));
  return Array.from({ length: getDaysInMonth(parseISO(`${key}-01`)) }, (_, i) => {
    const date = `${key}-${String(i + 1).padStart(2, '0')}`;
    return { key: date, label: String(i + 1), name: `${month} 月 ${i + 1} 日（週${WEEKDAY_NAMES[isoWeekday(date) - 1]}）` };
  });
}

/** 把每筆紀錄的數值加到所屬的那一格 */
export function sumBySlot(slots: Slot[], records: { date: string; value: number }[]): number[] {
  const totals = new Map<string, number>();
  const length = slots[0]!.key.length;
  for (const { date, value } of records) {
    const slot = date.slice(0, length);
    totals.set(slot, (totals.get(slot) ?? 0) + value);
  }
  return slots.map((s) => totals.get(s.key) ?? 0);
}

const localDay = (iso: string) => toDateKey(new Date(iso));

export const completedTasks = (tasks: Task[]) =>
  tasks.flatMap((t) => (t.status === 'done' && t.completedAt ? [{ date: localDay(t.completedAt), value: 1 }] : []));

export const focusRecords = (sessions: FocusSession[]) =>
  sessions.map((s) => ({ date: localDay(s.startedAt), value: s.focusedSeconds }));

export const sumIn = (records: { date: string; value: number }[], key: string) =>
  records.reduce((sum, r) => (inPeriod(r.date, key) ? sum + r.value : sum), 0);

/** 完成日期在這段期間的里程碑，由早到晚 */
export const milestonesDoneIn = (projects: Project[], key: string): ProjectMilestone[] =>
  projects
    .flatMap((project) => project.milestones.map((m) => ({ ...m, project })))
    .filter((m) => m.done && inPeriod(m.doneOn, key))
    .sort((a, b) => a.doneOn!.localeCompare(b.doneOn!));

export const coursesDoneIn = (courses: Course[], key: string) =>
  courses
    .filter((c) => c.status === 'done' && inPeriod(c.finishedOn, key))
    .sort((a, b) => a.finishedOn!.localeCompare(b.finishedOn!));

/**
 * 習慣在這段期間的完成次數與應做次數。
 * 從建立日（或更早的第一次打卡）算到今天；今天還沒打卡時先不算，因為還來得及。
 * 已封存的習慣不知道何時停止，所以沒有應做次數。
 */
export function habitResult(habit: Habit, dates: ReadonlySet<string>, key: string, today: string) {
  const done = [...dates].filter((d) => inPeriod(d, key)).length;
  if (habit.archived) return { done, total: null };

  const first = [...dates, localDay(habit.createdAt)].sort()[0]!;
  const last = dates.has(today) ? today : shiftDay(today, -1);
  const days = (key.length === 4 ? slotsOf(key).flatMap((m) => slotsOf(m.key)) : slotsOf(key))
    .map((s) => s.key)
    .filter((d) => d >= first && d <= last);
  const { frequency } = habit;
  const total =
    frequency.type === 'timesPerWeek'
      ? Math.round((days.length * frequency.times) / 7)
      : days.filter((d) => isScheduled(frequency, d)).length;
  return { done, total };
}
