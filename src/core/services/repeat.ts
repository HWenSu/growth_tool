import { addMonths, addWeeks, getDate, getDaysInMonth, parseISO, setDate } from 'date-fns';
import type { Task } from '@/core/types';
import { isoWeekday, shiftDay, toDateKey } from '@/core/utils/date';

export type Repeat = NonNullable<Task['repeat']>;

/** 選單只列常用的；interval 是每隔幾週或幾個月 */
export const REPEATS: { value: string; label: string; repeat: Repeat }[] = [
  { value: 'day', label: '每天', repeat: { every: 'day', interval: 1, day: null } },
  { value: 'workday', label: '每個工作日', repeat: { every: 'workday', interval: 1, day: null } },
  { value: 'week', label: '每週', repeat: { every: 'week', interval: 1, day: null } },
  { value: 'week2', label: '每兩週', repeat: { every: 'week', interval: 2, day: null } },
  { value: 'month', label: '每月', repeat: { every: 'month', interval: 1, day: null } },
  { value: 'month3', label: '每三個月', repeat: { every: 'month', interval: 3, day: null } },
  { value: 'year', label: '每年', repeat: { every: 'month', interval: 12, day: null } },
];

export const findRepeat = (repeat: Repeat | null) =>
  REPEATS.find((r) => r.repeat.every === repeat?.every && r.repeat.interval === repeat.interval);

/** 某個月的第幾天；那個月沒有這一天時用最後一天 */
export function monthDay(date: Date, day: number): string {
  return toDateKey(setDate(date, Math.min(day, getDaysInMonth(date))));
}

/** 每月重複要記住原本是幾號，否則 1/31 之後會變成 2/28、3/28 */
export const repeatDay = (repeat: Repeat, dueDate: string) => repeat.day ?? getDate(parseISO(dueDate));

/** 下一次的日期：依原本的節奏推算，並且一定在 today 之後，拖了很久才完成也不會補一堆 */
export function nextDue(repeat: Repeat, dueDate: string, today: string): string {
  const start = parseISO(dueDate);
  const after = today > dueDate ? today : dueDate;
  if (repeat.every === 'day' || repeat.every === 'workday') {
    let next = shiftDay(after, 1);
    while (repeat.every === 'workday' && isoWeekday(next) > 5) next = shiftDay(next, 1);
    return next;
  }
  for (let step = 1; ; step++) {
    const next =
      repeat.every === 'week'
        ? toDateKey(addWeeks(start, step * repeat.interval))
        : monthDay(addMonths(setDate(start, 1), step * repeat.interval), repeatDay(repeat, dueDate));
    if (next > after) return next;
  }
}
