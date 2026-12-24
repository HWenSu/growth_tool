import { useTasks } from '@/core/store';
import type { Task } from '@/core/types';
import { nextSortOrder, reorder } from '@/core/utils/order';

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

/** 完成狀態與完成時間要一起改 */
export const setTaskStatus = (id: string, status: Task['status']) =>
  useTasks.getState().update(id, {
    status,
    completedAt: status === 'done' ? new Date().toISOString() : null,
  });

export const setTaskDone = (id: string, done: boolean) => setTaskStatus(id, done ? 'done' : 'todo');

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
