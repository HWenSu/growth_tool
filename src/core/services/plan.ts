import { useGoals, useTasks } from '@/core/store';
import type { Goal, Task } from '@/core/types';
import { shiftWeek } from '@/core/utils/date';
import { nextSortOrder } from '@/core/utils/order';

export const GOAL_STATUSES: { value: Goal['status']; label: string }[] = [
  { value: 'active', label: '進行中' },
  { value: 'done', label: '已達成' },
  { value: 'dropped', label: '不做了' },
];

export const addWeekGoal = (title: string, week: string) =>
  useGoals.getState().add({
    title, period: 'week', periodKey: week, sortOrder: nextSortOrder(useGoals.getState().items),
  });

/**
 * 目標進度（0 到 100）。有設定關鍵成果就取平均，否則看底下待辦的完成率。
 * 兩者都沒有時回傳 null。
 */
export function goalPercent(goal: Goal, tasks: Task[]): number | null {
  if (goal.keyResults.length > 0) {
    const ratios = goal.keyResults.map((kr) => (kr.target > 0 ? Math.min(kr.current / kr.target, 1) : 0));
    return Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 100);
  }
  const linked = tasks.filter((t) => t.goalId === goal.id);
  if (linked.length === 0) return null;
  return Math.round((linked.filter((t) => t.status === 'done').length / linked.length) * 100);
}

/** 這一週沒做完的待辦 */
export const unfinishedIn = (tasks: Task[], week: string) =>
  tasks.filter((t) => t.plannedWeek === week && t.status !== 'done');

/** 更早的週次遺留下來、還沒做完的待辦 */
export const leftoverBefore = (tasks: Task[], week: string) =>
  tasks.filter((t) => t.plannedWeek !== null && t.plannedWeek < week && t.status !== 'done');

/** 把待辦排進某一週（null 代表取消安排），回傳復原用的函式 */
export async function planTasks(tasks: Task[], week: string | null): Promise<() => Promise<void>> {
  const { updateMany } = useTasks.getState();
  await updateMany(tasks.map((t) => ({ id: t.id, patch: { plannedWeek: week } })));
  return () => updateMany(tasks.map((t) => ({ id: t.id, patch: { plannedWeek: t.plannedWeek } })));
}

/** 目標延到下一週，底下未完成的待辦一起移動 */
export async function moveGoalToNextWeek(goal: Goal): Promise<() => Promise<void>> {
  const week = shiftWeek(goal.periodKey, 1);
  const linked = unfinishedIn(useTasks.getState().items, goal.periodKey).filter((t) => t.goalId === goal.id);
  await useGoals.getState().update(goal.id, { periodKey: week });
  const undoTasks = await planTasks(linked, week);
  return async () => {
    await useGoals.getState().update(goal.id, { periodKey: goal.periodKey });
    await undoTasks();
  };
}
