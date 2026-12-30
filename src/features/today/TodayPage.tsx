import type { ReactNode } from 'react';
import { format, parseISO } from 'date-fns';
import { ChevronRight, Search } from 'lucide-react';
import { Link } from 'react-router';
import { dueCards } from '@/core/services/cards';
import { formatDuration, sessionsOn, totalSeconds } from '@/core/services/focus';
import { useHabitDates } from '@/core/services/habits';
import { upcomingMilestones } from '@/core/services/milestones';
import { goalPercent, weekToPlan } from '@/core/services/plan';
import { quoteOfDay } from '@/core/services/quotes';
import { reviewPath, reviewToWrite } from '@/core/services/reviewNotes';
import { todayHabits, todayTasks } from '@/core/services/today';
import { useCards, useFocusSessions, useGoals, useHabits, useIdeas, useProjects, useQuotes, useReviews, useTasks } from '@/core/store';
import { isActive, useTimer } from '@/core/timer/timer';
import type { Task } from '@/core/types';
import { describeWeek, isoWeekday, WEEKDAY_NAMES, weekOf } from '@/core/utils/date';
import { HabitDrawer } from '@/ui/habit/HabitDrawer';
import { DayLine } from '@/ui/DayLine';
import { MilestoneList } from '@/ui/MilestoneList';
import { SyncButton } from '@/ui/SyncButton';
import { TaskDrawer } from '@/ui/task/TaskDrawer';
import { TaskList } from '@/ui/task/TaskList';
import { TaskQuickAdd } from '@/ui/task/TaskQuickAdd';
import { useOpenItem } from '@/ui/useOpenItem';
import { useToday } from '@/ui/useToday';
import { Revisit } from './Revisit';
import { HabitChecklist } from './HabitChecklist';

const GROUP_LIMIT = 5;

export function TodayPage() {
  const today = useToday();
  const week = weekOf(today);
  const tasks = useTasks((s) => s.items);
  const allHabits = useHabits((s) => s.items);
  const datesOf = useHabitDates();
  const inbox = useIdeas((s) => s.items.filter((i) => i.status === 'inbox').length);
  const cardsDue = dueCards(useCards((s) => s.items), today).length;
  const milestones = upcomingMilestones(useProjects((s) => s.items), today);
  // 還沒有任何完成紀錄時，沒有東西可以回顧
  const reviews = useReviews((s) => s.items);
  const review = tasks.some((t) => t.status === 'done') ? reviewToWrite(reviews, today) : null;
  const goals = useGoals((s) => s.items);
  const planWeek = tasks.length > 0 ? weekToPlan(goals, today) : null;
  const { openId, open, close } = useOpenItem();

  const { focus, week: later, done } = todayTasks(tasks, today);
  const habits = todayHabits(allHabits, datesOf, today);
  const habitsDone = habits.filter((h) => datesOf(h.id).has(today)).length;

  return (
    <div className="max-w-5xl">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold">今日</h1>
          <p className="mt-1 text-muted">
            {format(parseISO(today), 'M 月 d 日')} 週{WEEKDAY_NAMES[isoWeekday(today) - 1]}
          </p>
        </div>
        <div className="-mt-1 -mr-2 flex items-center">
          <SyncButton />
          {/* 桌面版側邊欄已經有搜尋 */}
          <Link to="/search" aria-label="搜尋" className="flex size-11 items-center justify-center text-muted md:hidden">
            <Search size={22} aria-hidden />
          </Link>
        </div>
      </div>

      <DailyQuote today={today} />

      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Section title="待辦" to="/tasks" more="全部待辦">
          <TaskQuickAdd label="新增今天的待辦" variant="secondary" defaults={{ dueDate: today, plannedWeek: week }} />
          {focus.length > 0 ? (
            <div className="mt-4">
              <TaskList tasks={focus} sortable={false} onOpen={open} />
            </div>
          ) : (
            <p className="mt-4 text-muted">
              {done.length > 0 ? '今天該做的都完成了。' : '今天沒有到期或進行中的待辦。'}
            </p>
          )}
          <TaskGroup title="本週還有" tasks={later} to="/plan" onOpen={open} />
          <TaskGroup title="今天已完成" tasks={done} to="/tasks" onOpen={open} />
          <div className="mt-8">
            <DayLine key={today} date={today} label="每日一行：今天有什麼值得記下來？" />
          </div>
        </Section>

        <div className="space-y-10">
          <Section title={habits.length > 0 ? `習慣 ${habitsDone}/${habits.length}` : '習慣'} to="/habits" more="全部習慣">
            {habits.length > 0 ? (
              <HabitChecklist habits={habits} today={today} onOpen={open} />
            ) : (
              <p className="text-muted">
                {allHabits.some((h) => !h.archived) ? '今天沒有排定的習慣。' : '還沒有習慣，先從一個小的開始。'}
              </p>
            )}
          </Section>
          <FocusSummary today={today} />
          {milestones.length > 0 && (
            <Section title="近期里程碑" to="/projects" more="全部專案">
              <MilestoneList milestones={milestones} />
            </Section>
          )}
          <WeekGoals week={week} tasks={tasks} />
          <div className="space-y-3 empty:hidden">
            {planWeek && <Reminder to={`/plan/setup?week=${planWeek}`}>規劃{describeWeek(planWeek)}</Reminder>}
            {cardsDue > 0 && <Reminder to="/cards?review=1">有 {cardsDue} 張語言卡片要複習</Reminder>}
            {review && (
              <Reminder to={reviewPath(review)}>
                寫下{/^\d/.test(review.label) ? ' ' : ''}{review.label}的回顧
              </Reminder>
            )}
            {inbox > 0 && <Reminder to="/inbox">收件匣有 {inbox} 則待整理</Reminder>}
          </div>
          <Revisit today={today} />
        </div>
      </div>

      <TaskDrawer openId={openId} onClose={close} />
      <HabitDrawer openId={openId} onClose={close} />
    </div>
  );
}

function DailyQuote({ today }: { today: string }) {
  const quote = quoteOfDay(useQuotes((s) => s.items), today);
  if (!quote) return null;
  return (
    <Link to={`/quotes?open=${quote.id}`} state={{ canGoBack: true }} className="mt-4 block max-w-2xl border-l-2 border-line-strong py-1 pl-4">
      <span className="sr-only">今日金句：</span>
      <span className="line-clamp-3 leading-relaxed break-words whitespace-pre-line">{quote.text}</span>
      {quote.source && <span className="mt-1 block truncate text-sm text-muted">{quote.source}</span>}
    </Link>
  );
}

function Section({ title, to, more, children }: { title: string; to: string; more: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex min-h-11 items-center justify-between">
        <h2 className="text-lg font-semibold tabular-nums">{title}</h2>
        <Link to={to} className="flex min-h-11 items-center text-sm text-accent">{more}</Link>
      </div>
      {children}
    </section>
  );
}

/** 次要的待辦清單，太長時只列前幾件 */
function TaskGroup({ title, tasks, to, onOpen }: { title: string; tasks: Task[]; to: string; onOpen: (id: string) => void }) {
  if (tasks.length === 0) return null;
  const hidden = tasks.length - GROUP_LIMIT;
  return (
    <div className="mt-6">
      <h3 className="mb-2 text-sm text-muted">{title} {tasks.length} 件</h3>
      <TaskList tasks={tasks.slice(0, GROUP_LIMIT)} sortable={false} onOpen={onOpen} />
      {hidden > 0 && (
        <Link to={to} className="mt-1 inline-flex min-h-11 items-center text-sm text-accent">
          查看其餘 {hidden} 件
        </Link>
      )}
    </div>
  );
}

function FocusSummary({ today }: { today: string }) {
  const sessions = sessionsOn(useFocusSessions((s) => s.items), today);
  const active = useTimer((s) => isActive(s.timer));
  return (
    <Section title="專注" to="/focus" more={active ? '回到計時' : '開始專注'}>
      <p className={sessions.length > 0 ? '' : 'text-muted'}>
        {sessions.length > 0 ? `今天已專注 ${formatDuration(totalSeconds(sessions))}` : '今天還沒有專注紀錄。'}
      </p>
    </Section>
  );
}

function WeekGoals({ week, tasks }: { week: string; tasks: Task[] }) {
  const goals = useGoals((s) => s.items)
    .filter((g) => g.period === 'week' && g.periodKey === week && g.status !== 'dropped')
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    <Section title="本週目標" to="/plan" more="本週計畫">
      {goals.length === 0 ? (
        <p className="text-muted">這週還沒有設定目標。</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {goals.map((goal) => {
            const percent = goalPercent(goal, tasks);
            return (
              <li key={goal.id}>
                <Link to={`/plan?open=${goal.id}`} state={{ canGoBack: true }} className="flex min-h-12 items-center gap-3 px-4 py-2">
                  <span className="min-w-0 flex-1 break-words">{goal.title}</span>
                  <span className="shrink-0 text-sm text-muted tabular-nums">
                    {goal.status === 'done' ? '已達成' : percent !== null && `${percent}%`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function Reminder({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="flex min-h-12 items-center justify-between rounded-xl border border-line bg-surface px-4">
      <span>{children}</span>
      <ChevronRight size={18} aria-hidden className="shrink-0 text-muted" />
    </Link>
  );
}
