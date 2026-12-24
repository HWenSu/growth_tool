import { useNavigate, useSearchParams } from 'react-router';
import { isPeriodKey } from '@/core/services/review';
import { Segmented } from '@/ui/Segmented';
import { useToday } from '@/ui/useToday';
import { PeriodPlan } from './PeriodPlan';
import { WeekPlan } from './WeekPlan';

const VIEWS = [
  { value: 'week' as const, label: '週' },
  { value: 'month' as const, label: '月' },
  { value: 'year' as const, label: '年' },
];

/** 看哪一段期間記在網址：?week=、?month=、?year=，沒有寫就是本週 */
export function PlanPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const today = useToday();
  const view = params.has('year') ? 'year' : params.has('month') ? 'month' : 'week';
  const defaults = { month: today.slice(0, 7), year: today.slice(0, 4) };
  const requested = view === 'week' ? '' : (params.get(view) ?? '');

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">計畫</h1>
      <div className="mt-4">
        <Segmented
          label="期間"
          options={VIEWS}
          value={view}
          onChange={(next) => navigate(next === 'week' ? '/plan' : `/plan?${next}=${defaults[next]}`, { replace: true })}
        />
      </div>
      {view === 'week' ? (
        <WeekPlan />
      ) : (
        <PeriodPlan period={view} periodKey={isPeriodKey(view, requested) ? requested : defaults[view]} current={defaults[view]} />
      )}
    </div>
  );
}
