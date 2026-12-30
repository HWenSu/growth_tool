import { useState } from 'react';
import { sortTasks, type TaskSort } from '@/core/services/tasks';
import { useProjects, useTags, useTasks } from '@/core/store';
import type { Task } from '@/core/types';
import { htmlToText } from '@/core/utils/text';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { Segmented } from '@/ui/Segmented';
import { SyncButton } from '@/ui/SyncButton';
import { useOpenItem } from '@/ui/useOpenItem';
import { useShowMore } from '@/ui/useShowMore';
import { useToday } from '@/ui/useToday';
import { TaskDrawer } from '@/ui/task/TaskDrawer';
import { TaskList } from '@/ui/task/TaskList';
import { TaskQuickAdd } from '@/ui/task/TaskQuickAdd';
import { BatchBar } from './BatchBar';
import { SelectList } from './SelectList';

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
  /** null 代表不在選取模式 */
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const { openId, open, close } = useOpenItem();

  const today = useToday();
  const views: Record<View, Task[]> = {
    open: tasks.filter((t) => t.status !== 'done'),
    today: tasks.filter((t) => t.status !== 'done' && t.dueDate !== null && t.dueDate <= today),
    done: tasks.filter((t) => t.status === 'done'),
  };
  const projectTitle = (id: string | null) => projects.find((p) => p.id === id)?.title ?? '';
  const { filtered, filterKey, bar } = useListFilter(views[view], tags, (t) =>
    [t.title, htmlToText(t.noteHtml), projectTitle(t.projectId), ...t.links.flatMap((l) => [l.title, l.url])].join('\n'),
  );
  const shown =
    view === 'done'
      ? [...filtered].sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
      : sortTasks(filtered, sort);
  const { visible, more } = useShowMore(shown, `${view} ${sort} ${filterKey}`, '件');

  // 只處理目前條件下看得到的，篩選後不會動到清單外的待辦
  const chosen = selected ? shown.filter((t) => selected.has(t.id)) : [];
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  };

  return (
    <div className="max-w-2xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">待辦</h1>
        <SyncButton />
      </div>
      <div className="mt-6">
        {/* 在「今天」新增就直接設為今天到期，才會留在眼前的清單裡 */}
        <TaskQuickAdd
          label="新待辦"
          defaults={{ dueDate: view === 'today' ? today : null }}
          onAdded={() => view === 'done' && setView('open')}
        />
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
              onChange={(next) => {
                setView(next);
                setSelected(selected && new Set());
              }}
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
              <>
                <div className="mb-1 flex justify-end gap-5 text-sm text-accent">
                  {selected && (
                    <button
                      type="button"
                      onClick={() => setSelected(new Set(chosen.length === shown.length ? [] : shown.map((t) => t.id)))}
                      className="min-h-11"
                    >
                      {chosen.length === shown.length ? '全部不選' : `全選 ${shown.length} 件`}
                    </button>
                  )}
                  <button type="button" onClick={() => setSelected(selected ? null : new Set())} className="min-h-11">
                    {selected ? '取消選取' : '選取多件'}
                  </button>
                </div>
                {selected ? (
                  <SelectList tasks={visible} selected={selected} onToggle={toggle} />
                ) : (
                  <TaskList tasks={visible} sortable={view !== 'done' && sort === 'manual'} onOpen={open} />
                )}
                {more}
                {selected && <BatchBar tasks={chosen} today={today} onDone={() => setSelected(null)} />}
              </>
            ) : (
              <p className="mt-6 text-muted">{views[view].length === 0 ? EMPTY[view] : '沒有符合的待辦。'}</p>
            )}
          </div>
        </>
      )}

      <TaskDrawer openId={openId} onClose={close} />
    </div>
  );
}
