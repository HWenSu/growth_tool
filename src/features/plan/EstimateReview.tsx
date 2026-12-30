import { Link } from 'react-router';
import { compareDone, describeRatio, spentByTask, summarize } from '@/core/services/estimates';
import { formatDuration } from '@/core/services/focus';
import { inPeriod } from '@/core/services/review';
import { useFocusSessions, useTasks } from '@/core/store';
import { toDateKey } from '@/core/utils/date';
import { TimeBar } from '@/ui/TimeBar';

const LIMIT = 5;

/** 這段期間完成的待辦，預估和實際差多少 */
export function EstimateReview({ periodKey }: { periodKey: string }) {
  const list = compareDone(useTasks((s) => s.items), spentByTask(useFocusSessions((s) => s.items)))
    .filter(({ task }) => task.completedAt && inPeriod(toDateKey(new Date(task.completedAt)), periodKey));
  if (list.length === 0) return null;
  const { count, estimate, spent, ratio } = summarize(list);
  const over = list
    .filter((c) => c.spent - c.estimate >= 15 * 60)
    .sort((a, b) => b.spent - b.estimate - (a.spent - a.estimate))
    .slice(0, LIMIT);
  return (
    <section className="mt-10">
      <h2 className="mb-3 text-lg font-semibold">預估與實際</h2>
      <p>實際時間{describeRatio(ratio)}</p>
      <p className="mt-1 text-sm text-muted">
        {count} 件有預估的待辦，預估共 {formatDuration(estimate)}，實際 {formatDuration(spent)}。
      </p>
      {over.length > 0 && (
        <>
          <h3 className="mt-4 text-sm">超過最多的</h3>
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface">
            {over.map((c) => (
              <li key={c.task.id}>
                <Link to={`/tasks?open=${c.task.id}`} state={{ canGoBack: true }} className="block min-h-12 px-4 py-3">
                  <span className="block break-words">{c.task.title}</span>
                  <TimeBar spent={c.spent} estimate={c.estimate} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
