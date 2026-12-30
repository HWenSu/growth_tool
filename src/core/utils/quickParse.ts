import { addMonths, isValid, parseISO } from 'date-fns';
import { monthDay, type Repeat } from '@/core/services/repeat';
import { isoWeekday, shiftDay, toDateKey, weekDates, weekOf, shiftWeek } from './date';

export interface QuickInput {
  /** 去掉日期與標籤後的內容 */
  text: string;
  dueDate: string | null;
  repeat: Repeat | null;
  tags: string[];
}

const DAYS = '一二三四五六日';
const weekday = (char: string) => (char === '天' ? 7 : DAYS.indexOf(char) + 1);
const WEEK = '(?:(?:週|周)[一二三四五六日]|(?:星期|禮拜)[一二三四五六日天])';

/** 今天或之後最近的那一天 */
const upcoming = (today: string, day: number) => shiftDay(today, (day - isoWeekday(today) + 7) % 7);
const startOfMonth = (today: string) => parseISO(`${today.slice(0, 7)}-01`);

/** 這個月的幾號；已經過了就用下個月 */
function upcomingMonthDay(today: string, day: number): string {
  const date = monthDay(startOfMonth(today), day);
  return date >= today ? date : monthDay(addMonths(startOfMonth(today), 1), day);
}

function calendar(year: number, month: number, day: number): string | null {
  const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isValid(parseISO(key)) ? key : null;
}
/** 沒寫年份時，已經過去的日期視為明年 */
function monthAndDay(today: string, month: number, day: number): string | null {
  const year = Number(today.slice(0, 4));
  const date = calendar(year, month, day);
  return date && date < today ? calendar(year + 1, month, day) : (date ?? calendar(year + 1, month, day));
}

type Found = { dueDate: string | null; repeat?: Repeat };
interface Rule {
  pattern: string;
  /** 像 3/4 這種也可能不是日期，前後一定要有空白 */
  strict?: boolean;
  read: (match: string[], today: string) => Found;
}

const every = (repeat: Repeat['every'], day: number | null = null, interval = 1): Repeat => ({ every: repeat, interval, day });

const RULES: Rule[] = [
  { pattern: '每個?(?:工作日|平日)', read: (_, t) => ({ dueDate: isoWeekday(t) > 5 ? upcoming(t, 1) : t, repeat: every('workday') }) },
  { pattern: '每[天日]', read: (_, t) => ({ dueDate: t, repeat: every('day') }) },
  { pattern: `每個?${WEEK}`, read: ([m], t) => ({ dueDate: upcoming(t, weekday(m!.at(-1)!)), repeat: every('week') }) },
  {
    pattern: '每個?月(\\d{1,2})[號日]',
    read: ([, d], t) => (Number(d) >= 1 && Number(d) <= 31 ? { dueDate: upcomingMonthDay(t, Number(d)), repeat: every('month', Number(d)) } : { dueDate: null }),
  },
  {
    pattern: '每年(\\d{1,2})月(\\d{1,2})[號日]',
    read: ([, m, d], t) => ({ dueDate: monthAndDay(t, Number(m), Number(d)), repeat: every('month', Number(d), 12) }),
  },
  { pattern: '今[天日]', read: (_, t) => ({ dueDate: t }) },
  { pattern: '明[天日]', read: (_, t) => ({ dueDate: shiftDay(t, 1) }) },
  { pattern: '大後天', read: (_, t) => ({ dueDate: shiftDay(t, 3) }) },
  { pattern: '後天', read: (_, t) => ({ dueDate: shiftDay(t, 2) }) },
  { pattern: '(\\d{1,3}) ?天後', read: ([, n], t) => ({ dueDate: shiftDay(t, Number(n)) }) },
  { pattern: `下個?${WEEK}`, read: ([m], t) => ({ dueDate: weekDates(shiftWeek(weekOf(t), 1))[weekday(m!.at(-1)!) - 1]! }) },
  { pattern: `[這本]個?${WEEK}`, read: ([m], t) => ({ dueDate: weekDates(weekOf(t))[weekday(m!.at(-1)!) - 1]! }) },
  { pattern: WEEK, read: ([m], t) => ({ dueDate: upcoming(t, weekday(m!.at(-1)!)) }) },
  { pattern: '月底', read: (_, t) => ({ dueDate: monthDay(startOfMonth(t), 31) }) },
  { pattern: '(\\d{4})[/-](\\d{1,2})[/-](\\d{1,2})', strict: true, read: ([, y, m, d]) => ({ dueDate: calendar(Number(y), Number(m), Number(d)) }) },
  { pattern: '(\\d{1,2})/(\\d{1,2})', strict: true, read: ([, m, d], t) => ({ dueDate: monthAndDay(t, Number(m), Number(d)) }) },
  { pattern: '(\\d{1,2})月(\\d{1,2})[號日]', read: ([, m, d], t) => ({ dueDate: monthAndDay(t, Number(m), Number(d)) }) },
];

/**
 * 只認開頭、結尾或前後有空白的日期，句子中間的不處理。
 * 後面接「的」「到」等字時通常不是截止日，例如「今天的筆記」「週一到週五」。
 */
function takeDate(text: string, today: string): { text: string; found: Found } | null {
  for (const { pattern, strict, read } of RULES) {
    const places = strict
      ? [`(?<!\\S)${pattern}(?!\\S)`]
      : [`^${pattern}(?![的到至~～\\-–—])`, `(?<=\\s)${pattern}(?=\\s|$)`, `(?<![每到至~～\\-–—下這本大個\\d])${pattern}$`];
    for (const place of places) {
      const match = new RegExp(place).exec(text);
      if (!match) continue;
      const found = read(match, today);
      if (found.dueDate) return { text: `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`, found };
    }
  }
  return null;
}

/** 取出 #標籤。純數字（#1）與色碼（#FF5500）不算 */
export function takeTags(input: string): { text: string; tags: string[] } {
  const tags: string[] = [];
  const text = input.replace(/(^|\s)[#＃]([^\s#＃]+)/g, (all, before: string, name: string) => {
    if (/^\d+$/.test(name) || /^([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(name)) return all;
    if (!tags.some((t) => t.toLowerCase() === name.toLowerCase())) tags.push(name);
    return before;
  });
  return { text, tags };
}

const tidy = (text: string) => text.replace(/[ \t　]+/g, ' ').replace(/^[ ,，、:：]+|[ ,，、]+$/g, '').trim();

/** 看懂「明天交報價 #工作」。取出後沒有剩下內容時，保留原本的文字 */
export function parseQuick(input: string, now: Date = new Date()): QuickInput {
  const tagged = takeTags(input);
  const dated = takeDate(tagged.text.trim(), toDateKey(now));
  const text = tidy(dated?.text ?? tagged.text);
  if (!text) return { text: input.trim(), dueDate: null, repeat: null, tags: [] };
  return { text, tags: tagged.tags, dueDate: dated?.found.dueDate ?? null, repeat: dated?.found.repeat ?? null };
}
