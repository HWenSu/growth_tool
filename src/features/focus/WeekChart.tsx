import { formatDuration } from '@/core/services/focus';
import { WEEKDAY_NAMES } from '@/core/utils/date';
import { BarChart } from '@/ui/BarChart';

/** 本週每日專注時數 */
export function WeekChart({ days, today }: { days: { date: string; seconds: number }[]; today: string }) {
  const bars = days.map((d, i) => ({
    key: d.date,
    label: WEEKDAY_NAMES[i]!,
    name: `週${WEEKDAY_NAMES[i]}${d.date === today ? '（今天）' : ''}`,
    value: d.seconds,
  }));
  return <BarChart label="每日專注時數" bars={bars} format={formatDuration} current={today} />;
}
