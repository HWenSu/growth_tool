import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { addBook, setBookStatus } from '@/core/services/books';
import { addCourse, setCourseStatus } from '@/core/services/courses';
import { addGoal, goalPercent, parentOptions } from '@/core/services/plan';
import { addProject } from '@/core/services/projects';
import { completedTasks, describePeriod, habitResult, isPeriodKey, shiftPeriod, slotsOf, sumBySlot, sumIn } from '@/core/services/review';
import { addTask, setTaskDone } from '@/core/services/tasks';
import { loadAll, useCourses, useFocusSessions, useGoals, useProjects, useTasks } from '@/core/store';
import { courseSchema, habitSchema, projectSchema, type Habit } from '@/core/types';

const TODAY = '2026-12-24'; // 週四，W52
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24, 8) });
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const open = (path: string) => {
  window.location.hash = `#${path}`;
  render(<App />);
};

it('期間：前後切換跨年、天數與格式檢查', () => {
  expect(shiftPeriod('2026-12', 1)).toBe('2027-01');
  expect(shiftPeriod('2026-01', -1)).toBe('2025-12');
  expect(shiftPeriod('2026', -1)).toBe('2025');
  expect(describePeriod('2026-02')).toBe('2026 年 2 月');
  expect(slotsOf('2028-02')).toHaveLength(29);
  expect(slotsOf('2026').map((s) => s.key).slice(-1)).toEqual(['2026-12']);
  expect(isPeriodKey('month', '2026-13')).toBe(false);
  expect(sumBySlot(slotsOf('2026'), [{ date: '2026-02-01', value: 2 }, { date: '2026-02-28', value: 3 }, { date: '2025-02-01', value: 9 }]).slice(0, 3)).toEqual([0, 5, 0]);
});

it('待辦依當地日期計算完成日；改回未完成就不算', async () => {
  const t = await addTask({ title: 'A' });
  await setTaskDone(t.id, true);
  expect(completedTasks(useTasks.getState().items)).toEqual([{ date: TODAY, value: 1 }]);
  await setTaskDone(t.id, false);
  expect(sumIn(completedTasks(useTasks.getState().items), '2026')).toBe(0);
});

it('習慣的應做次數：從建立日算到今天，今天還沒做先不算', () => {
  const habit = (frequency: Habit['frequency'], archived = false) =>
    habitSchema.parse({ id: 'h', title: 'h', frequency, archived, createdAt: new Date(2026, 11, 14, 9).toISOString(), updatedAt: '2026-12-14T00:00:00.000Z' });
  const daily = habit({ type: 'daily' });
  expect(habitResult(daily, new Set(['2026-12-15']), '2026-12', TODAY)).toEqual({ done: 1, total: 10 }); // 14–23 日
  expect(habitResult(daily, new Set([TODAY]), '2026-12', TODAY)).toEqual({ done: 1, total: 11 });
  expect(habitResult(daily, new Set(['2026-12-10']), '2026-12', TODAY).total).toBe(14); // 補打建立日之前的
  expect(habitResult(daily, new Set(), '2026-11', TODAY)).toEqual({ done: 0, total: 0 });
  expect(habitResult(daily, new Set(['2026-12-15']), '2026', TODAY)).toEqual({ done: 1, total: 10 });
  expect(habitResult(habit({ type: 'weekdays', days: [1] }), new Set(), '2026-12', TODAY).total).toBe(2);
  expect(habitResult(habit({ type: 'timesPerWeek', times: 3 }), new Set(), '2026-12', TODAY).total).toBe(4);
  expect(habitResult(habit({ type: 'daily' }, true), new Set(['2026-12-15']), '2026-12', TODAY)).toEqual({ done: 1, total: null });
});

it('舊資料沒有完成日期也讀得進來', () => {
  const base = { id: 'x', title: 'x', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
  expect(courseSchema.parse({ ...base, status: 'done' }).finishedOn).toBeNull();
  expect(projectSchema.parse({ ...base, milestones: [{ id: 'm', title: 'm', dueDate: null, done: true }] }).milestones[0]!.doneOn).toBeNull();
});

it('勾選里程碑與學完課程會記下日期', async () => {
  const p = await addProject({ title: 'P' });
  await useProjects.getState().update(p.id, { milestones: [{ id: 'm', title: '上線', dueDate: null, done: false, doneOn: null }] });
  open(`/projects?open=${p.id}`);
  fireEvent.click(screen.getByLabelText('達成「上線」'));
  await waitFor(() => expect(useProjects.getState().items[0]!.milestones[0]).toMatchObject({ done: true, doneOn: TODAY }));
  fireEvent.click(screen.getByLabelText('達成「上線」'));
  await waitFor(() => expect(useProjects.getState().items[0]!.milestones[0]).toMatchObject({ done: false, doneOn: null }));
  const c = await addCourse('C');
  await setCourseStatus(c.id, 'done');
  expect(useCourses.getState().items[0]!.finishedOn).toBe(TODAY);
});

it('月回顧與年回顧列出這段期間的成果', async () => {
  await setTaskDone((await addTask({ title: 'A' })).id, true);
  await useFocusSessions.getState().add({ startedAt: new Date(2026, 11, 20, 9).toISOString(), endedAt: new Date(2026, 11, 20, 10).toISOString(), focusedSeconds: 3600, result: 'completed' });
  await setBookStatus((await addBook('原子習慣')).id, 'done');
  open('/plan?month=2026-12');
  expect(screen.getByRole('heading', { name: '2026 年 12 月' })).toBeTruthy();
  expect(screen.getByRole('button', { name: '12 月 24 日（週四） 1 件' })).toBeTruthy();
  const focus = within(screen.getByRole('group', { name: '每日專注時間' }));
  fireEvent.click(focus.getByRole('button', { name: '12 月 20 日（週日） 1 小時' }));
  expect(screen.getByText(/12 月 20 日（週日）\s1 小時/)).toBeTruthy();
  expect(screen.getByRole('link', { name: /原子習慣.*12\/24/ })).toBeTruthy();
  expect(screen.queryByText('學完的課程')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: '後一月' }));
  expect(screen.getByText(/時間還沒到/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '年' }));
  expect(screen.getByRole('heading', { name: '2026 年' })).toBeTruthy();
  expect(screen.getByRole('button', { name: '12 月 1 件' })).toBeTruthy();
});

it('圖表用方向鍵移動，只佔一個 Tab 停留點', async () => {
  await setTaskDone((await addTask({ title: 'A' })).id, true);
  open('/plan?month=2026-12');
  const chart = screen.getByRole('group', { name: '每日完成待辦' });
  const stops = () => within(chart).getAllByRole('button').filter((b) => b.tabIndex === 0);
  expect(stops()).toHaveLength(1);
  stops()[0]!.focus();
  fireEvent.keyDown(stops()[0]!, { key: 'ArrowLeft' });
  await waitFor(() => expect(document.activeElement!.getAttribute('aria-label')).toBe('12 月 23 日（週三） 0 件'));
  expect(stops()).toHaveLength(1);
});

it('年、月、週目標可以往下關聯，進度由下層目標計算', async () => {
  const year = await addGoal('換工作', 'year', '2026');
  const other = await addGoal('去年的', 'year', '2025');
  const month = await addGoal('完成作品集', 'month', '2026-12');
  const week = await addGoal('首頁', 'week', '2026-W52');
  const crossing = await addGoal('跨月', 'week', '2026-W49'); // 11/30–12/6
  const goals = () => useGoals.getState().items;
  expect(parentOptions(month, goals()).map((g) => g.id)).toEqual([year.id]);
  expect(parentOptions(week, goals()).map((g) => g.id)).toEqual([month.id]);
  expect(parentOptions(crossing, goals()).map((g) => g.id)).toEqual([month.id]);
  expect(parentOptions(year, goals())).toEqual([]);
  expect(other.period).toBe('year');

  open(`/plan?week=2026-W52&open=${week.id}`);
  fireEvent.change(screen.getByLabelText('屬於哪個月目標'), { target: { value: month.id } });
  await waitFor(() => expect(goals().find((g) => g.id === week.id)!.parentId).toBe(month.id));
  await useGoals.getState().update(week.id, { status: 'done' });
  expect(goalPercent(month, [], goals())).toBe(100);
  cleanup();

  open(`/plan?month=2026-12&open=${month.id}`);
  const drawer = within(screen.getByRole('dialog'));
  expect(drawer.getByRole('link', { name: /首頁/ }).getAttribute('href')).toContain(`/plan?week=2026-W52&open=${week.id}`);
  expect(drawer.queryByRole('button', { name: '延到下一週' })).toBeNull();
  fireEvent.change(drawer.getByLabelText('新待辦'), { target: { value: '寫文案' } });
  fireEvent.submit(drawer.getByLabelText('新待辦').closest('form')!);
  await waitFor(() => expect(useTasks.getState().items[0]).toMatchObject({ goalId: month.id, plannedWeek: null }));
});
