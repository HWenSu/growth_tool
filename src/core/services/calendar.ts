import { useProjects, useTasks } from '@/core/store';
import type { Project, Task } from '@/core/types';
import { shiftWeek, weekDates, weekOf } from '@/core/utils/date';
import { openMilestones, type ProjectMilestone } from './milestones';
import { shiftPeriod } from './review';
import { sortTasks } from './tasks';

export interface CalendarDay {
  milestones: ProjectMilestone[];
  /** 未完成的在前，已完成的在後 */
  tasks: Task[];
}

const EMPTY: CalendarDay = { milestones: [], tasks: [] };

/** 月曆上的每一週（週一開始），包含前後月份補滿的日期 */
export function monthWeeks(month: string): string[] {
  const next = `${shiftPeriod(month, 1)}-01`;
  const weeks: string[] = [];
  for (let week = weekOf(`${month}-01`); weekDates(week)[0]! < next; week = shiftWeek(week, 1)) weeks.push(week);
  return weeks;
}

/** 依日期整理有截止日的待辦與里程碑 */
export function byDay(tasks: Task[], projects: Project[]): (date: string) => CalendarDay {
  const days = new Map<string, CalendarDay>();
  const at = (date: string) => {
    const day = days.get(date) ?? { milestones: [], tasks: [] };
    days.set(date, day);
    return day;
  };
  for (const m of openMilestones(projects)) if (m.dueDate) at(m.dueDate).milestones.push(m);
  const sorted = sortTasks(tasks.filter((t) => t.dueDate !== null), 'manual');
  for (const t of sorted) if (t.status !== 'done') at(t.dueDate!).tasks.push(t);
  for (const t of sorted) if (t.status === 'done') at(t.dueDate!).tasks.push(t);
  return (date) => days.get(date) ?? EMPTY;
}

/** 那一週要做的件數：排進那一週，或在那一週到期的未完成待辦 */
export function weekLoad(tasks: Task[]): (week: string) => number {
  const totals = new Map<string, number>();
  const add = (week: string) => totals.set(week, (totals.get(week) ?? 0) + 1);
  for (const t of tasks) {
    if (t.status === 'done') continue;
    const due = t.dueDate ? weekOf(t.dueDate) : null;
    if (due) add(due);
    if (t.plannedWeek && t.plannedWeek !== due) add(t.plannedWeek);
  }
  return (week) => totals.get(week) ?? 0;
}

/** 改到另一天，回傳復原用的函式。原本就排在截止日那一週的，安排的週次跟著移動 */
export async function moveTaskTo(task: Task, date: string): Promise<() => Promise<void>> {
  const { update } = useTasks.getState();
  const { dueDate, repeat, plannedWeek } = task;
  const follows = dueDate !== null && plannedWeek === weekOf(dueDate);
  await update(task.id, {
    dueDate: date,
    ...(repeat && { repeat: { ...repeat, day: null } }), // 每月重複的日期跟著改
    ...(follows && { plannedWeek: weekOf(date) }),
  });
  return () => update(task.id, { dueDate, repeat, plannedWeek });
}

export async function moveMilestoneTo({ id, project }: ProjectMilestone, date: string): Promise<() => Promise<void>> {
  const save = (dueDate: string | null) => {
    // 每次都從最新的專案資料改，不會蓋掉其他欄位剛做的修改
    const { items, update } = useProjects.getState();
    const latest = items.find((p) => p.id === project.id);
    if (!latest) throw new Error('找不到這個專案。');
    return update(project.id, { milestones: latest.milestones.map((m) => (m.id === id ? { ...m, dueDate } : m)) });
  };
  const previous = project.milestones.find((m) => m.id === id)?.dueDate ?? null;
  await save(date);
  return async () => save(previous);
}
