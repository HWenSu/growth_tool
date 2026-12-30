import { formatDuration } from '@/core/services/focus';

/** 實際時間佔預估的比例；超過時說明超過多少，不只靠顏色 */
export function TimeBar({ spent, estimate }: { spent: number; estimate: number }) {
  const over = spent - estimate;
  return (
    <span className="block text-sm text-muted">
      <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-line">
        <span
          className={`block h-full rounded-full ${over > 0 ? 'bg-warning' : 'bg-accent'}`}
          style={{ width: `${Math.min(100, (spent / estimate) * 100)}%` }}
        />
      </span>
      <span className="mt-1 block">
        已花 {formatDuration(spent)}，預估 {formatDuration(estimate)}
        {over >= 60 && <span className="text-warning">，超過 {formatDuration(over)}</span>}
      </span>
    </span>
  );
}
