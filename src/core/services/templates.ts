import { differenceInCalendarDays, parseISO } from 'date-fns';
import { useProjects, useTasks, useTemplates } from '@/core/store';
import type { Project, ProjectTemplate, Task } from '@/core/types';
import { isoWeekday, shiftDay, toDateKey } from '@/core/utils/date';
import { newId } from '@/core/utils/id';
import { nextSortOrder } from '@/core/utils/order';
import { addProject } from './projects';
import { sortTasks } from './tasks';

export type TemplateItem = ProjectTemplate['items'][number];
type Kind = TemplateItem['kind'];

const item = (kind: Kind, title: string, day: number | null, extra: Partial<TemplateItem> = {}): TemplateItem => ({
  id: newId('ti'), kind, title, day, priority: 'none', estimateMinutes: null, tagIds: [], ...extra,
});

/** 依天數排列；沒有日期的放最後，同一天時里程碑在後 */
export const sortItems = (items: TemplateItem[]) =>
  [...items].sort((a, b) => (a.day ?? Infinity) - (b.day ?? Infinity) || Number(a.kind === 'milestone') - Number(b.kind === 'milestone') || 0);

export function describeTemplate({ items }: ProjectTemplate): string {
  const count = (kind: Kind) => items.filter((i) => i.kind === kind).length;
  const last = Math.max(0, ...items.map((i) => i.day ?? 0));
  return [
    count('milestone') > 0 && `${count('milestone')} 個里程碑`,
    count('task') > 0 && `${count('task')} 件待辦`,
    last > 0 && `共 ${last} 天`,
  ].filter(Boolean).join('・') || '還沒有內容';
}

/** 第 1 天就是開始日。skipWeekend 時，落在週末的順延到週一 */
export function dateOf(day: number | null, start: string, skipWeekend: boolean): string | null {
  if (day === null) return null;
  const date = shiftDay(start, day - 1);
  return skipWeekend && isoWeekday(date) > 5 ? shiftDay(date, 8 - isoWeekday(date)) : date;
}

export const addTemplate = (title: string, items: TemplateItem[] = [], tagIds: string[] = []) =>
  useTemplates.getState().add({ title, items, tagIds });

/** 每次都從最新的內容改，連續修改不同列時不會互相蓋掉 */
export function changeItems(id: string, change: (items: TemplateItem[]) => TemplateItem[]): Promise<void> {
  const { items, update } = useTemplates.getState();
  const template = items.find((t) => t.id === id);
  if (!template) throw new Error('找不到這個範本。');
  return update(id, { items: change(template.items) });
}

export const addItem = async (id: string, kind: Kind, title: string) => changeItems(id, (items) => [...items, item(kind, title, null)]);

/**
 * 把專案存成範本：保留里程碑與待辦的名稱、順序和時程，不包含備註、連結與圖片。
 * 以專案建立日或最早的日期當第 1 天。
 */
export async function saveAsTemplate(project: Project): Promise<ProjectTemplate> {
  const all = sortTasks(useTasks.getState().items.filter((t) => t.projectId === project.id), 'manual');
  // 重複的待辦每次完成都會多一筆，範本只留第一筆
  const seen = new Set<string>();
  const tasks = all.filter((t) => {
    const series = t.id.split('~')[0]!;
    return !seen.has(series) && seen.add(series);
  });
  if (tasks.length === 0 && project.milestones.length === 0) throw new Error('這個專案還沒有里程碑或待辦，先加入一些再存成範本。');
  const dates = [...tasks, ...project.milestones].flatMap((x) => (x.dueDate ? [x.dueDate] : []));
  const start = [toDateKey(new Date(project.createdAt)), ...dates].sort()[0]!;
  const dayOf = (date: string | null) => (date ? differenceInCalendarDays(parseISO(date), parseISO(start)) + 1 : null);
  return addTemplate(
    project.title,
    [
      ...project.milestones.map((m) => item('milestone', m.title, dayOf(m.dueDate))),
      ...tasks.map((t) => item('task', t.title, dayOf(t.dueDate), { priority: t.priority, estimateMinutes: t.estimateMinutes, tagIds: t.tagIds })),
    ],
    project.tagIds,
  );
}

/** 用範本建立專案與待辦，回傳復原用的函式 */
export async function createFromTemplate(
  template: ProjectTemplate, { title, start, skipWeekend }: { title: string; start: string; skipWeekend: boolean },
): Promise<() => Promise<void>> {
  const items = sortItems(template.items);
  const project = await addProject({
    title,
    tagIds: template.tagIds,
    status: start <= toDateKey() ? 'active' : 'planned',
    milestones: items
      .filter((i) => i.kind === 'milestone')
      .map((i) => ({ id: newId('ms'), title: i.title, dueDate: dateOf(i.day, start, skipWeekend), done: false, doneOn: null })),
  });
  let tasks: Task[] = [];
  try {
    const { items: existing, addMany } = useTasks.getState();
    const first = nextSortOrder(existing);
    tasks = await addMany(
      items.filter((i) => i.kind === 'task').map((i, index) => ({
        title: i.title, priority: i.priority, estimateMinutes: i.estimateMinutes, tagIds: i.tagIds, projectId: project.id,
        dueDate: dateOf(i.day, start, skipWeekend), sortOrder: first + index,
      })),
    );
  } catch (error) {
    await useProjects.getState().remove(project.id); // 待辦沒存成功時，不留下空的專案
    throw error;
  }
  return async () => {
    await useTasks.getState().removeMany(tasks.map((t) => t.id));
    await useProjects.getState().remove(project.id);
  };
}

/** 內建的起點，加入後就是一般範本，可以自由修改 */
export const addDesignTemplate = () =>
  addTemplate('設計案', [
    item('task', '啟動會議：確認目標、範圍與時程', 1),
    item('task', '整理需求，請客戶確認', 3),
    item('milestone', '需求確認', 3),
    item('task', '研究競品與參考', 5),
    item('task', '訪談使用者', 8),
    item('task', '整理訪談重點', 9),
    item('task', '畫線框', 11),
    item('milestone', '線框定稿', 12),
    item('task', '提出視覺方向', 16),
    item('task', '完成主要畫面', 19),
    item('milestone', '視覺定稿', 22),
    item('task', '補齊各種狀態與手機版', 25),
    item('task', '整理設計檔與規格', 29),
    item('milestone', '交付', 30),
    item('task', '請款', 31),
    item('task', '整理成作品集案例', 36),
  ]);
