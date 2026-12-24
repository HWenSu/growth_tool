import { useState } from 'react';
import { Link } from 'react-router';
import { useConvertedFrom } from '@/core/services/links';
import { PROJECT_STATUSES, projectProgress } from '@/core/services/projects';
import { addTask, setTaskDone } from '@/core/services/tasks';
import { useProjects, useTasks } from '@/core/store';
import type { Project } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button, inputClass } from '@/ui/Button';
import { LinkedItems } from '@/ui/LinkedItems';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { TagField } from '@/ui/TagPicker';
import { showToast } from '@/ui/toast';
import { Progress } from './Progress';

export function ProjectDetail({ project, onDone }: { project: Project; onDone: () => void }) {
  const [error, setError] = useState('');
  const source = useConvertedFrom('project', project.id);
  const { update, remove, restore } = useProjects.getState();
  const report = (e: Error) => setError(e.message);

  const removeProject = async () => {
    try {
      await remove(project.id);
      onDone();
      // 待辦仍記得原本的專案，所以復原後會自動歸位
      showToast(`已刪除「${project.title}」`, { label: '復原', run: () => restore(project.id) });
    } catch (e) {
      report(e as Error);
    }
  };

  return (
    <div className="space-y-6">
      <AutoSaveText label="名稱" value={project.title} onSave={(title) => update(project.id, { title })} />
      <label className="block text-sm">
        狀態
        <select
          value={project.status}
          onChange={(e) => update(project.id, { status: e.target.value as Project['status'] }).catch(report)}
          className={`mt-2 ${inputClass}`}
        >
          {PROJECT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      </label>
      <ProjectTasks projectId={project.id} onError={report} />
      <TagField value={project.tagIds} onChange={(tagIds) => update(project.id, { tagIds }).catch(report)} />
      <LinkedItems title="來自" items={source} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div>
        <Button variant="danger" className="-ml-4" onClick={removeProject}>
          刪除專案
        </Button>
        <p className="text-sm text-muted">刪除專案不會刪除裡面的待辦。</p>
      </div>
    </div>
  );
}

function ProjectTasks({ projectId, onError }: { projectId: string; onError: (e: Error) => void }) {
  const tasks = useTasks((s) => s.items)
    .filter((t) => t.projectId === projectId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    <section>
      <h3 className="text-sm">待辦</h3>
      <Progress {...(projectProgress(tasks).get(projectId) ?? { done: 0, total: 0 })} />
      {tasks.length > 0 && (
        <ul className="mt-2">
          {tasks.map((task) => (
            <li key={task.id}>
              <div className="flex min-h-11 items-center">
                <input
                  type="checkbox"
                  aria-label={`完成「${task.title}」`}
                  checked={task.status === 'done'}
                  onChange={(e) => setTaskDone(task.id, e.target.checked).catch(onError)}
                  className="mr-1 size-5 shrink-0 accent-accent"
                />
                <Link
                  to={`/tasks?open=${task.id}`}
                  className={`flex min-h-11 min-w-0 flex-1 items-center px-2 break-words hover:underline ${
                    task.status === 'done' ? 'text-muted line-through' : ''
                  }`}
                >
                  {task.title}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2">
        <QuickAddForm label="新待辦" variant="secondary" onAdd={(title) => addTask({ title, projectId })} />
      </div>
    </section>
  );
}
