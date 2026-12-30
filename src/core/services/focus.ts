import { addDays } from 'date-fns';
import type { FocusSession } from '@/core/types';
import { toDateKey, weekStart } from '@/core/utils/date';

/** 專注時間以「開始的那一天」計算，跨午夜不拆開 */
const dayOf = (s: FocusSession) => toDateKey(new Date(s.startedAt));

export const totalSeconds = (sessions: FocusSession[]) => sessions.reduce((sum, s) => sum + s.focusedSeconds, 0);

export const sessionsOn = (sessions: FocusSession[], dateKey: string) => sessions.filter((s) => dayOf(s) === dateKey);

export const sessionsIn = (sessions: FocusSession[], dateKeys: string[]) => sessions.filter((s) => dateKeys.includes(dayOf(s)));

/** 一週七天，每天的專注秒數（週一到週日） */
export function weekByDay(sessions: FocusSession[], weekKey: string): { date: string; seconds: number }[] {
  const start = weekStart(weekKey);
  const totals = new Map<string, number>();
  for (const s of sessions) totals.set(dayOf(s), (totals.get(dayOf(s)) ?? 0) + s.focusedSeconds);
  return Array.from({ length: 7 }, (_, i) => {
    const date = toDateKey(addDays(start, i));
    return { date, seconds: totals.get(date) ?? 0 };
  });
}

/** 依專案加總，由多到少；沒有專案的 projectId 為 null */
export function byProject(sessions: FocusSession[]): { projectId: string | null; seconds: number }[] {
  const totals = new Map<string | null, number>();
  for (const s of sessions) totals.set(s.projectId, (totals.get(s.projectId) ?? 0) + s.focusedSeconds);
  return [...totals].map(([projectId, seconds]) => ({ projectId, seconds })).sort((a, b) => b.seconds - a.seconds);
}

/** 例：45 分鐘、1 小時 20 分鐘 */
export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} 分鐘`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} 小時${rest ? ` ${rest} 分鐘` : ''}`;
}
