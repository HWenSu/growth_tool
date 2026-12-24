import { useState } from 'react';
import { setMonth, startOfMonth } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getStreak, useHabitDates } from '@/core/services/habits';
import { useHabits } from '@/core/store';
import type { Habit } from '@/core/types';
import { isoWeekday, shiftDay, toDateKey, WEEKDAY_NAMES } from '@/core/utils/date';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button } from '@/ui/Button';
import { Drawer } from '@/ui/Drawer';
import { TagField } from '@/ui/TagPicker';
import { showToast } from '@/ui/toast';
import { useToday } from '@/ui/useToday';
import { FrequencyField } from './FrequencyField';
import { DayCell } from './HabitWeekList';

/** 依網址上的 ID 開啟習慣詳情；ID 不是習慣時不顯示任何東西 */
export function HabitDrawer({ openId, onClose }: { openId: string | null; onClose: () => void }) {
  const habit = useHabits((s) => s.items.find((h) => h.id === openId));
  if (!habit) return null;
  return (
    <Drawer title="習慣" onClose={onClose}>
      <HabitDetail key={habit.id} habit={habit} onDone={onClose} />
    </Drawer>
  );
}

function HabitDetail({ habit, onDone }: { habit: Habit; onDone: () => void }) {
  const [error, setError] = useState('');
  const { update, remove, restore } = useHabits.getState();
  const save = (patch: Parameters<typeof update>[1]) =>
    update(habit.id, patch).then(() => setError(''), (e: Error) => setError(e.message));

  const act = async (message: string, action: () => Promise<void>, undo: () => Promise<void>) => {
    try {
      await action();
      onDone();
      showToast(message, { label: '復原', run: undo });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <AutoSaveText label="名稱" value={habit.title} onSave={(title) => update(habit.id, { title })} />
      <FrequencyField value={habit.frequency} onChange={(frequency) => save({ frequency })} />
      <History habit={habit} />
      <TagField value={habit.tagIds} onChange={(tagIds) => save({ tagIds })} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div>
        <Button
          onClick={() =>
            act(
              habit.archived ? '已恢復習慣' : '已封存習慣',
              () => update(habit.id, { archived: !habit.archived }),
              () => update(habit.id, { archived: habit.archived }),
            )
          }
        >
          {habit.archived ? '恢復習慣' : '封存習慣'}
        </Button>
        {!habit.archived && <p className="mt-2 text-sm text-muted">暫時不做時可以封存，打卡紀錄會保留。</p>}
        <Button
          variant="danger"
          className="mt-4 -ml-4 block"
          onClick={() => act(`已刪除「${habit.title}」`, () => remove(habit.id), () => restore(habit.id))}
        >
          刪除習慣
        </Button>
      </div>
    </div>
  );
}

/** 連續紀錄與月曆，可以補打更早的卡 */
function History({ habit }: { habit: Habit }) {
  const today = useToday();
  const dates = useHabitDates()(habit.id);
  const streak = getStreak(habit.frequency, dates, today);
  const [month, setMonthStart] = useState(() => startOfMonth(new Date()));

  const firstDay = toDateKey(month);
  const prefix = firstDay.slice(0, 7);
  const days = Array.from({ length: 31 }, (_, i) => shiftDay(firstDay, i)).filter((d) => d.startsWith(prefix));
  const shift = (n: number) => setMonthStart(setMonth(month, month.getMonth() + n));
  const nav = 'flex size-11 items-center justify-center text-muted hover:text-text disabled:opacity-40';

  return (
    <section>
      <h3 className="text-sm">打卡紀錄</h3>
      <p className="mt-1 text-sm text-muted">
        目前連續 {streak.current} {streak.unit}，最長 {streak.longest} {streak.unit}，累計 {dates.size} 次
      </p>
      <div className="mt-2 rounded-lg border border-line p-1">
        <div className="flex items-center justify-between">
          <button type="button" aria-label="上個月" onClick={() => shift(-1)} className={nav}>
            <ChevronLeft size={18} aria-hidden />
          </button>
          <p className="tabular-nums" aria-live="polite">
            {month.getFullYear()} 年 {month.getMonth() + 1} 月
          </p>
          <button type="button" aria-label="下個月" disabled={prefix >= today.slice(0, 7)} onClick={() => shift(1)} className={nav}>
            <ChevronRight size={18} aria-hidden />
          </button>
        </div>
        <div className="grid grid-cols-7">
          {WEEKDAY_NAMES.map((name) => (
            <span key={name} aria-hidden className="py-1 text-center text-xs text-muted">{name}</span>
          ))}
          {days.map((date, i) => (
            <div key={date} style={i === 0 ? { gridColumnStart: isoWeekday(date) } : undefined} className="grid">
              <DayCell habit={habit} date={date} done={dates.has(date)} today={today} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
