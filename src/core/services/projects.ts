import { useProjects } from '@/core/store';
import type { Project, Task } from '@/core/types';
import { nextSortOrder, reorder } from '@/core/utils/order';

/** 依照平常想看到的順序：進行中在前，已完成在後 */
export const PROJECT_STATUSES: { value: Project['status']; label: string }[] = [
  { value: 'active', label: '進行中' },
  { value: 'planned', label: '規劃中' },
  { value: 'paused', label: '暫停' },
  { value: 'idea', label: '構想' },
  { value: 'done', label: '已完成' },
];

/** 看板由左到右，依專案推進的順序 */
export const BOARD_STATUSES = (['idea', 'planned', 'active', 'paused', 'done'] as const).map(
  (value) => PROJECT_STATUSES.find((s) => s.value === value)!,
);

/** 在看板上移動：同時更新狀態與那一欄的順序。visibleIds 是該欄畫面上的新順序 */
export const moveProject = (id: string, status: Project['status'], visibleIds: string[]) => {
  const { items, updateMany } = useProjects.getState();
  const patches = reorder(items, visibleIds);
  const changed = items.find((p) => p.id === id)?.status !== status;
  return updateMany(changed ? [{ id, patch: { status } }, ...patches] : patches);
};

export const projectStatusLabel = (status: Project['status']) =>
  PROJECT_STATUSES.find((s) => s.value === status)!.label;

export const addProject = (input: { title: string } & Partial<Pick<Project, 'tagIds' | 'status' | 'milestones'>>) =>
  useProjects.getState().add({ ...input, sortOrder: nextSortOrder(useProjects.getState().items) });

/** 完成率永遠由待辦即時計算，不另外儲存，所以不會不同步 */
export function projectProgress(tasks: Task[]): Map<string, { done: number; total: number }> {
  const progress = new Map<string, { done: number; total: number }>();
  for (const { projectId, status } of tasks) {
    if (!projectId) continue;
    const p = progress.get(projectId) ?? { done: 0, total: 0 };
    p.total += 1;
    if (status === 'done') p.done += 1;
    progress.set(projectId, p);
  }
  return progress;
}
