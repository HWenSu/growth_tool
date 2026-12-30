import { addDays, addWeeks, differenceInCalendarDays, format, getISODay, parse, parseISO } from 'date-fns';

/** 當地日期，例：2026-12-23。不可用 toISOString()，台灣早上 8 點前會變成前一天 */
export function toDateKey(date: Date = new Date()): string {
  // 統計時會對上千筆紀錄呼叫，直接組字串比 format 快很多
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** 週一起始的週次，例：2026-W52。跨年時以週四所在的年份為準（ISO 8601） */
export const toWeekKey = (date: Date = new Date()) => format(date, "RRRR-'W'II");

/** 今天只顯示時間，今年省略年份 */
export function formatWhen(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (toDateKey(date) === toDateKey(now)) return `今天 ${format(date, 'HH:mm')}`;
  return format(date, date.getFullYear() === now.getFullYear() ? 'M/d HH:mm' : 'yyyy/M/d');
}

export interface DueInfo {
  label: string;
  state: 'overdue' | 'today' | 'later';
}

/** 截止日的顯示文字，例：逾期 2 天、今天、明天、12/31 */
export function describeDue(dueDate: string, now: Date = new Date()): DueInfo {
  const date = parseISO(dueDate); // 只有日期時會以當地時間解讀
  const days = differenceInCalendarDays(date, now);
  if (days < 0) return { label: `逾期 ${-days} 天`, state: 'overdue' };
  if (days === 0) return { label: '今天', state: 'today' };
  if (days === 1) return { label: '明天', state: 'later' };
  return { label: format(date, date.getFullYear() === now.getFullYear() ? 'M/d' : 'yyyy/M/d'), state: 'later' };
}

/** 該週的星期一 */
export const weekStart = (weekKey: string) => parse(`${weekKey}-1`, "RRRR-'W'II-i", new Date());

export const shiftWeek = (weekKey: string, weeks: number) => toWeekKey(addWeeks(weekStart(weekKey), weeks));

/** 例：12/21 – 12/27 */
export function formatWeekRange(weekKey: string): string {
  const start = weekStart(weekKey);
  return `${format(start, 'M/d')} – ${format(addDays(start, 6), 'M/d')}`;
}

/** 相對於現在的說法，例：本週、下週；較遠的週次回傳年份與週數 */
export function describeWeek(weekKey: string, now: Date = new Date()): string {
  const current = toWeekKey(now);
  if (weekKey === current) return '本週';
  if (weekKey === shiftWeek(current, 1)) return '下週';
  if (weekKey === shiftWeek(current, -1)) return '上週';
  return `${weekKey.slice(0, 4)} 年第 ${Number(weekKey.slice(6))} 週`;
}

/** 1 = 週一 … 7 = 週日 */
export const isoWeekday = (dateKey: string) => getISODay(parseISO(dateKey));

export const shiftDay = (dateKey: string, days: number) => toDateKey(addDays(parseISO(dateKey), days));

export const weekOf = (dateKey: string) => toWeekKey(parseISO(dateKey));

/** 一週七天的日期，從週一開始 */
export const weekDates = (weekKey: string) =>
  Array.from({ length: 7 }, (_, i) => toDateKey(addDays(weekStart(weekKey), i)));

export const WEEKDAY_NAMES = ['一', '二', '三', '四', '五', '六', '日'];
