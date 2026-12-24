import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { milestonesInWeek } from '@/core/services/milestones';
import { addWeekGoal, leftoverBefore, planTasks, unfinishedIn } from '@/core/services/plan';
import { addTask, sortTasks } from '@/core/services/tasks';
import { useGoals, useHabits, useProjects, useTags, useTasks } from '@/core/store';
import type { Task } from '@/core/types';
import { describeWeek, formatWeekRange, shiftWeek, weekOf } from '@/core/utils/date';
import { Button } from '@/ui/Button';
import { Drawer } from '@/ui/Drawer';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { HabitDrawer } from '@/ui/habit/HabitDrawer';
import { HabitWeekList } from '@/ui/habit/HabitWeekList';
import { MilestoneList } from '@/ui/MilestoneList';
import { Progress } from '@/ui/Progress';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { TaskDrawer } from '@/ui/task/TaskDrawer';
import { TaskList } from '@/ui/task/TaskList';
import { TaskMeta } from '@/ui/task/TaskMeta';
import { showToast } from '@/ui/toast';
import { useOpenItem } from '@/ui/useOpenItem';
import { useToday } from '@/ui/useToday';
import { GoalDetail } from './GoalDetail';
import { GoalRow } from './GoalRow';

const WEEK = /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;

/** 移動待辦並提供復原 */
async function move(tasks: Task[], week: string | null, message: string) {
  try {
    showToast(message, { label: '復原', run: await planTasks(tasks, week) });
  } catch (e) {
    showToast((e as Error).message);
  }
}

export function PlanPage() {
  const [params, setParams] = useSearchParams();
  const current = weekOf(useToday());
  const requested = params.get('week') ?? '';
  const week = WEEK.test(requested) ? requested : current;
  const goTo = (next: string) => setParams(next === current ? {} : { week: next }, { replace: true });

  const goals = useGoals((s) => s.items);
  const tasks = useTasks((s) => s.items);
  const weekGoals = goals
    .filter((g) => g.period === 'week' && g.periodKey === week)
    .sort((a, b) => a.sortOrder - b.sortOrder);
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
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">計畫</h1>

      <div className="mt-4 flex items-center gap-1">
        <WeekButton label="前一週" onClick={() => goTo(shiftWeek(week, -1))} icon={ChevronLeft} />
        <div className="min-w-0 flex-1 text-center sm:flex-none sm:px-3">
          <h2 className="font-semibold">{describeWeek(week)}</h2>
          <p className="text-sm text-muted tabular-nums">{formatWeekRange(week)}</p>
        </div>
        <WeekButton label="後一週" onClick={() => goTo(shiftWeek(week, 1))} icon={ChevronRight} />
        {week !== current && (
          <button type="button" onClick={() => goTo(current)} className="min-h-11 shrink-0 px-3 text-sm text-accent">
            回到本週
          </button>
        )}
      </div>
      {weekTasks.length > 0 && <Progress done={done.length} total={weekTasks.length} />}

      <CarryOver week={week} current={current} tasks={tasks} />

      <section className="mt-8">
        <h2 className="text-lg font-semibold">目標</h2>
        {weekGoals.length === 0 ? (
          <p className="mt-2 text-muted">這一週最想完成什麼？先寫一到三個就好。</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
            {weekGoals.map((goal) => (
              <GoalRow key={goal.id} goal={goal} tasks={tasks} onOpen={() => openItem(goal.id)} />
            ))}
          </ul>
        )}
        <div className="mt-3">
          <QuickAddForm label="新目標" variant="secondary" onAdd={(title) => addWeekGoal(title, week)} />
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
        <div className="mt-3">
          <QuickAddForm label="新增到這一週" variant="secondary" onAdd={(title) => addTask({ title, plannedWeek: week })} />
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

      <Backlog week={week} tasks={tasks} onOpen={openItem} />

      <TaskDrawer openId={openId} onClose={close} />
      <HabitDrawer openId={openId} onClose={close} />
      {openedGoal && (
        <Drawer title="週目標" onClose={close}>
          <GoalDetail key={openedGoal.id} goal={openedGoal} onDone={close} />
        </Drawer>
      )}
    </div>
  );
}

function WeekButton({ label, onClick, icon: Icon }: { label: string; onClick: () => void; icon: typeof ChevronLeft }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-text"
    >
      <Icon size={20} aria-hidden />
    </button>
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

const BACKLOG_COUNT = 8;

/** 還沒排進任何一週的待辦，可以直接挑進來 */
function Backlog({ week, tasks, onOpen }: { week: string; tasks: Task[]; onOpen: (id: string) => void }) {
  const tags = useTags((s) => s.items);
  const [showAll, setShowAll] = useState(false);
  const unplanned = tasks.filter((t) => t.plannedWeek === null && t.status !== 'done');
  const { filtered, bar } = useListFilter(unplanned, tags, (t) => t.title);
  if (unplanned.length === 0) return null;

  const sorted = sortTasks(filtered, 'due');
  const shown = showAll ? sorted : sorted.slice(0, BACKLOG_COUNT);
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold">尚未安排</h2>
      <p className="mt-1 text-sm text-muted">快到期的排在前面</p>
      <div className="mt-3">
        <FilterBar label="搜尋尚未安排的待辦" {...bar} />
      </div>
      {shown.length === 0 ? (
        <p className="mt-4 text-muted">沒有符合的待辦。</p>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
          {shown.map((task) => (
            <li key={task.id} className="flex items-center">
              <button type="button" onClick={() => onOpen(task.id)} className="min-h-12 min-w-0 flex-1 py-3 pl-4 text-left">
                <span className="block break-words">{task.title}</span>
                <TaskMeta task={task} />
              </button>
              <button
                type="button"
                onClick={() => move([task], week, `已排入${describeWeek(week)}`)}
                aria-label={`把「${task.title}」排入${describeWeek(week)}`}
                className="min-h-12 shrink-0 px-4 text-sm text-accent"
              >
                排入
              </button>
            </li>
          ))}
        </ul>
      )}
      {sorted.length > BACKLOG_COUNT && (
        <button type="button" onClick={() => setShowAll(!showAll)} className="mt-2 min-h-11 text-sm text-accent">
          {showAll ? '收合' : `顯示全部 ${sorted.length} 件`}
        </button>
      )}
    </section>
  );
}
