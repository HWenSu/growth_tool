import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { convertIdea } from '@/core/services/ideas';
import { milestonesInWeek } from '@/core/services/milestones';
import { addGoal, goalsOf, isWeekKey, leftoverBefore, planningWeek, rememberPlanned } from '@/core/services/plan';
import { findReview } from '@/core/services/reviewNotes';
import { setTaskDone, sortTasks } from '@/core/services/tasks';
import { useGoals, useIdeas, useProjects, useReviews, useTasks } from '@/core/store';
import type { Idea, Task } from '@/core/types';
import { describeWeek, formatWeekRange, shiftWeek, weekDates } from '@/core/utils/date';
import { Button } from '@/ui/Button';
import { Drawer } from '@/ui/Drawer';
import { EstimateTotal } from '@/ui/EstimateTotal';
import { MilestoneList } from '@/ui/MilestoneList';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { Segmented } from '@/ui/Segmented';
import { TaskDrawer } from '@/ui/task/TaskDrawer';
import { TaskList } from '@/ui/task/TaskList';
import { TaskMeta } from '@/ui/task/TaskMeta';
import { TaskQuickAdd } from '@/ui/task/TaskQuickAdd';
import { showToast } from '@/ui/toast';
import { useOpenItem } from '@/ui/useOpenItem';
import { useToday } from '@/ui/useToday';
import { Backlog, move } from './Backlog';
import { GoalDetail } from './GoalDetail';
import { GoalRow } from './GoalRow';

const STEPS = [
  { value: '1' as const, label: '收件匣', title: '先清空收件匣' },
  { value: '2' as const, label: '沒做完', title: '處理之前沒做完的' },
  { value: '3' as const, label: '目標', title: '訂出這一週的目標' },
  { value: '4' as const, label: '待辦', title: '把待辦排進這一週' },
];
type Step = (typeof STEPS)[number]['value'];

/** 每週規劃：四個步驟，每一步的變更都會立刻儲存，隨時可以離開 */
export function WeeklySetup() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const today = useToday();
  const requested = params.get('week') ?? '';
  const week = isWeekKey(requested) ? requested : planningWeek(today);
  const current = STEPS.find((s) => s.value === params.get('step')) ?? STEPS[0]!;
  const index = STEPS.indexOf(current);
  const goTo = (step: Step) => setParams({ week, step });

  const tasks = useTasks((s) => s.items);
  const goals = useGoals((s) => s.items);
  const inbox = useIdeas((s) => s.items).filter((i) => i.status === 'inbox');
  const leftover = leftoverBefore(tasks, week);
  const weekGoals = goalsOf(goals, 'week', week);
  const planned = sortTasks(tasks.filter((t) => t.plannedWeek === week && t.status !== 'done'), 'manual');
  const counts: Record<Step, number> = { 1: inbox.length, 2: leftover.length, 3: weekGoals.length, 4: planned.length };

  const { openId, open, close } = useOpenItem();
  const openedGoal = goals.find((g) => g.id === openId);

  // 換步驟時回到最上面，螢幕閱讀器也會唸出新的標題
  const heading = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(current.value);
  useEffect(() => {
    if (shownStep.current === current.value) return;
    shownStep.current = current.value;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [current.value]);

  const finish = () => {
    rememberPlanned(week);
    void navigate(`/plan?week=${week}`);
    showToast(`${describeWeek(week)}規劃好了：${weekGoals.length} 個目標、${planned.length} 件待辦`);
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">規劃{describeWeek(week)}</h1>
      <p className="mt-1 text-muted tabular-nums">{formatWeekRange(week)}</p>
      <div className="mt-4">
        <Segmented label="步驟" options={STEPS.map((s) => ({ ...s, count: counts[s.value] }))} value={current.value} onChange={goTo} />
      </div>

      <section className="mt-6">
        <p className="text-sm text-muted">第 {index + 1} 步，共 {STEPS.length} 步</p>
        <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none">{current.title}</h2>
        {current.value === '1' && <InboxStep ideas={inbox} week={week} />}
        {current.value === '2' && <LeftoverStep tasks={leftover} week={week} onOpen={open} />}
        {current.value === '3' && (
          <>
            <GoalContext week={week} />
            {weekGoals.length === 0 ? (
              <p className="mt-4 text-muted">寫一到三個就好，做得完比寫得多重要。</p>
            ) : (
              <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
                {weekGoals.map((goal) => <GoalRow key={goal.id} goal={goal} goals={goals} tasks={tasks} onOpen={() => open(goal.id)} />)}
              </ul>
            )}
            <div className="mt-4">
              <QuickAddForm label="新目標" variant="secondary" onAdd={(title) => addGoal(title, 'week', week)} />
            </div>
          </>
        )}
        {current.value === '4' && <ScheduleStep week={week} planned={planned} tasks={tasks} onOpen={open} />}
      </section>

      <div className="mt-10 flex flex-wrap gap-3 border-t border-line pt-4">
        {index < STEPS.length - 1 ? (
          <Button variant="primary" onClick={() => goTo(STEPS[index + 1]!.value)}>下一步</Button>
        ) : (
          <Button variant="primary" onClick={finish}>完成規劃</Button>
        )}
        {index > 0 && <Button onClick={() => goTo(STEPS[index - 1]!.value)}>上一步</Button>}
      </div>

      <TaskDrawer openId={openId} onClose={close} />
      {openedGoal && (
        <Drawer title="週目標" onClose={close}>
          <GoalDetail key={openedGoal.id} goal={openedGoal} onDone={close} />
        </Drawer>
      )}
    </div>
  );
}

const listClass = 'mt-4 divide-y divide-line rounded-xl border border-line bg-surface';

/** 一次只看一則，決定完自動換下一則 */
function InboxStep({ ideas, week }: { ideas: Idea[]; week: string }) {
  const [later, setLater] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const { update } = useIdeas.getState();
  const oldestFirst = [...ideas].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const idea = oldestFirst.find((i) => !later.includes(i.id));

  if (ideas.length === 0) return <p className="mt-4 text-muted">收件匣已經清空，直接到下一步。</p>;
  if (!idea) {
    return (
      <p className="mt-4 text-muted">
        其餘 {ideas.length} 則先留在收件匣。
        <button type="button" onClick={() => setLater([])} className="ml-2 min-h-11 text-accent">再看一次</button>
      </p>
    );
  }

  const act = async (message: string, action: () => Promise<() => Promise<void>>) => {
    setBusy(true);
    try {
      showToast(message, { label: '復原', run: await action() });
    } catch (e) {
      showToast((e as Error).message);
    }
    setBusy(false);
  };
  const setStatus = (status: Idea['status'], message: string) =>
    act(message, async () => {
      await update(idea.id, { status });
      return () => update(idea.id, { status: 'inbox' });
    });

  return (
    <>
      <div className="mt-4 rounded-xl border border-line bg-surface p-4">
        <p className="line-clamp-8 break-words whitespace-pre-line">{idea.content}</p>
        <Link to={`/inbox?open=${idea.id}`} state={{ canGoBack: true }} className="mt-2 inline-flex min-h-11 items-center text-sm text-accent">
          編輯或存成其他類型
        </Link>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Button disabled={busy} onClick={() => act(`已轉成待辦，排在${describeWeek(week)}`, () => convertIdea(idea.id, 'task', week))}>
          {describeWeek(week)}要做
        </Button>
        <Button disabled={busy} onClick={() => act('已轉成待辦', () => convertIdea(idea.id, 'task'))}>以後再做</Button>
        <Button disabled={busy} onClick={() => setStatus('kept', '已保留為靈感')}>保留為靈感</Button>
        <Button disabled={busy} onClick={() => setStatus('archived', '已封存')}>封存</Button>
      </div>
      <button type="button" onClick={() => setLater([...later, idea.id])} className="mt-2 min-h-11 text-sm text-accent">先跳過這則</button>
    </>
  );
}

function LeftoverStep({ tasks, week, onOpen }: { tasks: Task[]; week: string; onOpen: (id: string) => void }) {
  if (tasks.length === 0) return <p className="mt-4 text-muted">之前安排的都做完了，直接到下一步。</p>;
  const name = describeWeek(week);
  const finish = (task: Task) =>
    setTaskDone(task.id, true).then(
      () => showToast(`已完成「${task.title}」`, { label: '復原', run: async () => void (await setTaskDone(task.id, false)) }),
      (e: Error) => showToast(e.message),
    );
  return (
    <>
      <p className="mt-1 text-sm text-muted">還要做的移到{name}，不急的取消安排，會回到待辦清單。</p>
      <ul className={listClass}>
        {sortTasks(tasks, 'due').map((task) => (
          <li key={task.id} className="px-4 pt-3 pb-1">
            <button type="button" onClick={() => onOpen(task.id)} className="block w-full text-left">
              <span className="block break-words">{task.title}</span>
              <TaskMeta task={task} />
            </button>
            <span className="flex flex-wrap gap-x-5 text-sm text-accent">
              <button type="button" aria-label={`把「${task.title}」移到${name}`} onClick={() => move([task], week, `已移到${name}`)} className="min-h-11">移到{name}</button>
              <button type="button" aria-label={`取消安排「${task.title}」`} onClick={() => move([task], null, '已取消安排')} className="min-h-11">取消安排</button>
              <button type="button" aria-label={`「${task.title}」已經做完`} onClick={() => finish(task)} className="min-h-11">已經做完</button>
            </span>
          </li>
        ))}
      </ul>
      {tasks.length > 1 && (
        <Button className="mt-3" onClick={() => move(tasks, week, `已把 ${tasks.length} 件移到${name}`)}>全部移到{name}</Button>
      )}
    </>
  );
}

/** 訂目標時的參考：上週想調整的事與這個月的目標 */
function GoalContext({ week }: { week: string }) {
  const next = findReview(useReviews((s) => s.items), 'week', shiftWeek(week, -1))?.next;
  const months = [...new Set(weekDates(week).map((d) => d.slice(0, 7)))];
  const monthGoals = useGoals((s) => s.items).filter((g) => g.period === 'month' && months.includes(g.periodKey) && g.status === 'active');
  if (!next && monthGoals.length === 0) return null;
  return (
    <div className="mt-4 space-y-3 rounded-xl border border-line bg-surface p-4">
      {next && (
        <div>
          <p className="text-sm text-muted">上一週想調整的事</p>
          <p className="mt-1 break-words whitespace-pre-line">{next}</p>
        </div>
      )}
      {monthGoals.length > 0 && (
        <div>
          <p className="text-sm text-muted">這個月的目標</p>
          <ul className="mt-1 space-y-1">{monthGoals.map((g) => <li key={g.id} className="break-words">{g.title}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

function ScheduleStep({ week, planned, tasks, onOpen }: { week: string; planned: Task[]; tasks: Task[]; onOpen: (id: string) => void }) {
  const milestones = milestonesInWeek(useProjects((s) => s.items), week).filter((m) => !m.done);
  // 這一週就到期、但還沒排進來的最容易漏掉
  const last = weekDates(week)[6]!;
  const due = tasks.filter((t) => t.status !== 'done' && t.plannedWeek === null && t.dueDate !== null && t.dueDate <= last);
  return (
    <>
      {milestones.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 text-sm text-muted">這一週的里程碑</h3>
          <MilestoneList milestones={milestones} />
        </div>
      )}
      {due.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-line-strong bg-surface p-4">
          <p className="min-w-0 flex-1 basis-48">有 {due.length} 件在這一週結束前到期，還沒排進來</p>
          <Button onClick={() => move(due, week, `已排入 ${due.length} 件`)}>全部排入</Button>
        </div>
      )}
      <div className="mt-4">
        <TaskQuickAdd label="新增到這一週" variant="secondary" defaults={{ plannedWeek: week }} />
      </div>
      {planned.length > 0 ? (
        <div className="mt-4">
          <EstimateTotal tasks={planned} />
          <div className="mt-2"><TaskList tasks={planned} sortable onOpen={onOpen} /></div>
        </div>
      ) : (
        <p className="mt-4 text-muted">這一週還沒有安排待辦。從下面挑幾件，或直接新增。</p>
      )}
      <Backlog week={week} tasks={tasks} onOpen={onOpen} />
    </>
  );
}
