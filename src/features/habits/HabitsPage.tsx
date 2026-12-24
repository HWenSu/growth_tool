import { useState } from 'react';
import { addHabit } from '@/core/services/habits';
import { useHabits, useTags } from '@/core/store';
import { weekOf } from '@/core/utils/date';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { HabitDrawer } from '@/ui/habit/HabitDrawer';
import { HabitWeekList } from '@/ui/habit/HabitWeekList';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { Segmented } from '@/ui/Segmented';
import { useOpenItem } from '@/ui/useOpenItem';
import { useToday } from '@/ui/useToday';

export function HabitsPage() {
  const habits = useHabits((s) => s.items);
  const tags = useTags((s) => s.items);
  const [view, setView] = useState<'active' | 'archived'>('active');
  const { openId, open, close } = useOpenItem();
  const week = weekOf(useToday());

  const active = habits.filter((h) => !h.archived);
  const archived = habits.filter((h) => h.archived);
  const { filtered, bar } = useListFilter(view === 'active' ? active : archived, tags, (h) => h.title);
  const sorted = [...filtered].sort((a, b) => a.sortOrder - b.sortOrder);

  const add = async (title: string) => {
    const habit = await addHabit(title);
    setView('active');
    open(habit.id); // 接著設定頻率
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">習慣</h1>
      <div className="mt-6">
        <QuickAddForm label="新習慣" onAdd={add} />
      </div>
      {habits.length === 0 ? (
        <p className="mt-8 text-muted">還沒有習慣。從很小的開始，例如「睡前讀 5 頁書」。</p>
      ) : (
        <>
          {archived.length > 0 && (
            <div className="mt-4">
              <Segmented
                label="習慣範圍"
                options={[
                  { value: 'active' as const, label: '進行中', count: active.length },
                  { value: 'archived' as const, label: '已封存', count: archived.length },
                ]}
                value={view}
                onChange={setView}
              />
            </div>
          )}
          <div className="mt-4">
            <FilterBar label="搜尋習慣" {...bar} />
          </div>
          <div className="mt-4">
            {sorted.length > 0 ? (
              <HabitWeekList habits={sorted} week={week} onOpen={open} />
            ) : (
              <p className="mt-6 text-muted">
                {bar.query || bar.selected.length > 0 ? '沒有符合的習慣。' : view === 'active' ? '目前沒有進行中的習慣。' : '沒有封存的習慣。'}
              </p>
            )}
          </div>
        </>
      )}
      <HabitDrawer openId={openId} onClose={close} />
    </div>
  );
}
