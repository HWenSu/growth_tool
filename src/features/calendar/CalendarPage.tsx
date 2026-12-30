import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  DndContext, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { format, isValid, parseISO } from 'date-fns';
import { Flag } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { byDay, monthWeeks, moveMilestoneTo, moveTaskTo, weekLoad, type CalendarDay } from '@/core/services/calendar';
import type { ProjectMilestone } from '@/core/services/milestones';
import { describePeriod, shiftPeriod } from '@/core/services/review';
import { useProjects, useTasks } from '@/core/store';
import type { Task } from '@/core/types';
import { isoWeekday, WEEKDAY_NAMES, weekDates, weekOf } from '@/core/utils/date';
import { DayLine } from '@/ui/DayLine';
import { MilestoneList } from '@/ui/MilestoneList';
import { PeriodNav } from '@/ui/PeriodNav';
import { TaskDrawer } from '@/ui/task/TaskDrawer';
import { TaskList } from '@/ui/task/TaskList';
import { TaskQuickAdd } from '@/ui/task/TaskQuickAdd';
import { showToast } from '@/ui/toast';
import { useMediaQuery } from '@/ui/useMediaQuery';
import { useOpenItem } from '@/ui/useOpenItem';
import { useToday } from '@/ui/useToday';

const CELL_LIMIT = 3;
const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value));
const describeDay = (date: string) => `${format(parseISO(date), 'M 月 d 日')} 週${WEEKDAY_NAMES[isoWeekday(date) - 1]}`;

type Item = { task: Task } | { milestone: ProjectMilestone };

/** 選取的日期記在網址 ?day=，月份就是那一天所在的月份 */
export function CalendarPage() {
  const [params, setParams] = useSearchParams();
  const today = useToday();
  const requested = params.get('day') ?? '';
  const day = isDay(requested) ? requested : today;
  const month = day.slice(0, 7);
  const tasks = useTasks((s) => s.items);
  const projects = useProjects((s) => s.items);
  const on = useMemo(() => byDay(tasks, projects), [tasks, projects]);
  const load = useMemo(() => weekLoad(tasks), [tasks]);
  const wide = useMediaQuery('(min-width: 768px)');
  const { openId, open, close } = useOpenItem();
  const panel = useRef<HTMLElement>(null);

  const select = (next: string) => setParams(next === today ? {} : { day: next }, { replace: true });
  const pick = (next: string) => {
    select(next);
    // 平板的當天內容在月曆下方，選了之後要看得到
    if (wide) setTimeout(() => panel.current?.scrollIntoView?.({ block: 'nearest' }));
  };
  const showMonth = (next: string) => select(next === today.slice(0, 7) ? today : `${next}-01`);

  return (
    <div className="max-w-7xl">
      <h1 className="text-2xl font-semibold">月曆</h1>
      <PeriodNav
        title={describePeriod(month)}
        subtitle=""
        unit="月"
        isCurrent={month === today.slice(0, 7)}
        onShift={(step) => showMonth(shiftPeriod(month, step))}
        onReset={() => select(today)}
      />
      <div className="mt-3 grid gap-8 xl:grid-cols-[minmax(0,1fr)_18rem]">
        {wide ? (
          <MonthBoard month={month} day={day} today={today} on={on} load={load} onPick={pick} onOpen={open} />
        ) : (
          <MonthDots month={month} day={day} today={today} on={on} onPick={pick} />
        )}
        <DayPanel key={day} ref={panel} day={day} today={today} content={on(day)} load={load(weekOf(day))} onOpen={open} />
      </div>
      <TaskDrawer openId={openId} onClose={close} />
    </div>
  );
}

const dayLabel = (date: string, { milestones, tasks }: CalendarDay) => {
  const open = tasks.filter((t) => t.status !== 'done').length;
  return [describeDay(date), open > 0 && `${open} 件待辦`, milestones.length > 0 && `${milestones.length} 個里程碑`].filter(Boolean).join('，');
};

const Weekdays = () => WEEKDAY_NAMES.map((name) => <span key={name} aria-hidden className="py-1 text-center text-sm text-muted">{name}</span>);

const DayNumber = ({ date, today, selected }: { date: string; today: string; selected: boolean }) => (
  <span
    className={`flex size-7 items-center justify-center rounded-full text-sm tabular-nums ${
      date === today ? 'bg-accent font-semibold text-on-accent' : selected ? 'bg-raised font-semibold' : ''
    }`}
  >
    {Number(date.slice(8))}
  </span>
);

interface MonthProps {
  month: string;
  day: string;
  today: string;
  on: (date: string) => CalendarDay;
  onPick: (date: string) => void;
}

/** 手機：格子只放圓點，內容列在下方 */
function MonthDots({ month, day, today, on, onPick }: MonthProps) {
  return (
    <div className="grid grid-cols-7">
      <Weekdays />
      {monthWeeks(month).flatMap(weekDates).map((date) => {
        const content = on(date);
        const open = content.tasks.filter((t) => t.status !== 'done');
        return (
          <button
            key={date}
            type="button"
            aria-label={dayLabel(date, content)}
            aria-pressed={date === day}
            onClick={() => onPick(date)}
            className={`flex h-13 flex-col items-center gap-0.5 rounded-lg pt-1 ${date === day ? 'bg-surface outline-1 outline-line-strong' : ''} ${
              date.startsWith(month) ? '' : 'text-muted'
            }`}
          >
            <DayNumber date={date} today={today} selected={date === day} />
            <span className="flex h-3 items-center gap-0.5">
              {content.milestones.length > 0 && <Flag size={12} aria-hidden className="text-warning" />}
              {open.slice(0, CELL_LIMIT).map((t) => <span key={t.id} className="size-1.5 rounded-full bg-accent" />)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** 桌面與平板：格子裡直接看到項目，可以拖到別天 */
function MonthBoard({ month, day, today, on, load, onPick, onOpen }: MonthProps & { load: (week: string) => number; onOpen: (id: string) => void }) {
  const [active, setActive] = useState<Item | null>(null);
  // 鍵盤不拖曳：打開待辦或專案就能直接改日期
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  );

  const drop = async ({ active: { data }, over }: DragEndEvent) => {
    setActive(null);
    const item = data.current as Item;
    const date = over && String(over.id);
    if (!date || date === ('task' in item ? item.task : item.milestone).dueDate) return;
    try {
      const undo = 'task' in item ? await moveTaskTo(item.task, date) : await moveMilestoneTo(item.milestone, date);
      const { title } = 'task' in item ? item.task : item.milestone;
      showToast(`已把「${title}」移到 ${format(parseISO(date), 'M/d')}`, { label: '復原', run: undo });
    } catch (e) {
      showToast((e as Error).message);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={({ active: { data } }) => setActive(data.current as Item)}
      onDragCancel={() => setActive(null)}
      onDragEnd={drop}
    >
      <div>
        <div className="grid grid-cols-[3rem_repeat(7,minmax(0,1fr))]">
          <span />
          <Weekdays />
        </div>
        <div className="overflow-hidden rounded-xl border border-line">
          {monthWeeks(month).map((week, i) => (
            <div key={week} className={`grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] ${i > 0 ? 'border-t border-line' : ''}`}>
              <Link
                to={`/plan?week=${week}`}
                aria-label={`第 ${Number(week.slice(6))} 週，共 ${load(week)} 件，打開週計畫`}
                className="flex items-start justify-center pt-2 text-sm text-muted tabular-nums hover:bg-surface hover:text-text"
              >
                {load(week) > 0 && `${load(week)} 件`}
              </Link>
              {weekDates(week).map((date) => (
                <Cell key={date} date={date} today={today} selected={date === day} outside={!date.startsWith(month)} content={on(date)} onPick={onPick} onOpen={onOpen} />
              ))}
            </div>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted">拖曳可以改日期。左側是那一週到期或排入的件數。</p>
      </div>
      <DragOverlay>
        {active && (
          <span className="block truncate rounded border border-accent bg-raised px-1.5 py-1 text-sm shadow-lg">
            {'task' in active ? active.task.title : active.milestone.title}
          </span>
        )}
      </DragOverlay>
    </DndContext>
  );
}

interface CellProps {
  date: string;
  today: string;
  selected: boolean;
  outside: boolean;
  content: CalendarDay;
  onPick: (date: string) => void;
  onOpen: (id: string) => void;
}

function Cell({ date, today, selected, outside, content, onPick, onOpen }: CellProps) {
  const { setNodeRef, isOver } = useDroppable({ id: date });
  const navigate = useNavigate();
  const items: Item[] = [...content.milestones.map((milestone) => ({ milestone })), ...content.tasks.map((task) => ({ task }))];
  // 只多一項時直接顯示，不用再寫「還有 1 項」
  const shown = items.length <= CELL_LIMIT + 1 ? items : items.slice(0, CELL_LIMIT);
  return (
    <div
      ref={setNodeRef}
      className={`relative min-h-32 border-l border-line p-1 ${isOver ? 'bg-raised' : selected ? 'bg-surface' : ''} ${outside ? 'text-muted' : ''}`}
    >
      {/* 整格都能點，項目疊在上面 */}
      <button
        type="button"
        aria-label={dayLabel(date, content)}
        aria-pressed={selected}
        onClick={() => onPick(date)}
        className="absolute inset-0 flex items-start p-1 -outline-offset-2"
      >
        <DayNumber date={date} today={today} selected={selected} />
      </button>
      <ul className="relative mt-8 space-y-1 empty:hidden">
        {shown.map((item) =>
          'task' in item ? (
            <Chip key={item.task.id} id={item.task.id} item={item} disabled={item.task.status === 'done'} onClick={() => onOpen(item.task.id)}>
              <span className={item.task.status === 'done' ? 'text-muted line-through' : date < today ? 'text-danger' : ''}>{item.task.title}</span>
            </Chip>
          ) : (
            <Chip
              key={item.milestone.id}
              id={item.milestone.id}
              item={item}
              onClick={() => navigate(`/projects?open=${item.milestone.project.id}`, { state: { canGoBack: true } })}
            >
              <Flag size={12} role="img" aria-label="里程碑" className="mr-1 inline text-warning" />
              {item.milestone.title}
            </Chip>
          ),
        )}
      </ul>
      {shown.length < items.length && (
        <span aria-hidden className="pointer-events-none relative block px-1.5 pt-1 text-xs text-muted">還有 {items.length - shown.length} 項</span>
      )}
    </div>
  );
}

function Chip({ id, item, disabled, onClick, children }: { id: string; item: Item; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id, data: item, disabled });
  return (
    <li ref={setNodeRef} {...listeners} className={isDragging ? 'opacity-40' : ''}>
      <button
        type="button"
        onClick={onClick}
        title={'task' in item ? item.task.title : `${item.milestone.project.title}：${item.milestone.title}`}
        className={`w-full rounded border border-line bg-raised px-1.5 py-1 text-left text-[13px] leading-snug hover:border-line-strong ${disabled ? '' : 'cursor-grab'}`}
      >
        <span className="line-clamp-2 break-words">{children}</span>
      </button>
    </li>
  );
}

interface PanelProps {
  ref: React.Ref<HTMLElement>;
  day: string;
  today: string;
  content: CalendarDay;
  load: number;
  onOpen: (id: string) => void;
}

function DayPanel({ ref, day, today, content, load, onOpen }: PanelProps) {
  return (
    <section ref={ref} className="scroll-m-6 space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{describeDay(day)}</h2>
        <Link to={`/plan?week=${weekOf(day)}`} className="inline-flex min-h-11 items-center text-sm text-accent">
          {load > 0 ? `這一週共 ${load} 件，看週計畫` : '看這一週的計畫'}
        </Link>
      </div>
      {content.milestones.length > 0 && <MilestoneList milestones={content.milestones} />}
      {content.tasks.length > 0 && <TaskList tasks={content.tasks} sortable={false} onOpen={onOpen} />}
      {content.tasks.length === 0 && content.milestones.length === 0 && <p className="text-muted">這一天沒有到期的事。</p>}
      <TaskQuickAdd label="新增這一天的待辦" variant="secondary" defaults={{ dueDate: day }} />
      {day <= today && <DayLine date={day} label="每日一行" />}
    </section>
  );
}
