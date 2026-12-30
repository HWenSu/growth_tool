import { useState } from 'react';
import { Link } from 'react-router';
import { addProject, PROJECT_STATUSES, projectProgress, projectStatusLabel } from '@/core/services/projects';
import { useProjects, useTags, useTasks } from '@/core/store';
import type { Project } from '@/core/types';
import { htmlToText } from '@/core/utils/text';
import { Drawer } from '@/ui/Drawer';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { Segmented } from '@/ui/Segmented';
import { useOpenItem } from '@/ui/useOpenItem';
import { useMediaQuery } from '@/ui/useMediaQuery';
import { ProjectBoard } from './ProjectBoard';
import { ProjectMeta } from './ProjectCard';
import { ProjectDetail } from './ProjectDetail';
import { useProjectView } from './viewSetting';

const rank = (status: Project['status']) => PROJECT_STATUSES.findIndex((s) => s.value === status);

export function ProjectsPage() {
  const projects = useProjects((s) => s.items);
  const progress = projectProgress(useTasks((s) => s.items));
  const tags = useTags((s) => s.items);
  const [status, setStatus] = useState<'all' | Project['status']>('all');
  const { view } = useProjectView();
  // 手機放不下五欄，一律用清單，狀態在詳情裡更改
  const wide = useMediaQuery('(min-width: 768px)');
  const board = wide && view === 'board';
  const inStatus = board || status === 'all' ? projects : projects.filter((p) => p.status === status);
  const { filtered, bar } = useListFilter(inStatus, tags, (p) =>
    [p.title, htmlToText(p.noteHtml), ...p.milestones.map((m) => m.title)].join('\n'),
  );
  const { openId, open, close } = useOpenItem();
  const opened = projects.find((p) => p.id === openId);
  const sorted = [...filtered].sort((a, b) => rank(a.status) - rank(b.status) || a.sortOrder - b.sortOrder);

  return (
    <div className={board ? 'max-w-6xl' : 'max-w-2xl'}>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">專案</h1>
        {wide && (
          <Segmented
            label="檢視方式"
            options={[{ value: 'board' as const, label: '看板' }, { value: 'list' as const, label: '清單' }]}
            value={view}
            onChange={(next) => useProjectView.setState({ view: next })}
          />
        )}
      </div>
      <div className="mt-6 max-w-2xl">
        <QuickAddForm
          label="新專案名稱"
          onAdd={async (title) => {
            await addProject({ title });
            setStatus('all'); // 確保看得到剛新增的專案
          }}
        />
        <Link to="/projects/templates" className="mt-1 inline-flex min-h-11 items-center text-sm text-accent">從範本建立</Link>
      </div>

      {projects.length === 0 ? (
        <p className="mt-8 text-muted">還沒有專案。需要好幾個步驟才能完成的事，就適合建成專案。</p>
      ) : (
        <>
          {!board && (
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
          )}
          <div className={board ? 'mt-4 max-w-2xl' : 'mt-2'}>
            <FilterBar label="搜尋專案" {...bar} />
          </div>
          {board ? (
            <div className="mt-4">
              <ProjectBoard projects={filtered} progress={progress} onOpen={open} />
            </div>
          ) : sorted.length === 0 ? (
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
                    <ProjectMeta project={project} progress={progress.get(project.id)} />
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
