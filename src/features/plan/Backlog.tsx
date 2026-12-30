import { useState } from 'react';
import { planTasks } from '@/core/services/plan';
import { sortTasks } from '@/core/services/tasks';
import { useTags } from '@/core/store';
import type { Task } from '@/core/types';
import { describeWeek } from '@/core/utils/date';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { TaskMeta } from '@/ui/task/TaskMeta';
import { showToast } from '@/ui/toast';

/** 移動待辦並提供復原 */
export async function move(tasks: Task[], week: string | null, message: string) {
  try {
    showToast(message, { label: '復原', run: await planTasks(tasks, week) });
  } catch (e) {
    showToast((e as Error).message);
  }
}

const BACKLOG_COUNT = 8;

/** 還沒排進任何一週的待辦，可以直接挑進來 */
export function Backlog({ week, tasks, onOpen }: { week: string; tasks: Task[]; onOpen: (id: string) => void }) {
  const tags = useTags((s) => s.items);
  const [showAll, setShowAll] = useState(false);
  const unplanned = tasks.filter((t) => t.plannedWeek === null && t.status !== 'done');
  const { filtered, bar } = useListFilter(unplanned, tags, (t) => t.title);
  if (unplanned.length === 0) return null;

  const sorted = sortTasks(filtered, 'due');
  const shown = showAll ? sorted : sorted.slice(0, BACKLOG_COUNT);
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold">尚未安排</h2>
      <p className="mt-1 text-sm text-muted">快到期的排在前面</p>
      <div className="mt-3">
        <FilterBar label="搜尋尚未安排的待辦" {...bar} />
      </div>
      {shown.length === 0 ? (
        <p className="mt-4 text-muted">沒有符合的待辦。</p>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
          {shown.map((task) => (
            <li key={task.id} className="flex items-center">
              <button type="button" onClick={() => onOpen(task.id)} className="min-h-12 min-w-0 flex-1 py-3 pl-4 text-left">
                <span className="block break-words">{task.title}</span>
                <TaskMeta task={task} />
              </button>
              <button
                type="button"
                onClick={() => move([task], week, `已排入${describeWeek(week)}`)}
                aria-label={`把「${task.title}」排入${describeWeek(week)}`}
                className="min-h-12 shrink-0 px-4 text-sm text-accent"
              >
                排入
              </button>
            </li>
          ))}
        </ul>
      )}
      {sorted.length > BACKLOG_COUNT && (
        <button type="button" onClick={() => setShowAll(!showAll)} className="mt-2 min-h-11 text-sm text-accent">
          {showAll ? '收合' : `顯示全部 ${sorted.length} 件`}
        </button>
      )}
    </section>
  );
}
