import { format } from 'date-fns';

/** 當地日期，例：2026-12-23。不可用 toISOString()，台灣早上 8 點前會變成前一天 */
export const toDateKey = (date: Date = new Date()) => format(date, 'yyyy-MM-dd');

/** 週一起始的週次，例：2026-W52。跨年時以週四所在的年份為準（ISO 8601） */
export const toWeekKey = (date: Date = new Date()) => format(date, "RRRR-'W'II");
