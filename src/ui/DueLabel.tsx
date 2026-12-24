import { describeDue } from '@/core/utils/date';

const COLORS = { overdue: 'text-danger', today: 'text-warning', later: 'text-muted' };

/** 還沒完成的項目的到期說明，例：逾期 2 天、今天、12/31 */
export function DueLabel({ dueDate }: { dueDate: string }) {
  const { label, state } = describeDue(dueDate);
  return <span className={`shrink-0 text-sm ${COLORS[state]}`}>{label}</span>;
}
