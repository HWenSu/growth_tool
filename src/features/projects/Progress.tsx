/** 完成率。沒有待辦時顯示文字，避免 0% 讓人誤以為進度落後 */
export function Progress({ done, total }: { done: number; total: number }) {
  if (total === 0) return <span className="mt-1 block text-sm text-muted">還沒有待辦</span>;
  const percent = Math.round((done / total) * 100);
  return (
    <span className="mt-2 flex items-center gap-3 text-sm text-muted tabular-nums">
      <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
        <span
          className={`block h-full rounded-full ${done === total ? 'bg-success' : 'bg-accent'}`}
          style={{ width: `${percent}%` }}
        />
      </span>
      <span className="shrink-0">
        {percent}%（{done}/{total}）
      </span>
    </span>
  );
}
