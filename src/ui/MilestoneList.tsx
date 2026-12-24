import { Flag } from 'lucide-react';
import { Link } from 'react-router';
import type { ProjectMilestone } from '@/core/services/milestones';
import { DueLabel } from './DueLabel';

/** 跨專案的里程碑，點了打開所屬專案 */
export function MilestoneList({ milestones }: { milestones: ProjectMilestone[] }) {
  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
      {milestones.map((m) => (
        <li key={m.id}>
          <Link to={`/projects?open=${m.project.id}`} state={{ canGoBack: true }} className="flex min-h-12 items-start gap-3 px-4 py-3">
            <Flag size={16} aria-hidden className="mt-1 shrink-0 text-muted" />
            <span className="min-w-0 flex-1">
              <span className={`block break-words ${m.done ? 'text-muted line-through' : ''}`}>{m.title}</span>
              <span className="block truncate text-sm text-muted">{m.project.title}</span>
            </span>
            {m.done ? <span className="shrink-0 text-sm text-success">已達成</span> : <DueLabel dueDate={m.dueDate!} />}
          </Link>
        </li>
      ))}
    </ul>
  );
}
