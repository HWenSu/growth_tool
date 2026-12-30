import { Link, useSearchParams } from 'react-router';
import { milestonesInWeek } from '@/core/services/milestones';
import { addGoal, goalsOf, isWeekKey, leftoverBefore, unfinishedIn } from '@/core/services/plan';
import { sortTasks } from '@/core/services/tasks';
import { useGoals, useHabits, useProjects, useTasks } from '@/core/store';
import type { Task } from '@/core/types';
import { describeWeek, formatWeekRange, shiftWeek, weekOf } from '@/core/utils/date';
import { Button } from '@/ui/Button';
import { Drawer } from '@/ui/Drawer';
import { EstimateTotal } from '@/ui/EstimateTotal';
import { HabitDrawer } from '@/ui/habit/HabitDrawer';
import { HabitWeekList } from '@/ui/habit/HabitWeekList';
import { MilestoneList } from '@/ui/MilestoneList';
import { PeriodNav } from '@/ui/PeriodNav';
import { Progress } from '@/ui/Progress';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { TaskDrawer } from '@/ui/task/TaskDrawer';
import { TaskList } from '@/ui/task/TaskList';
import { TaskQuickAdd } from '@/ui/task/TaskQuickAdd';
import { useOpenItem } from '@/ui/useOpenItem';
import { useToday } from '@/ui/useToday';
import { Backlog, move } from './Backlog';
import { GoalDetail } from './GoalDetail';
import { GoalRow } from './GoalRow';
import { ReviewNote } from './ReviewNote';

export function WeekPlan() {
  const [params, setParams] = useSearchParams();
  const current = weekOf(useToday());
  const requested = params.get('week') ?? '';
  const week = isWeekKey(requested) ? requested : current;
  const goTo = (next: string) => setParams(next === current ? {} : { week: next }, { replace: true });

  const goals = useGoals((s) => s.items);
  const tasks = useTasks((s) => s.items);
  const weekGoals = goalsOf(goals, 'week', week);
  const habits = useHabits((s) => s.items)
    .filter((h) => !h.archived)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const milestones = milestonesInWeek(useProjects((s) => s.items), week);
  const weekTasks = sortTasks(tasks.filter((t) => t.plannedWeek === week), 'manual');
  const open = weekTasks.filter((t) => t.status !== 'done');
  const done = weekTasks.filter((t) => t.status === 'done');

  const { openId, open: openItem, close } = useOpenItem();
  const openedGoal = goals.find((g) => g.id === openId);

  return (
    <>
      <PeriodNav
        title={describeWeek(week)}
        subtitle={formatWeekRange(week)}
        unit="週"
        isCurrent={week === current}
        onShift={(step) => goTo(shiftWeek(week, step))}
        onReset={() => goTo(current)}
      />
      {week >= current && (
        <Link
          to={`/plan/setup?week=${week}`}
          className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-line-strong px-4 font-medium hover:bg-raised"
        >
          一步一步規劃{describeWeek(week)}
        </Link>
      )}
      {weekTasks.length > 0 && <Progress done={done.length} total={weekTasks.length} />}

      <CarryOver week={week} current={current} tasks={tasks} />

      <section className="mt-8">
        <h2 className="text-lg font-semibold">目標</h2>
        {weekGoals.length === 0 ? (
          <p className="mt-2 text-muted">這一週最想完成什麼？先寫一到三個就好。</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
            {weekGoals.map((goal) => (
              <GoalRow key={goal.id} goal={goal} goals={goals} tasks={tasks} onOpen={() => openItem(goal.id)} />
            ))}
          </ul>
        )}
        <div className="mt-3">
          <QuickAddForm label="新目標" variant="secondary" onAdd={(title) => addGoal(title, 'week', week)} />
        </div>
      </section>

      {milestones.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-lg font-semibold">里程碑</h2>
          <MilestoneList milestones={milestones} />
        </section>
      )}

      <section className="mt-10">
        <h2 className="text-lg font-semibold">待辦</h2>
        <EstimateTotal tasks={open} />
        <div className="mt-3">
          <TaskQuickAdd label="新增到這一週" variant="secondary" defaults={{ plannedWeek: week }} />
        </div>
        {weekTasks.length === 0 && <p className="mt-4 text-muted">這一週還沒有安排待辦。</p>}
        {open.length > 0 && (
          <div className="mt-4">
            <TaskList tasks={open} sortable onOpen={openItem} />
          </div>
        )}
        {week === current && open.length > 0 && (
          <Button
            variant="secondary"
            className="mt-3"
            onClick={() => move(open, shiftWeek(week, 1), `已把 ${open.length} 件移到下週`)}
          >
            未完成的 {open.length} 件移到下週
          </Button>
        )}
        {done.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-2 text-sm text-muted">已完成</h3>
            <TaskList tasks={done} sortable={false} onOpen={openItem} />
          </div>
        )}
      </section>

      {habits.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-lg font-semibold">習慣</h2>
          <HabitWeekList habits={habits} week={week} onOpen={openItem} />
        </section>
      )}

      {week <= current && <ReviewNote key={week} period="week" periodKey={week} />}

      <Backlog week={week} tasks={tasks} onOpen={openItem} />

      <TaskDrawer openId={openId} onClose={close} />
      <HabitDrawer openId={openId} onClose={close} />
      {openedGoal && (
        <Drawer title="週目標" onClose={close}>
          <GoalDetail key={openedGoal.id} goal={openedGoal} onDone={close} />
        </Drawer>
      )}
    </>
  );
}

/** 之前沒做完的待辦：在本週提醒，在過去的週次則提供移到本週 */
function CarryOver({ week, current, tasks }: { week: string; current: string; tasks: Task[] }) {
  if (week > current) return null;
  const leftover = week === current ? leftoverBefore(tasks, current) : unfinishedIn(tasks, week);
  if (leftover.length === 0) return null;
  return (
    <div className="mt-6 rounded-xl border border-line-strong bg-surface p-4">
      <p>
        {week === current ? '之前' : '這一週'}有 {leftover.length} 件沒做完
      </p>
      <p className="mt-1 line-clamp-2 text-sm text-muted">{leftover.map((t) => t.title).join('、')}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <Button onClick={() => move(leftover, current, `已把 ${leftover.length} 件移到本週`)}>移到本週</Button>
        <Button variant="secondary" onClick={() => move(leftover, null, `已取消 ${leftover.length} 件的安排`)}>
          取消安排
        </Button>
      </div>
    </div>
  );
}
