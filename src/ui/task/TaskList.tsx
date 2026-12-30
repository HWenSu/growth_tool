import { reorderTasks, setTaskDone, setTaskStatus } from '@/core/services/tasks';
import type { Task } from '@/core/types';
import { describeDue } from '@/core/utils/date';
import { DragHandle, Sortable, SortableItem } from '@/ui/Sortable';
import { showToast } from '@/ui/toast';
import { TaskMeta } from './TaskMeta';

interface Props {
  tasks: Task[];
  /** 只有自訂順序時可以拖曳 */
  sortable: boolean;
  onOpen: (id: string) => void;
}

export function TaskList({ tasks, sortable, onOpen }: Props) {
  return (
    <Sortable
      ids={tasks.map((t) => t.id)}
      titleOf={(id) => tasks.find((t) => t.id === id)?.title ?? ''}
      onReorder={reorderTasks}
      disabled={!sortable}
    >
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        {tasks.map((task) => (
          <TaskRow key={task.id} task={task} sortable={sortable} onOpen={() => onOpen(task.id)} />
        ))}
      </ul>
    </Sortable>
  );
}

function TaskRow({ task, sortable, onOpen }: { task: Task; sortable: boolean; onOpen: () => void }) {
  const done = task.status === 'done';

  const toggle = async () => {
    try {
      const next = await setTaskDone(task.id, !done);
      if (!done) showToast(`已完成「${task.title}」${next?.dueDate ? `，下次 ${describeDue(next.dueDate).label}` : ''}`, { label: '復原', run: async () => void (await setTaskStatus(task.id, task.status)) });
    } catch (e) {
      showToast((e as Error).message);
    }
  };

  return (
    <SortableItem id={task.id} className="flex items-start">
      {sortable && <DragHandle title={task.title} className="h-12" />}
      <label className={`flex h-12 w-10 shrink-0 cursor-pointer items-center justify-center ${sortable ? '' : 'ml-2'}`}>
        <input
          type="checkbox"
          checked={done}
          onChange={toggle}
          aria-label={`完成「${task.title}」`}
          className="size-5 accent-accent"
        />
      </label>
      <button type="button" onClick={onOpen} className="min-h-12 min-w-0 flex-1 py-3 pr-4 pl-1 text-left">
        <span className={`block break-words ${done ? 'text-muted line-through' : ''}`}>{task.title}</span>
        <TaskMeta task={task} />
      </button>
    </SortableItem>
  );
}
