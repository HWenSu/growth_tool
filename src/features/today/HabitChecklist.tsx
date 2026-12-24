import { countInWeek, getStreak, setHabitDone, useHabitDates } from '@/core/services/habits';
import type { Habit } from '@/core/types';
import { weekOf } from '@/core/utils/date';
import { showToast } from '@/ui/toast';

/** 今天的習慣，一點就打卡 */
export function HabitChecklist({ habits, today, onOpen }: { habits: Habit[]; today: string; onOpen: (id: string) => void }) {
  const datesOf = useHabitDates();
  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
      {habits.map((habit) => {
        const dates = datesOf(habit.id);
        const done = dates.has(today);
        const { current, unit } = getStreak(habit.frequency, dates, today);
        const { frequency } = habit;
        return (
          <li key={habit.id} className="flex items-start">
            <label className="ml-2 flex h-12 w-10 shrink-0 cursor-pointer items-center justify-center">
              <input
                type="checkbox"
                checked={done}
                onChange={() => setHabitDone(habit.id, today, !done).catch((e: Error) => showToast(e.message))}
                aria-label={`今天完成「${habit.title}」`}
                className="size-5 accent-accent"
              />
            </label>
            <button type="button" onClick={() => onOpen(habit.id)} className="min-h-12 min-w-0 flex-1 py-3 pr-4 pl-1 text-left">
              <span className={`block break-words ${done ? 'text-muted' : ''}`}>{habit.title}</span>
              <span className="flex flex-wrap gap-x-3 text-sm text-muted empty:hidden">
                {frequency.type === 'timesPerWeek' && <span>本週 {countInWeek(dates, weekOf(today))}/{frequency.times}</span>}
                {current > 0 && <span className="text-success">連續 {current} {unit}</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
