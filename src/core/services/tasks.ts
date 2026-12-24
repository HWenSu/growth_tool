import { useTasks } from '@/core/store';
import type { Task } from '@/core/types';
import { nextSortOrder } from '@/core/utils/order';

type NewTask = Partial<Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'sortOrder'>> & { title: string };

/** 新待辦排在最後 */
export const addTask = (input: NewTask) =>
  useTasks.getState().add({ ...input, sortOrder: nextSortOrder(useTasks.getState().items) });

/** 完成狀態與完成時間要一起改 */
export const setTaskDone = (id: string, done: boolean) =>
  useTasks.getState().update(id, {
    status: done ? 'done' : 'todo',
    completedAt: done ? new Date().toISOString() : null,
  });
