import { useSearchParams } from 'react-router';
import { addGoal, goalsOf } from '@/core/services/plan';
import { describePeriod, shiftPeriod, type Period } from '@/core/services/review';
import { useGoals, useTasks } from '@/core/store';
import { Drawer } from '@/ui/Drawer';
import { PeriodNav } from '@/ui/PeriodNav';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { useOpenItem } from '@/ui/useOpenItem';
import { GoalDetail } from './GoalDetail';
import { GoalRow } from './GoalRow';
import { Review } from './Review';
import { ReviewNote } from './ReviewNote';

/** 月計畫與年計畫：上面是目標，下面是回顧 */
export function PeriodPlan({ period, periodKey, current }: { period: Period; periodKey: string; current: string }) {
  const [, setParams] = useSearchParams();
  const goals = useGoals((s) => s.items);
  const tasks = useTasks((s) => s.items);
  const { openId, open, close } = useOpenItem();
  const opened = goals.find((g) => g.id === openId);
  const shown = goalsOf(goals, period, periodKey);
  const unit = period === 'month' ? '月' : '年';
  const goTo = (key: string) => setParams({ [period]: key }, { replace: true });

  return (
    <>
      <PeriodNav
        title={describePeriod(periodKey)}
        subtitle={periodKey === current ? (period === 'month' ? '本月' : '今年') : ''}
        unit={unit}
        isCurrent={periodKey === current}
        onShift={(step) => goTo(shiftPeriod(periodKey, step))}
        onReset={() => goTo(current)}
      />

      <section className="mt-8">
        <h2 className="text-lg font-semibold">目標</h2>
        {shown.length === 0 ? (
          <p className="mt-2 text-muted">
            {period === 'month' ? '這個月最想推進什麼？' : '這一年結束時，想走到哪裡？'}
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
            {shown.map((goal) => (
              <GoalRow key={goal.id} goal={goal} goals={goals} tasks={tasks} onOpen={() => open(goal.id)} />
            ))}
          </ul>
        )}
        <div className="mt-3">
          <QuickAddForm label={period === 'month' ? '新的月目標' : '新的年度目標'} variant="secondary" onAdd={(title) => addGoal(title, period, periodKey)} />
        </div>
      </section>

      <Review key={periodKey} period={period} periodKey={periodKey} />
      {periodKey <= current && <ReviewNote key={`note-${periodKey}`} period={period} periodKey={periodKey} />}

      {opened && (
        <Drawer title={`${unit}目標`} onClose={close}>
          <GoalDetail key={opened.id} goal={opened} onDone={close} />
        </Drawer>
      )}
    </>
  );
}
