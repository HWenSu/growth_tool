import { goalPercent } from '@/core/services/plan';
import { useGoals } from '@/core/store';
import type { Goal, Task } from '@/core/types';
import { TagLabels } from '@/ui/TagLabels';
import { showToast } from '@/ui/toast';

export function GoalRow({ goal, goals, tasks, onOpen }: { goal: Goal; goals: Goal[]; tasks: Task[]; onOpen: () => void }) {
  const percent = goalPercent(goal, tasks, goals);
  const closed = goal.status !== 'active';
  const toggle = (done: boolean) =>
    useGoals
      .getState()
      .update(goal.id, { status: done ? 'done' : 'active' })
      .catch((e: Error) => showToast(e.message));

  return (
    <li className="flex items-start">
      <label className="ml-2 flex h-12 w-10 shrink-0 cursor-pointer items-center justify-center">
        <input
          type="checkbox"
          checked={goal.status === 'done'}
          onChange={(e) => toggle(e.target.checked)}
          aria-label={`達成「${goal.title}」`}
          className="size-5 accent-accent"
        />
      </label>
      <button type="button" onClick={onOpen} className="min-h-12 min-w-0 flex-1 py-3 pr-4 pl-1 text-left">
        <span className="flex items-start justify-between gap-3">
          <span className={`min-w-0 break-words ${closed ? 'text-muted line-through' : ''}`}>{goal.title}</span>
          {percent !== null && <span className="shrink-0 text-sm text-muted tabular-nums">{percent}%</span>}
        </span>
        <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted empty:hidden">
          {goal.status === 'dropped' && <span>不做了</span>}
          {goal.keyResults.map((kr) => (
            <span key={kr.id}>
              {kr.title} {kr.current}/{kr.target} {kr.unit}
            </span>
          ))}
          <TagLabels tagIds={goal.tagIds} />
        </span>
      </button>
    </li>
  );
}
