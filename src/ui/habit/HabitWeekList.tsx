import { Check } from 'lucide-react';
import { countInWeek, describeFrequency, getStreak, isScheduled, setHabitDone, useHabitDates } from '@/core/services/habits';
import type { Habit } from '@/core/types';
import { describeWeek, WEEKDAY_NAMES, weekDates } from '@/core/utils/date';
import { TagLabels } from '@/ui/TagLabels';
import { showToast } from '@/ui/toast';
import { useToday } from '@/ui/useToday';

interface Props {
  habits: Habit[];
  week: string;
  onOpen: (id: string) => void;
}

/** 一週的打卡表。過去的日子可以補打卡，未來的日子不能點 */
export function HabitWeekList({ habits, week, onOpen }: Props) {
  const today = useToday();
  const datesOf = useHabitDates();
  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
      {habits.map((habit) => (
        <HabitRow key={habit.id} habit={habit} dates={datesOf(habit.id)} week={week} today={today} onOpen={() => onOpen(habit.id)} />
      ))}
    </ul>
  );
}

interface RowProps {
  habit: Habit;
  dates: ReadonlySet<string>;
  week: string;
  today: string;
  onOpen: () => void;
}

function HabitRow({ habit, dates, week, today, onOpen }: RowProps) {
  const streak = getStreak(habit.frequency, dates, today);
  const { frequency } = habit;
  return (
    <li className="px-2 pb-2">
      <button type="button" onClick={onOpen} className="block min-h-12 w-full px-2 pt-3 pb-2 text-left">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0 break-words">{habit.title}</span>
          {streak.current > 0 && (
            <span className="shrink-0 text-sm text-success">
              連續 {streak.current} {streak.unit}
            </span>
          )}
        </span>
        <span className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted">
          <span>{describeFrequency(frequency)}</span>
          {frequency.type === 'timesPerWeek' && (
            <span>
              {describeWeek(week)} {countInWeek(dates, week)}/{frequency.times}
            </span>
          )}
          <TagLabels tagIds={habit.tagIds} />
        </span>
      </button>
      <div role="group" aria-label={`${habit.title} 打卡`} className="grid grid-cols-7">
        {weekDates(week).map((date, i) => (
          <DayCell
            key={date}
            habit={habit}
            date={date}
            label={WEEKDAY_NAMES[i]!}
            done={dates.has(date)}
            today={today}
          />
        ))}
      </div>
    </li>
  );
}

interface CellProps {
  habit: Habit;
  date: string;
  /** 格子上方的文字；不傳則顯示在格子裡（月曆用） */
  label?: string;
  done: boolean;
  today: string;
}

/** 一天的打卡格，週檢視與月曆共用 */
export function DayCell({ habit, date, label, done, today }: CellProps) {
  const future = date > today;
  const scheduled = isScheduled(habit.frequency, date);
  const [, month, day] = date.split('-').map(Number);
  const state = done ? '已打卡' : future ? '還沒到' : scheduled ? '未打卡' : '未排定';
  return (
    <button
      type="button"
      disabled={future}
      aria-pressed={done}
      aria-label={`${month}/${day} ${state}`}
      onClick={() => setHabitDone(habit.id, date, !done).catch((e: Error) => showToast(e.message))}
      className="flex min-h-11 flex-col items-center justify-center gap-1 py-1 disabled:opacity-40"
    >
      {label && <span className={`text-xs ${date === today ? 'font-semibold' : 'text-muted'}`}>{label}</span>}
      <span
        className={`flex size-8 items-center justify-center rounded-full border text-sm tabular-nums ${
          done ? 'border-accent bg-accent text-on-accent'
          : scheduled ? 'border-line-strong'
          : 'border-transparent text-muted'
        } ${date === today ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''}`}
      >
        {done && label ? <Check size={16} strokeWidth={3} aria-hidden /> : label ? (scheduled ? '' : '–') : day}
      </span>
    </button>
  );
}
