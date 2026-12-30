import { useGoals, useTasks } from '@/core/store';
import type { Goal, Task } from '@/core/types';
import { describeWeek, isoWeekday, shiftWeek, weekDates, weekOf } from '@/core/utils/date';
import { nextSortOrder } from '@/core/utils/order';
import { describePeriod } from './review';

export const GOAL_STATUSES: { value: Goal['status']; label: string }[] = [
  { value: 'active', label: '進行中' },
  { value: 'done', label: '已達成' },
  { value: 'dropped', label: '不做了' },
];

export const addGoal = (title: string, period: Goal['period'], periodKey: string) =>
  useGoals.getState().add({
    title, period, periodKey, sortOrder: nextSortOrder(useGoals.getState().items),
  });

export const goalsOf = (goals: Goal[], period: Goal['period'], periodKey: string) =>
  goals.filter((g) => g.period === period && g.periodKey === periodKey).sort((a, b) => a.sortOrder - b.sortOrder);

export const childGoals = (goals: Goal[], parentId: string) =>
  goals.filter((g) => g.parentId === parentId).sort((a, b) => a.periodKey.localeCompare(b.periodKey) || a.sortOrder - b.sortOrder);

/** 可以歸屬的上層目標：週歸到月、月歸到年。跨月的那一週，兩個月都可以選 */
export function parentOptions(goal: Goal, goals: Goal[]): Goal[] {
  if (goal.period === 'year') return [];
  const [period, keys] =
    goal.period === 'month'
      ? ['year', [goal.periodKey.slice(0, 4)]]
      : ['month', weekDates(goal.periodKey).map((d) => d.slice(0, 7))];
  return goals.filter(
    (g) => g.id === goal.parentId || (g.period === period && keys.includes(g.periodKey) && g.status === 'active'),
  );
}

export const describeGoalPeriod = (goal: Goal) =>
  goal.period === 'week' ? describeWeek(goal.periodKey) : describePeriod(goal.periodKey);

export const goalPath = (goal: Goal) => `/plan?${goal.period}=${goal.periodKey}&open=${goal.id}`;

/**
 * 目標進度（0 到 100）。有設定關鍵成果就取平均，否則看底下待辦與下層目標的完成率。
 * 都沒有時回傳 null。
 */
export function goalPercent(goal: Goal, tasks: Task[], goals: Goal[] = []): number | null {
  if (goal.keyResults.length > 0) {
    const ratios = goal.keyResults.map((kr) => (kr.target > 0 ? Math.min(kr.current / kr.target, 1) : 0));
    return Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 100);
  }
  const linked = [
    ...tasks.filter((t) => t.goalId === goal.id),
    ...childGoals(goals, goal.id).filter((g) => g.status !== 'dropped'),
  ];
  if (linked.length === 0) return null;
  return Math.round((linked.filter((x) => x.status === 'done').length / linked.length) * 100);
}

export const isWeekKey = (key: string) => /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(key);

/** 週日規劃下一週，其他日子規劃本週 */
export const planningWeek = (today: string) => (isoWeekday(today) === 7 ? shiftWeek(weekOf(today), 1) : weekOf(today));

const PLANNED_KEY = 'growth-os:plannedWeek';

/** 記住這台裝置已經規劃過，今日頁就不再提醒 */
export function rememberPlanned(week: string) {
  try {
    localStorage.setItem(PLANNED_KEY, week);
  } catch {
    // 存不了頂多再提醒一次
  }
}

/** 週日與週一提醒規劃；已經有週目標或走完規劃步驟就不提醒 */
export function weekToPlan(goals: Goal[], today: string): string | null {
  if (isoWeekday(today) !== 7 && isoWeekday(today) !== 1) return null;
  const week = planningWeek(today);
  return goalsOf(goals, 'week', week).length > 0 || localStorage.getItem(PLANNED_KEY) === week ? null : week;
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
