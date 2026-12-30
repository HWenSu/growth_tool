import { Link } from 'react-router';
import { remainingTime, spentByTask } from '@/core/services/estimates';
import { formatDuration, totalSeconds } from '@/core/services/focus';
import { useFocusSessions } from '@/core/store';
import type { Task } from '@/core/types';
import { TimeBar } from '@/ui/TimeBar';

/** 專案的預估、已花與還需要的時間。還沒有任何數字時不顯示 */
export function ProjectTime({ projectId, tasks }: { projectId: string; tasks: Task[] }) {
  const sessions = useFocusSessions((s) => s.items);
  const spent = spentByTask(sessions);
  const total = totalSeconds(sessions.filter((s) => s.projectId === projectId));
  const estimate = tasks.reduce((sum, t) => sum + (t.estimateMinutes ?? 0) * 60, 0);
  if (total === 0 && estimate === 0) return null;
  const remaining = remainingTime(tasks, spent);
  const rows = tasks
    .filter((t) => t.estimateMinutes || spent.has(t.id))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const stats = [
    { label: '預估', value: estimate > 0 ? formatDuration(estimate) : '還沒預估' },
    { label: '已花', value: formatDuration(total) },
    ...(remaining.estimated > 0 ? [{ label: '還需要', value: formatDuration(remaining.seconds) }] : []),
  ];

  return (
    <section>
      <h3 className="text-sm">時數</h3>
      <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-2">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-sm text-muted">{s.label}</dt>
            <dd className="font-semibold break-keep">{s.value}</dd>
          </div>
        ))}
      </dl>
      {estimate > 0 && remaining.missing > 0 && <p className="mt-2 text-sm text-muted">有 {remaining.missing} 件未完成的待辦還沒預估，沒有算進去。</p>}
      {rows.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-sm text-accent">各待辦的時數</summary>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {rows.map((t) => (
              <li key={t.id}>
                <Link to={`/tasks?open=${t.id}`} state={{ canGoBack: true }} className="block min-h-11 px-3 py-2.5">
                  <span className="block break-words">{t.title}</span>
                  {t.estimateMinutes ? (
                    <TimeBar spent={spent.get(t.id) ?? 0} estimate={t.estimateMinutes * 60} />
                  ) : (
                    <span className="mt-1 block text-sm text-muted">已花 {formatDuration(spent.get(t.id)!)}，沒有預估</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
