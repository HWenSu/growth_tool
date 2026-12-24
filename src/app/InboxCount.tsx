import { useIdeas } from '@/core/store';

/** 收件匣未整理的數量，沒有時不顯示 */
export function InboxCount() {
  const count = useIdeas((s) => s.items.filter((i) => i.status === 'inbox').length);
  if (count === 0) return null;
  return <span className="text-sm text-muted tabular-nums">{count}</span>;
}
