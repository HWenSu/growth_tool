import { Link } from 'react-router';
import { setTaskDone } from '@/core/services/tasks';
import type { Task } from '@/core/types';
import { Progress } from '@/ui/Progress';
import { showToast } from '@/ui/toast';
import { TaskQuickAdd } from './TaskQuickAdd';

interface Props {
  tasks: Task[];
  defaults: Partial<Pick<Task, 'projectId' | 'goalId' | 'plannedWeek'>>;
}

/** 專案或目標底下的精簡待辦清單 */
export function SubTasks({ tasks, defaults }: Props) {
  const sorted = [...tasks].sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    <section>
      <h3 className="text-sm">待辦</h3>
      <Progress done={tasks.filter((t) => t.status === 'done').length} total={tasks.length} />
      {sorted.length > 0 && (
        <ul className="mt-2">
          {sorted.map((task) => (
            <li key={task.id} className="flex min-h-11 items-center">
              <input
                type="checkbox"
                aria-label={`完成「${task.title}」`}
                checked={task.status === 'done'}
                onChange={(e) => setTaskDone(task.id, e.target.checked).catch((err: Error) => showToast(err.message))}
                className="mr-1 size-5 shrink-0 accent-accent"
              />
              <Link
                to={`/tasks?open=${task.id}`}
                state={{ canGoBack: true }}
                className={`flex min-h-11 min-w-0 flex-1 items-center px-2 break-words hover:underline ${
                  task.status === 'done' ? 'text-muted line-through' : ''
                }`}
              >
                {task.title}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2">
        <TaskQuickAdd label="新待辦" variant="secondary" defaults={defaults} />
      </div>
    </section>
  );
}
