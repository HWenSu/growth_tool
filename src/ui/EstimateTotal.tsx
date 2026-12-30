import { remainingTime, spentByTask } from '@/core/services/estimates';
import { formatDuration } from '@/core/services/focus';
import { useFocusSessions } from '@/core/store';
import type { Task } from '@/core/types';

/** 一組待辦還需要多少時間；都沒有預估時不顯示 */
export function EstimateTotal({ tasks }: { tasks: Task[] }) {
  const { seconds, missing, estimated } = remainingTime(tasks, spentByTask(useFocusSessions((s) => s.items)));
  if (estimated === 0) return null;
  return (
    <p className="mt-1 text-sm text-muted">
      依預估還需要 {formatDuration(seconds)}
      {missing > 0 && `，另有 ${missing} 件還沒預估`}
    </p>
  );
}
