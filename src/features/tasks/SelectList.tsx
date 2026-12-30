import type { Task } from '@/core/types';
import { TaskMeta } from '@/ui/task/TaskMeta';

interface Props {
  tasks: Task[];
  selected: Set<string>;
  onToggle: (id: string) => void;
}

/** 選取模式的清單：整列都能點，勾選代表選取，不是完成 */
export function SelectList({ tasks, selected, onToggle }: Props) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {tasks.map((task) => (
        <li key={task.id}>
          <label className={`flex min-h-12 cursor-pointer items-start gap-3 px-4 py-3 ${selected.has(task.id) ? 'bg-raised' : ''}`}>
            <input
              type="checkbox"
              checked={selected.has(task.id)}
              onChange={() => onToggle(task.id)}
              aria-label={`選取「${task.title}」`}
              className="mt-0.5 size-5 shrink-0 rounded-full accent-accent"
            />
            <span className="min-w-0 flex-1">
              <span className="block break-words">{task.title}</span>
              <TaskMeta task={task} />
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}
