import { useDailyNotes } from '@/core/store';
import type { DailyNote } from '@/core/types';
import { weekOf } from '@/core/utils/date';

export const noteOn = (notes: DailyNote[], date: string) => notes.find((n) => n.date === date);

/** 每天固定用同一個 ID，兩台裝置同一天各自寫也不會變成兩則 */
export async function saveDailyNote(date: string, text: string): Promise<void> {
  const { items, add, update } = useDailyNotes.getState();
  const existing = noteOn(items, date);
  if (existing) await update(existing.id, { text });
  else if (text) await add({ date, text }, `day_${date}`);
}

/** 一段期間寫過的內容，由早到晚。key 是週（2026-W53）、月（2026-12）或年（2026） */
export const notesIn = (notes: DailyNote[], period: 'week' | 'month' | 'year', key: string) =>
  notes
    .filter((n) => n.text.trim() && (period === 'week' ? weekOf(n.date) === key : n.date.startsWith(key)))
    .sort((a, b) => a.date.localeCompare(b.date));

export const dayPath = (date: string) => `/calendar?day=${date}`;
