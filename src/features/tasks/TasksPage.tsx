import { useState } from 'react';
import { addTask, sortTasks, type TaskSort } from '@/core/services/tasks';
import { useProjects, useTags, useTasks } from '@/core/store';
import type { Task } from '@/core/types';
import { toDateKey } from '@/core/utils/date';
import { htmlToText } from '@/core/utils/text';
import { Drawer } from '@/ui/Drawer';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { Segmented } from '@/ui/Segmented';
import { useOpenItem } from '@/ui/useOpenItem';
import { TaskDetail } from './TaskDetail';
import { TaskList } from './TaskList';

type View = 'open' | 'today' | 'done';

const EMPTY: Record<View, string> = {
  open: '目前沒有未完成的待辦。',
  today: '今天沒有到期的待辦。',
  done: '還沒有完成的待辦。',
};

export function TasksPage() {
  const tasks = useTasks((s) => s.items);
  const projects = useProjects((s) => s.items);
  const tags = useTags((s) => s.items);
  const [view, setView] = useState<View>('open');
  const [sort, setSort] = useState<TaskSort>('manual');
  const { openId, open, close } = useOpenItem();
  const opened = tasks.find((t) => t.id === openId);

  const today = toDateKey();
  const views: Record<View, Task[]> = {
    open: tasks.filter((t) => t.status !== 'done'),
    today: tasks.filter((t) => t.status !== 'done' && t.dueDate !== null && t.dueDate <= today),
    done: tasks.filter((t) => t.status === 'done'),
  };
  const projectTitle = (id: string | null) => projects.find((p) => p.id === id)?.title ?? '';
  const { filtered, bar } = useListFilter(views[view], tags, (t) =>
    [t.title, htmlToText(t.noteHtml), projectTitle(t.projectId), ...t.links.flatMap((l) => [l.title, l.url])].join('\n'),
  );
  const shown =
    view === 'done'
      ? [...filtered].sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
      : sortTasks(filtered, sort);

  const add = async (title: string) => {
    // 在「今天」新增就直接設為今天到期，才會留在眼前的清單裡
    await addTask({ title, dueDate: view === 'today' ? today : null });
    if (view === 'done') setView('open');
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">待辦</h1>
      <div className="mt-6">
        <QuickAddForm label="新待辦" onAdd={add} />
      </div>

      {tasks.length === 0 ? (
        <p className="mt-8 text-muted">還沒有待辦。先寫下一件接下來要做的事。</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4">
            <Segmented
              label="待辦範圍"
              options={[
                { value: 'open' as const, label: '未完成', count: views.open.length },
                { value: 'today' as const, label: '今天', count: views.today.length },
                { value: 'done' as const, label: '已完成', count: views.done.length },
              ]}
              value={view}
              onChange={setView}
            />
            {view !== 'done' && (
              <label className="flex items-center gap-2 text-sm text-muted">
                排序
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as TaskSort)}
                  className="min-h-10 rounded-lg bg-canvas px-1 text-base text-text md:text-sm"
                >
                  <option value="manual">自訂順序</option>
                  <option value="due">截止日</option>
                  <option value="priority">優先級</option>
                </select>
              </label>
            )}
          </div>
          <div className="mt-2">
            <FilterBar label="搜尋待辦" {...bar} />
          </div>
          <div className="mt-4">
            {shown.length > 0 ? (
              <TaskList tasks={shown} sortable={view !== 'done' && sort === 'manual'} onOpen={open} />
            ) : (
              <p className="mt-6 text-muted">{views[view].length === 0 ? EMPTY[view] : '沒有符合的待辦。'}</p>
            )}
          </div>
        </>
      )}

      {opened && (
        <Drawer title="待辦" onClose={close}>
          <TaskDetail key={opened.id} task={opened} onDone={close} />
        </Drawer>
      )}
    </div>
  );
}
