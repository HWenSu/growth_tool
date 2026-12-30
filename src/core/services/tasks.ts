import { useGoals, useTasks } from '@/core/store';
import type { Task } from '@/core/types';
import { toDateKey, weekOf } from '@/core/utils/date';
import { nextSortOrder, reorder } from '@/core/utils/order';
import type { QuickInput } from '@/core/utils/quickParse';
import { nextDue, repeatDay, type Repeat } from './repeat';
import { ensureTag } from './tags';

type NewTask = Partial<Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'sortOrder'>> & { title: string };

export const TASK_STATUSES: { value: Task['status']; label: string }[] = [
  { value: 'todo', label: '未開始' },
  { value: 'doing', label: '進行中' },
  { value: 'done', label: '已完成' },
];

export const PRIORITIES: { value: Task['priority']; label: string }[] = [
  { value: 'high', label: '高' },
  { value: 'medium', label: '中' },
  { value: 'low', label: '低' },
  { value: 'none', label: '無' },
];

/** 新待辦排在最後 */
export const addTask = (input: NewTask) =>
  useTasks.getState().add({ ...input, sortOrder: nextSortOrder(useTasks.getState().items) });

/** 同一次重複在每台裝置算出相同的 ID，兩邊都按完成也只會有一筆 */
const nextId = (task: Task, dueDate: string) => `${task.id.split('~')[0]}~${dueDate}`;

/** 建立重複待辦的下一次；已經有了就不再建立 */
async function addNext(task: Task): Promise<Task | null> {
  if (!task.repeat || !task.dueDate) return null;
  const { items, add } = useTasks.getState();
  const dueDate = nextDue(task.repeat, task.dueDate, toDateKey());
  const id = nextId(task, dueDate);
  const existing = items.find((t) => t.id === id);
  if (existing) return existing;
  const isWeekGoal = useGoals.getState().items.find((g) => g.id === task.goalId)?.period === 'week';
  const { title, priority, projectId, estimateMinutes, noteHtml, links, tagIds, repeat } = task;
  return add(
    {
      title, priority, projectId, estimateMinutes, noteHtml, links, tagIds, dueDate,
      repeat: { ...repeat, day: repeat.every === 'month' ? repeatDay(repeat, task.dueDate) : null },
      plannedWeek: task.plannedWeek ? weekOf(dueDate) : null,
      goalId: isWeekGoal ? null : task.goalId, // 週目標只屬於那一週
      sortOrder: nextSortOrder(items),
    },
    id,
  );
}

/** 取消完成時，收回剛才自動建立的下一次；已經改過或做過的就留著 */
async function removeNext(task: Task) {
  const { items, remove } = useTasks.getState();
  if (!task.repeat || !task.dueDate || !task.completedAt) return;
  const id = nextId(task, nextDue(task.repeat, task.dueDate, toDateKey(new Date(task.completedAt))));
  const next = items.find((t) => t.id === id);
  if (next && next.updatedAt === next.createdAt) await remove(id);
}

/** 完成狀態與完成時間要一起改。重複的待辦完成後，回傳自動建立的下一次 */
export async function setTaskStatus(id: string, status: Task['status']): Promise<Task | null> {
  const { items, update } = useTasks.getState();
  const task = items.find((t) => t.id === id);
  if (!task) throw new Error('找不到這個待辦。');
  const wasDone = task.status === 'done';
  if (status === 'done' && wasDone) return null;
  const next = status === 'done' ? await addNext(task) : null;
  await update(id, { status, completedAt: status === 'done' ? new Date().toISOString() : null });
  if (wasDone) await removeNext(task);
  return next;
}

export const setTaskDone = (id: string, done: boolean) => setTaskStatus(id, done ? 'done' : 'todo');

/** 設定重複。需要截止日才知道從哪天算起，沒有就用今天 */
export const setRepeat = async (task: Task, repeat: Repeat | null) =>
  useTasks.getState().update(task.id, { repeat, ...(repeat && !task.dueDate && { dueDate: toDateKey() }) });

/** 改截止日時，每月重複的日期跟著改；清除截止日就不再重複 */
export const setDueDate = async (task: Task, dueDate: string | null) =>
  useTasks.getState().update(task.id, { dueDate, ...(task.repeat && { repeat: dueDate ? { ...task.repeat, day: null } : null }) });

/** 用一句話新增，例如「明天交報價 #工作」。defaults 是所在頁面的預設值，句子裡寫的優先 */
export async function addQuickTask(input: QuickInput, defaults: Partial<NewTask> = {}): Promise<Task> {
  const tags = await Promise.all(input.tags.map((name) => ensureTag(name)));
  return addTask({
    ...defaults,
    title: input.text,
    tagIds: [...new Set([...(defaults.tagIds ?? []), ...tags.map((t) => t.id)])],
    ...(input.dueDate && {
      dueDate: input.dueDate,
      repeat: input.repeat,
      // 原本預設今天做的，改成別天時也換到那一週
      ...(defaults.dueDate && defaults.plannedWeek && { plannedWeek: weekOf(input.dueDate) }),
    }),
  });
}

/** 依畫面上的新順序儲存 */
export const reorderTasks = (visibleIds: string[]) =>
  useTasks.getState().updateMany(reorder(useTasks.getState().items, visibleIds));

export type TaskSort = 'manual' | 'due' | 'priority';

export function sortTasks(tasks: Task[], by: TaskSort): Task[] {
  const priority = (t: Task) => PRIORITIES.findIndex((p) => p.value === t.priority);
  return [...tasks].sort((a, b) => {
    if (by === 'due' && a.dueDate !== b.dueDate) {
      // 沒有截止日的排最後
      return (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');
    }
    if (by === 'priority' && a.priority !== b.priority) return priority(a) - priority(b);
    return a.sortOrder - b.sortOrder;
  });
}
