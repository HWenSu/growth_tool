import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { formatDuration } from '@/core/services/focus';
import { useHabitDates } from '@/core/services/habits';
import {
  completedTasks, coursesDoneIn, focusRecords, habitResult, inPeriod, milestonesDoneIn, shiftPeriod, slotsOf, sumBySlot, sumIn,
  type Period,
} from '@/core/services/review';
import { useBooks, useCourses, useFocusSessions, useHabitLogs, useHabits, useProjects, useTasks } from '@/core/store';
import { BarChart } from '@/ui/BarChart';
import { MilestoneList } from '@/ui/MilestoneList';
import { Progress } from '@/ui/Progress';
import { useToday } from '@/ui/useToday';
import { EstimateReview } from './EstimateReview';

const count = (unit: string) => (value: number) => `${value} ${unit}`;

/** 這段期間實際做了什麼。全部由既有紀錄計算，不另外存 */
export function Review({ period, periodKey }: { period: Period; periodKey: string }) {
  const today = useToday();
  const tasks = completedTasks(useTasks((s) => s.items));
  const focus = focusRecords(useFocusSessions((s) => s.items));
  const logs = useHabitLogs((s) => s.items);
  const habits = useHabits((s) => s.items);
  const datesOf = useHabitDates();
  const books = useBooks((s) => s.items).filter((b) => b.status === 'done');
  const courses = useCourses((s) => s.items);
  const projects = useProjects((s) => s.items);

  const stats = (key: string) => ({
    tasks: sumIn(tasks, key),
    focus: sumIn(focus, key),
    // 只算還存在的習慣，和下方清單一致
    habits: logs.filter((l) => inPeriod(l.date, key) && habits.some((h) => h.id === l.habitId)).length,
    books: books.filter((b) => inPeriod(b.finishedOn, key)).length,
    courses: coursesDoneIn(courses, key).length,
    milestones: milestonesDoneIn(projects, key).length,
  });
  const now = stats(periodKey);
  const before = stats(shiftPeriod(periodKey, -1));
  const comparable = Object.values(before).some((n) => n > 0); // 剛開始使用時沒有東西可以比
  const tiles = [
    { label: '完成待辦', key: 'tasks' as const, format: count('件'), always: true },
    { label: '專注時間', key: 'focus' as const, format: formatDuration, always: true },
    { label: '習慣打卡', key: 'habits' as const, format: count('次'), always: true },
    { label: '達成里程碑', key: 'milestones' as const, format: count('個') },
    { label: '讀完的書', key: 'books' as const, format: count('本') },
    { label: '學完的課程', key: 'courses' as const, format: count('門') },
  ].filter((t) => t.always || now[t.key] > 0 || before[t.key] > 0);

  const slots = slotsOf(periodKey);
  const toBars = (values: number[]) => slots.map((s, i) => ({ ...s, value: values[i]! }));
  const taskBars = toBars(sumBySlot(slots, tasks));
  const focusBars = toBars(sumBySlot(slots, focus));
  const current = period === 'month' ? today : today.slice(0, 7);
  const every = period === 'month' ? '每日' : '每月';

  const habitRows = habits
    .map((habit) => ({ habit, ...habitResult(habit, datesOf(habit.id), periodKey, today) }))
    .filter((h) => h.done > 0 || (h.total ?? 0) > 0)
    .sort((a, b) => a.habit.sortOrder - b.habit.sortOrder);
  const finishedBooks = books
    .filter((b) => inPeriod(b.finishedOn, periodKey))
    .sort((a, b) => a.finishedOn!.localeCompare(b.finishedOn!));
  const milestones = milestonesDoneIn(projects, periodKey);
  const finishedCourses = coursesDoneIn(courses, periodKey);

  if (Object.values(now).every((n) => n === 0) && habitRows.length === 0) {
    return (
      <Section title="回顧">
        <p className="text-muted">
          {periodKey > today.slice(0, periodKey.length) ? '時間還沒到，之後的紀錄會整理在這裡。' : '這段期間沒有紀錄。'}
        </p>
      </Section>
    );
  }

  return (
    <>
      <Section title="回顧">
        <dl className={`grid grid-cols-2 gap-3 ${tiles.length === 4 ? '' : 'sm:grid-cols-3'}`}>
          {tiles.map((t) => (
            <div key={t.key} className="rounded-xl border border-line bg-surface p-4">
              <dt className="text-sm text-muted">{t.label}</dt>
              <dd className="mt-1 text-xl font-semibold break-keep">{t.format(now[t.key])}</dd>
              {comparable && (
                <dd className="mt-1 text-sm text-muted">
                  {period === 'month' ? '前一個月' : '前一年'} {t.format(before[t.key])}
                </dd>
              )}
            </div>
          ))}
        </dl>
      </Section>

      {now.tasks > 0 && (
        <Section title={`${every}完成待辦`}>
          <BarChart label={`${every}完成待辦`} bars={taskBars} format={count('件')} current={current} />
        </Section>
      )}
      {now.focus > 0 && (
        <Section title={`${every}專注時間`}>
          <BarChart label={`${every}專注時間`} bars={focusBars} format={formatDuration} current={current} />
        </Section>
      )}
      {now.tasks + now.focus > 0 && (
        <details className="mt-2">
          <summary className="min-h-11 cursor-pointer py-3 text-sm text-accent">以表格查看</summary>
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-line text-left text-muted">
                <th scope="col" className="py-2 font-normal">{period === 'month' ? '日期' : '月份'}</th>
                <th scope="col" className="py-2 text-right font-normal">完成待辦</th>
                <th scope="col" className="py-2 text-right font-normal">專注時間</th>
              </tr>
            </thead>
            <tbody>
              {slots.map((s, i) =>
                taskBars[i]!.value + focusBars[i]!.value > 0 ? (
                  <tr key={s.key} className="border-b border-line">
                    <th scope="row" className="py-2 text-left font-normal">{s.name}</th>
                    <td className="py-2 text-right">{taskBars[i]!.value} 件</td>
                    <td className="py-2 text-right">{formatDuration(focusBars[i]!.value)}</td>
                  </tr>
                ) : null,
              )}
            </tbody>
          </table>
        </details>
      )}

      <EstimateReview periodKey={periodKey} />
      {habitRows.length > 0 && (
        <Section title="習慣">
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {habitRows.map(({ habit, done, total }) => (
              <li key={habit.id}>
                <Link to={`/habits?open=${habit.id}`} state={{ canGoBack: true }} className="block min-h-12 px-4 py-3">
                  <span className="flex justify-between gap-3">
                    <span className="min-w-0 break-words">{habit.title}</span>
                    {!total && <span className="shrink-0 text-sm text-muted">打卡 {done} 次</span>}
                  </span>
                  {/* 做得比排定的多時，仍以 100% 呈現 */}
                  {!!total && <Progress done={Math.min(done, total)} total={total} />}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {milestones.length > 0 && (
        <Section title="達成的里程碑">
          <MilestoneList milestones={milestones} />
        </Section>
      )}
      <Finished title="讀完的書" path="/books" items={finishedBooks} />
      <Finished title="學完的課程" path="/courses" items={finishedCourses} />
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

interface FinishedProps {
  title: string;
  path: string;
  items: { id: string; title: string; finishedOn: string | null }[];
}

function Finished({ title, path, items }: FinishedProps) {
  if (items.length === 0) return null;
  return (
    <Section title={title}>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {items.map((item) => (
          <li key={item.id}>
            <Link to={`${path}?open=${item.id}`} state={{ canGoBack: true }} className="flex min-h-12 items-start justify-between gap-3 px-4 py-3">
              <span className="min-w-0 break-words">{item.title}</span>
              <span className="shrink-0 text-sm text-muted tabular-nums">
                {Number(item.finishedOn!.slice(5, 7))}/{Number(item.finishedOn!.slice(8))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
