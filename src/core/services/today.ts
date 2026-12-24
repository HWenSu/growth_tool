import type { Habit, Task } from '@/core/types';
import { toDateKey, weekOf } from '@/core/utils/date';
import { countInWeek, isScheduled } from './habits';
import { sortTasks } from './tasks';

/**
 * 今天要看的待辦。
 * focus：逾期、今天到期，或已經開始做的
 * week：排在本週、還沒開始的
 * done：今天完成的
 */
export function todayTasks(tasks: Task[], today: string): { focus: Task[]; week: Task[]; done: Task[] } {
  const open = tasks.filter((t) => t.status !== 'done');
  const urgent = (t: Task) => (t.dueDate !== null && t.dueDate <= today) || t.status === 'doing';
  return {
    focus: sortTasks(open.filter(urgent), 'due'),
    week: sortTasks(open.filter((t) => !urgent(t) && t.plannedWeek === weekOf(today)), 'manual'),
    done: tasks
      .filter((t) => t.status === 'done' && t.completedAt && toDateKey(new Date(t.completedAt)) === today)
      .sort((a, b) => b.completedAt!.localeCompare(a.completedAt!)),
  };
}

/** 今天可以打卡的習慣。「每週幾次」已達標就不再出現，除非正是今天打的卡 */
export const todayHabits = (habits: Habit[], datesOf: (id: string) => ReadonlySet<string>, today: string) =>
  habits
    .filter(({ id, archived, frequency }) => {
      if (archived || !isScheduled(frequency, today)) return false;
      const dates = datesOf(id);
      return frequency.type !== 'timesPerWeek' || dates.has(today) || countInWeek(dates, weekOf(today)) < frequency.times;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
