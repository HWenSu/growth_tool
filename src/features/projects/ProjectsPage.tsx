import { useState } from 'react';
import { addProject, PROJECT_STATUSES, projectProgress, projectStatusLabel } from '@/core/services/projects';
import { useProjects, useTags, useTasks } from '@/core/store';
import type { Project } from '@/core/types';
import { Drawer } from '@/ui/Drawer';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { Segmented } from '@/ui/Segmented';
import { TagLabels } from '@/ui/TagLabels';
import { useOpenItem } from '@/ui/useOpenItem';
import { Progress } from '@/ui/Progress';
import { ProjectDetail } from './ProjectDetail';

const rank = (status: Project['status']) => PROJECT_STATUSES.findIndex((s) => s.value === status);

export function ProjectsPage() {
  const projects = useProjects((s) => s.items);
  const progress = projectProgress(useTasks((s) => s.items));
  const tags = useTags((s) => s.items);
  const [status, setStatus] = useState<'all' | Project['status']>('all');
  const inStatus = status === 'all' ? projects : projects.filter((p) => p.status === status);
  const { filtered, bar } = useListFilter(inStatus, tags, (p) => p.title);
  const { openId, open, close } = useOpenItem();
  const opened = projects.find((p) => p.id === openId);
  const sorted = [...filtered].sort((a, b) => rank(a.status) - rank(b.status) || a.sortOrder - b.sortOrder);

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">專案</h1>
      <div className="mt-6">
        <QuickAddForm
          label="新專案名稱"
          onAdd={async (title) => {
            await addProject({ title });
            setStatus('all'); // 確保看得到剛新增的專案
          }}
        />
      </div>

      {projects.length === 0 ? (
        <p className="mt-8 text-muted">還沒有專案。需要好幾個步驟才能完成的事，就適合建成專案。</p>
      ) : (
        <>
          <div className="mt-4">
            <Segmented
              label="專案狀態"
              options={[
                { value: 'all' as const, label: '全部', count: projects.length },
                ...PROJECT_STATUSES.map((s) => ({
                  ...s, count: projects.filter((p) => p.status === s.value).length,
                })),
              ]}
              value={status}
              onChange={setStatus}
            />
          </div>
          <div className="mt-2">
            <FilterBar label="搜尋專案" {...bar} />
          </div>
          {sorted.length === 0 ? (
            <p className="mt-6 text-muted">沒有符合的專案。</p>
          ) : (
            <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
              {sorted.map((project) => (
                <li key={project.id}>
                  <button type="button" onClick={() => open(project.id)} className="block w-full px-4 py-3 text-left">
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0 break-words">{project.title}</span>
                      <span className="shrink-0 text-sm text-muted">{projectStatusLabel(project.status)}</span>
                    </span>
                    <Progress {...(progress.get(project.id) ?? { done: 0, total: 0 })} />
                    <span className="mt-1 flex flex-wrap gap-3 empty:hidden">
                      <TagLabels tagIds={project.tagIds} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {opened && (
        <Drawer title="專案" onClose={close}>
          <ProjectDetail key={opened.id} project={opened} onDone={close} />
        </Drawer>
      )}
    </div>
  );
}
