import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { byDay, monthWeeks, moveMilestoneTo, moveTaskTo, weekLoad } from '@/core/services/calendar';
import { notesIn, saveDailyNote } from '@/core/services/dailyNotes';
import { captureIdea } from '@/core/services/ideas';
import { openMilestones } from '@/core/services/milestones';
import { addGoal, planningWeek, rememberPlanned, weekToPlan } from '@/core/services/plan';
import { addTask, setTaskDone } from '@/core/services/tasks';
import { loadAll, useDailyNotes, useGoals, useIdeas, useProjects, useTasks } from '@/core/store';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T10:00:00') }); // 週一
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const open = (path: string) => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const tasks = () => useTasks.getState().items;
const W53 = '2026-W53';

describe('每日一行', () => {
  const notes = () => useDailyNotes.getState().items;
  it('一天一則，依期間整理，清空後不列出', async () => {
    await saveDailyNote('2026-12-28', '');
    expect(notes()).toHaveLength(0);
    await saveDailyNote('2027-01-01', '元旦');
    await saveDailyNote('2026-12-28', '草稿');
    await saveDailyNote('2026-12-28', '交了報價');
    expect(notesIn(notes(), 'week', W53).map((n) => n.text)).toEqual(['交了報價', '元旦']);
    expect(notesIn(notes(), 'year', '2026').map((n) => n.text)).toEqual(['交了報價']);
    await saveDailyNote('2026-12-28', '');
    expect(notesIn(notes(), 'month', '2026-12')).toEqual([]);
  });
  it('在今日頁寫，回顧與搜尋都看得到', async () => {
    open('/');
    fireEvent.change(screen.getByLabelText(/^每日一行/), { target: { value: '和客戶談定方向' } });
    await waitFor(() => expect(notes()[0]).toMatchObject({ id: 'day_2026-12-28', text: '和客戶談定方向' }));
    cleanup();
    open(`/plan?week=${W53}`);
    expect(screen.getByText('這一週寫了 1 則每日一行')).toBeTruthy();
    expect(screen.getByRole('link', { name: /和客戶談定方向/ }).getAttribute('href')).toBe('#/calendar?day=2026-12-28');
    cleanup();
    open('/search');
    fireEvent.change(screen.getByLabelText('搜尋所有內容'), { target: { value: '談定' } });
    await waitFor(() => expect(screen.getByRole('link', { name: /談定方向/ })).toBeTruthy());
  });
});

describe('月曆', () => {
  it('補滿前後月份的整週', () => {
    expect(monthWeeks('2026-12')).toEqual(['2026-W49', '2026-W50', '2026-W51', '2026-W52', W53]);
    expect(monthWeeks('2027-02')).toHaveLength(4); // 剛好從週一開始的 28 天
    expect(monthWeeks('2027-01')[0]).toBe(W53);
  });
  it('計算每週件數，同一件不重複算，完成的不算', async () => {
    await addTask({ title: 'a', dueDate: '2026-12-30', plannedWeek: W53 });
    await addTask({ title: 'b', dueDate: '2027-01-05', plannedWeek: W53 });
    await setTaskDone((await addTask({ title: 'c', dueDate: '2026-12-30' })).id, true);
    const load = weekLoad(tasks());
    expect([load(W53), load('2027-W01'), load('2027-W02')]).toEqual([2, 1, 0]);
    expect(byDay(tasks(), [])('2026-12-30').tasks.map((t) => t.title)).toEqual(['a', 'c']);
  });
  it('改日期可以復原，排在同一週的跟著移動，每月重複改用新的日期', async () => {
    const task = await addTask({
      title: '房租', dueDate: '2026-12-31', plannedWeek: W53, repeat: { every: 'month', interval: 1, day: 31 },
    });
    const undo = await moveTaskTo(task, '2027-01-05');
    expect(tasks()[0]).toMatchObject({ dueDate: '2027-01-05', plannedWeek: '2027-W01', repeat: { day: null } });
    await undo();
    expect(tasks()[0]).toMatchObject({ dueDate: '2026-12-31', plannedWeek: W53, repeat: { day: 31 } });
    const other = await addTask({ title: '另排', dueDate: '2027-01-05', plannedWeek: W53 });
    await moveTaskTo(other, '2027-01-06');
    expect(tasks()[1]!.plannedWeek).toBe(W53);
  });
  it('移動里程碑時保留專案的其他修改', async () => {
    const m = (id: string) => ({ id, title: id, dueDate: '2026-12-30', done: false });
    const project = await useProjects.getState().add({ title: '官網', status: 'active', milestones: [m('m1'), m('m2')] });
    const undo = await moveMilestoneTo(openMilestones([project])[0]!, '2027-01-02');
    await useProjects.getState().update(project.id, { title: '改名' });
    await undo();
    expect(useProjects.getState().items[0]).toMatchObject({ title: '改名', milestones: [{ dueDate: '2026-12-30' }, { dueDate: '2026-12-30' }] });
  });
  it('手機：點日期看當天內容，並直接新增到那一天', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
    await addTask({ title: '交報價', dueDate: '2026-12-30' });
    open('/calendar');
    expect(screen.queryByText('交報價')).toBeNull();
    click('12 月 30 日 週三，1 件待辦');
    expect(await screen.findByText('交報價')).toBeTruthy();
    expect(screen.queryByLabelText('每日一行')).toBeNull(); // 還沒到的日子不用寫
    fireEvent.change(screen.getByLabelText('新增這一天的待辦'), { target: { value: '對稿' } });
    click('新增');
    await waitFor(() => expect(tasks()[1]).toMatchObject({ title: '對稿', dueDate: '2026-12-30' }));
    click('後一月');
    expect(await screen.findByRole('heading', { name: '1 月 1 日 週五' })).toBeTruthy();
  });
  it('桌面：格子列出項目，太多時收合；不正確的日期改用今天', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    for (const n of [1, 2, 3, 4, 5]) await addTask({ title: `事${n}`, dueDate: '2026-12-30' });
    open('/calendar?day=2026-02-31');
    expect(screen.getByRole('heading', { name: '12 月 28 日 週一' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '事3' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '事4' })).toBeNull();
    expect(screen.getByText('還有 2 項')).toBeTruthy();
    expect(screen.getByRole('link', { name: '第 53 週，共 5 件，打開週計畫' })).toBeTruthy();
  });
});

describe('每週規劃', () => {
  it('週日規劃下一週；有目標或走完就不再提醒', async () => {
    expect(planningWeek('2026-12-28')).toBe(W53);
    expect(planningWeek('2027-01-03')).toBe('2027-W01');
    const goals = () => useGoals.getState().items;
    expect(weekToPlan(goals(), '2027-01-03')).toBe('2027-W01');
    expect(weekToPlan(goals(), '2026-12-29')).toBeNull();
    rememberPlanned('2027-W01');
    expect(weekToPlan(goals(), '2027-01-04')).toBeNull();
    expect(weekToPlan(goals(), '2026-12-28')).toBe(W53);
    await addGoal('出貨', 'week', W53);
    expect(weekToPlan(goals(), '2026-12-28')).toBeNull();
  });

  it('從今日頁開始，走完四個步驟', async () => {
    await addTask({ title: '上週的', plannedWeek: '2026-W52' });
    await addTask({ title: '不急的', plannedWeek: '2026-W51' });
    await addTask({ title: '快到期', dueDate: '2026-12-31' });
    await captureIdea('打電話給房東');
    await captureIdea('以後再想');
    open('/');
    fireEvent.click(screen.getByRole('link', { name: '規劃本週' }));

    expect(await screen.findByText('打電話給房東')).toBeTruthy();
    click('本週要做');
    expect(await screen.findByText('以後再想')).toBeTruthy();
    expect(tasks().find((t) => t.title === '打電話給房東')!.plannedWeek).toBe(W53);
    click('先跳過這則');
    expect(screen.getByText(/其餘 1 則先留在收件匣/)).toBeTruthy();
    expect(useIdeas.getState().items.filter((i) => i.status === 'inbox')).toHaveLength(1);

    click('下一步');
    fireEvent.click(await screen.findByRole('button', { name: '把「上週的」移到本週' }));
    fireEvent.click(await screen.findByRole('button', { name: '取消安排「不急的」' }));
    expect(await screen.findByText(/之前安排的都做完了/)).toBeTruthy();

    click('下一步');
    fireEvent.change(await screen.findByLabelText('新目標'), { target: { value: '完成作品集' } });
    click('新增');
    expect(await screen.findByText('完成作品集')).toBeTruthy();

    click('下一步');
    expect(await screen.findByText('有 1 件在這一週結束前到期，還沒排進來')).toBeTruthy();
    click('全部排入');
    await waitFor(() => expect(tasks().find((t) => t.title === '快到期')!.plannedWeek).toBe(W53));
    click('完成規劃');
    expect(await screen.findByText('本週規劃好了：1 個目標、3 件待辦')).toBeTruthy();
    expect(within(screen.getByRole('main')).getByRole('heading', { name: '計畫' })).toBeTruthy();
  });
});
