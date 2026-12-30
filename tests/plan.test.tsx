import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { addGoal, goalPercent, moveGoalToNextWeek } from '@/core/services/plan';
import { addTask, setTaskDone } from '@/core/services/tasks';
import { loadAll, useGoals, useTasks } from '@/core/store';
import { describeWeek, formatWeekRange, shiftWeek, toWeekKey } from '@/core/utils/date';
import { hideToast } from '@/ui/toast';

beforeEach(async () => {
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never; // 新版瀏覽器會回傳 Promise
});
afterEach(cleanup);

const week = toWeekKey();
const next = shiftWeek(week, 1);
const last = shiftWeek(week, -1);
const open = (path = '/plan') => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const task = (title: string) => useTasks.getState().items.find((t) => t.title === title)!;
const goal = () => useGoals.getState().items[0]!;

it('週次計算：跨年、範圍與說法', () => {
  expect(shiftWeek('2026-W53', 1)).toBe('2027-W01');
  expect(shiftWeek('2027-W01', -1)).toBe('2026-W53');
  expect(formatWeekRange('2026-W52')).toBe('12/21 – 12/27');
  expect(formatWeekRange('2026-W53')).toBe('12/28 – 1/3');
  const now = new Date(2026, 11, 31);
  expect(describeWeek('2026-W53', now)).toBe('本週');
  expect(describeWeek('2027-W01', now)).toBe('下週');
  expect(describeWeek('2026-W10', now)).toBe('2026 年第 10 週');
});

it('目標進度：關鍵成果優先，否則看待辦', async () => {
  const g = await addGoal('讀書', 'week', week);
  const tasks = () => useTasks.getState().items;
  expect(goalPercent(goal(), tasks())).toBeNull();
  const a = await addTask({ title: 'A', goalId: g.id });
  await addTask({ title: 'B', goalId: g.id });
  await setTaskDone(a.id, true);
  expect(goalPercent(goal(), tasks())).toBe(50);
  await useGoals.getState().update(g.id, {
    keyResults: [
      { id: '1', title: '章', current: 9, target: 3, unit: '' }, // 超過不會破 100%
      { id: '2', title: '頁', current: 0, target: 10, unit: '' },
    ],
  });
  expect(goalPercent(goal(), tasks())).toBe(50);
});

it('在本週新增與勾選，進度立即更新', async () => {
  open();
  fireEvent.change(screen.getByLabelText('新增到這一週'), { target: { value: '寫文案' } });
  fireEvent.submit(screen.getByLabelText('新增到這一週').closest('form')!);
  fireEvent.click(await screen.findByLabelText('完成「寫文案」'));
  await screen.findByText(/100%（1\/1）/);
  expect(task('寫文案').plannedWeek).toBe(week);
});

it('從尚未安排挑進本週，並可復原', async () => {
  await addTask({ title: '挑我' });
  open();
  fireEvent.click(button(/把「挑我」排入本週/));
  await waitFor(() => expect(task('挑我').plannedWeek).toBe(week));
  fireEvent.click(await screen.findByRole('button', { name: '復原' }));
  await waitFor(() => expect(task('挑我').plannedWeek).toBeNull());
});

it('未完成移到下週，已完成留在本週；復原回到各自原本的週次', async () => {
  await addTask({ title: '沒做完', plannedWeek: week });
  const d = await addTask({ title: '做完了', plannedWeek: week });
  await setTaskDone(d.id, true);
  open();
  fireEvent.click(button('未完成的 1 件移到下週'));
  await waitFor(() => expect(task('沒做完').plannedWeek).toBe(next));
  expect(task('做完了').plannedWeek).toBe(week);
  await screen.findByRole('button', { name: '復原' });
  cleanup();
  hideToast();

  await addTask({ title: '上週的', plannedWeek: last });
  await addTask({ title: '更早的', plannedWeek: shiftWeek(week, -3) });
  open();
  expect(screen.getByText('之前有 2 件沒做完')).toBeTruthy();
  fireEvent.click(button('移到本週'));
  await waitFor(() => expect(task('更早的').plannedWeek).toBe(week));
  fireEvent.click(await screen.findByRole('button', { name: '復原' }));
  await waitFor(() => expect(task('更早的').plannedWeek).toBe(shiftWeek(week, -3)));
  expect(task('上週的').plannedWeek).toBe(last);
});

it('切換週次；網址亂填時回到本週', () => {
  open('/plan?week=2026-W99');
  expect(screen.getByRole('heading', { name: '本週' })).toBeTruthy();
  fireEvent.click(button('後一週'));
  expect(screen.getByRole('heading', { name: '下週' })).toBeTruthy();
  fireEvent.click(button('回到本週'));
  expect(screen.getByRole('heading', { name: '本週' })).toBeTruthy();
});

it('目標延到下一週時，未完成的待辦一起移動', async () => {
  const g = await addGoal('目標', 'week', week);
  await addTask({ title: '未完成', goalId: g.id, plannedWeek: week });
  await addTask({ title: '其他', plannedWeek: week });
  const undo = await moveGoalToNextWeek(goal());
  expect(goal().periodKey).toBe(next);
  expect(task('未完成').plannedWeek).toBe(next);
  expect(task('其他').plannedWeek).toBe(week);
  await undo();
  expect(goal().periodKey).toBe(week);
  expect(task('未完成').plannedWeek).toBe(week);
});

it('關鍵成果：新增、更新數字、忽略無效輸入', async () => {
  const g = await addGoal('讀書', 'week', week);
  open(`/plan?open=${g.id}`);
  const drawer = within(screen.getByRole('dialog'));
  const fill = (label: string, value: string) => fireEvent.change(drawer.getByLabelText(label), { target: { value } });
  const submit = () => fireEvent.submit(drawer.getByLabelText('成果名稱').closest('form')!);
  fill('成果名稱', '閱讀');
  fill('目標數字', '0');
  submit();
  expect(drawer.getByRole('alert').textContent).toContain('大於 0');
  fill('目標數字', '4');
  fill('單位', '章');
  submit();
  const current = await drawer.findByLabelText('閱讀 目前');
  fireEvent.change(current, { target: { value: '3' } });
  await waitFor(() => expect(goal().keyResults[0]).toMatchObject({ current: 3, target: 4, unit: '章' }));
  fireEvent.change(current, { target: { value: 'abc' } });
  fireEvent.change(current, { target: { value: '' } });
  expect(goal().keyResults[0]!.current).toBe(3);
});
