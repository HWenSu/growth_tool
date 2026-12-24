import { Flag } from 'lucide-react';
import { nextMilestone } from '@/core/services/milestones';
import type { Project } from '@/core/types';
import { DueLabel } from '@/ui/DueLabel';
import { Progress } from '@/ui/Progress';
import { TagLabels } from '@/ui/TagLabels';

/** 專案名稱下方的資訊，看板與清單共用 */
export function ProjectMeta({ project, progress }: { project: Project; progress?: { done: number; total: number } }) {
  const next = project.status === 'done' ? undefined : nextMilestone(project);
  return (
    <>
      <Progress {...(progress ?? { done: 0, total: 0 })} />
      {next && (
        <span className="mt-1 flex items-start gap-2 text-sm text-muted">
          <Flag size={14} role="img" aria-label="下一個里程碑" className="mt-1 shrink-0" />
          <span className="flex min-w-0 flex-wrap gap-x-2">
            <span className="line-clamp-2 min-w-0 break-words">{next.title}</span>
            {next.dueDate && <DueLabel dueDate={next.dueDate} />}
          </span>
        </span>
      )}
      <span className="mt-1 flex flex-wrap gap-x-3 empty:hidden">
        <TagLabels tagIds={project.tagIds} />
      </span>
    </>
  );
}
