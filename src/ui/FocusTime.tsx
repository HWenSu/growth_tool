import { formatDuration, totalSeconds } from '@/core/services/focus';
import { useFocusSessions } from '@/core/store';

/** 某個待辦或專案累計的專注時間；還沒有紀錄時不顯示 */
export function FocusTime({ by, id }: { by: 'taskId' | 'projectId'; id: string }) {
  const seconds = totalSeconds(useFocusSessions((s) => s.items).filter((s) => s[by] === id));
  return seconds > 0 ? <p className="text-sm text-muted">已專注 {formatDuration(seconds)}</p> : null;
}
