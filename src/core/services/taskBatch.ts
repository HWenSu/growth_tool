import { useTasks } from '@/core/store';
import type { Task } from '@/core/types';
import { setTaskStatus } from './tasks';

type Undo = () => Promise<void>;

/** 只有要改的欄位才寫；沒有寫的維持不變 */
export interface BatchPatch {
  dueDate?: string | null;
  plannedWeek?: string | null;
  projectId?: string | null;
  priority?: Task['priority'];
  estimateMinutes?: number | null;
  addTags?: string[];
  removeTags?: string[];
}

/** 一次改多件，只寫入一次。回傳復原用的函式 */
export async function changeTasks(tasks: Task[], { addTags = [], removeTags = [], ...fields }: BatchPatch): Promise<Undo> {
  const { updateMany } = useTasks.getState();
  await updateMany(
    tasks.map((t) => ({
      id: t.id,
      patch: {
        ...fields,
        // 每月重複的日期跟著新的截止日；清除截止日就不再重複
        ...(fields.dueDate !== undefined && t.repeat && { repeat: fields.dueDate ? { ...t.repeat, day: null } : null }),
        tagIds: [...new Set([...t.tagIds, ...addTags])].filter((id) => !removeTags.includes(id)),
      },
    })),
  );
  return () =>
    updateMany(
      tasks.map(({ id, dueDate, repeat, plannedWeek, projectId, priority, estimateMinutes, tagIds }) => ({
        id, patch: { dueDate, repeat, plannedWeek, projectId, priority, estimateMinutes, tagIds },
      })),
    );
}

/** 一次完成或改回未完成。重複的待辦要建立或收回下一次，所以逐件處理 */
export async function setTasksDone(tasks: Task[], done: boolean): Promise<Undo> {
  const { updateMany } = useTasks.getState();
  const targets = tasks.filter((t) => (t.status === 'done') !== done);
  const plain = targets.filter((t) => !t.repeat);
  const repeating = targets.filter((t) => t.repeat);
  const now = new Date().toISOString();
  await updateMany(plain.map((t) => ({ id: t.id, patch: { status: done ? 'done' : 'todo', completedAt: done ? now : null } })));
  for (const t of repeating) await setTaskStatus(t.id, done ? 'done' : 'todo');
  return async () => {
    await updateMany(plain.map(({ id, status, completedAt }) => ({ id, patch: { status, completedAt } })));
    for (const t of repeating) await setTaskStatus(t.id, t.status);
  };
}

export async function removeTasks(tasks: Task[]): Promise<Undo> {
  const ids = tasks.map((t) => t.id);
  await useTasks.getState().removeMany(ids);
  return () => useTasks.getState().restoreMany(ids);
}
