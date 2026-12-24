import { useMemo } from 'react';
import { useHabitLogs, useHabits } from '@/core/store';
import type { Habit } from '@/core/types';
import { isoWeekday, shiftDay, shiftWeek, WEEKDAY_NAMES, weekDates, weekOf } from '@/core/utils/date';
import { nextSortOrder } from '@/core/utils/order';

type Frequency = Habit['frequency'];

export const addHabit = (title: string) =>
  useHabits.getState().add({ title, sortOrder: nextSortOrder(useHabits.getState().items) });

/**
 * 打卡或取消打卡。ID 由習慣與日期組成，
 * 所以同一天不論點幾次、從幾個分頁點，都只會有一筆。
 */
export const setHabitDone = async (habitId: string, date: string, done: boolean): Promise<void> => {
  const id = `hlog_${habitId}_${date}`;
  if (done) await useHabitLogs.getState().add({ habitId, date }, id);
  else await useHabitLogs.getState().remove(id);
};

const EMPTY: ReadonlySet<string> = new Set();

/** 取得每個習慣的打卡日期 */
export function useHabitDates(): (habitId: string) => ReadonlySet<string> {
  const logs = useHabitLogs((s) => s.items);
  return useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const { habitId, date } of logs) {
      if (!map.has(habitId)) map.set(habitId, new Set());
      map.get(habitId)!.add(date);
    }
    return (habitId) => map.get(habitId) ?? EMPTY;
  }, [logs]);
}

export function describeFrequency(frequency: Frequency): string {
  if (frequency.type === 'daily') return '每天';
  if (frequency.type === 'timesPerWeek') return `每週 ${frequency.times} 次`;
  return `每週${[...frequency.days].sort().map((d) => WEEKDAY_NAMES[d - 1]).join('、')}`;
}

/** 這一天是否排定要做。「每週幾次」沒有固定日子，每天都可以做 */
export const isScheduled = (frequency: Frequency, date: string) =>
  frequency.type !== 'weekdays' || frequency.days.includes(isoWeekday(date));

export const countInWeek = (dates: ReadonlySet<string>, week: string) =>
  weekDates(week).filter((d) => dates.has(d)).length;

export interface Streak {
  current: number;
  longest: number;
  unit: '天' | '次' | '週';
}

/**
 * 連續紀錄。
 * - 每天：連續幾天
 * - 固定星期：只看排定的日子，中間的休息日不會中斷
 * - 每週幾次：連續幾週達標
 * 今天（或本週）還沒完成時先不算中斷，因為還來得及。
 */
export function getStreak(frequency: Frequency, dates: ReadonlySet<string>, today: string): Streak {
  const first = [...dates].sort()[0];
  const weekly = frequency.type === 'timesPerWeek';
  const unit = weekly ? '週' : frequency.type === 'daily' ? '天' : '次';
  if (!first || first > today) return { current: 0, longest: 0, unit };

  let run = 0;
  let longest = 0;
  const step = (met: boolean, pending: boolean) => {
    if (met) longest = Math.max(longest, ++run);
    else if (!pending) run = 0;
  };

  if (weekly) {
    const thisWeek = weekOf(today);
    for (let week = weekOf(first); week <= thisWeek; week = shiftWeek(week, 1)) {
      step(countInWeek(dates, week) >= frequency.times, week === thisWeek);
    }
  } else {
    for (let date = first; date <= today; date = shiftDay(date, 1)) {
      if (isScheduled(frequency, date)) step(dates.has(date), date === today);
    }
  }
  return { current: run, longest, unit };
}
