import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { addHabit, setHabitDone } from '@/core/services/habits';
import { captureIdea } from '@/core/services/ideas';
import { addGoal } from '@/core/services/plan';
import { addTask, setTaskDone } from '@/core/services/tasks';
import { todayHabits, todayTasks } from '@/core/services/today';
import { loadAll, useHabitLogs, useHabits, useProjects, useTags, useTasks } from '@/core/store';
import { excerpt, highlight } from '@/core/utils/search';
import { useSearchState } from '@/features/search/SearchPage';

const TODAY = '2026-12-24'; // 週四

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24, 8) });
  localStorage.clear();
  await loadAll();
  useSearchState.setState({ query: '', type: 'all', tagIds: [] });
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

describe('今日', () => {
  it('待辦分組：逾期與今天在前，每件只出現一次', async () => {
    await addTask({ title: '明天', dueDate: '2026-12-25', plannedWeek: '2026-W52' });
    await addTask({ title: '今天', dueDate: TODAY, plannedWeek: '2026-W52' });
    await addTask({ title: '逾期', dueDate: '2026-12-20' });
    await addTask({ title: '進行中', status: 'doing' });
    await addTask({ title: '下週', plannedWeek: '2026-W53' });
    await addTask({ title: '沒安排' });
    const done = await addTask({ title: '完成', dueDate: TODAY });
    await setTaskDone(done.id, true);
    await addTask({ title: '昨天完成', status: 'done', completedAt: new Date(2026, 11, 23, 23, 59).toISOString() });
    const g = todayTasks(useTasks.getState().items, TODAY);
    expect(g.focus.map((t) => t.title)).toEqual(['逾期', '今天', '進行中']);
    expect(g.week.map((t) => t.title)).toEqual(['明天']);
    expect(g.done.map((t) => t.title)).toEqual(['完成']);
  });

  it('習慣：只列今天能做的，每週次數達標後不再出現', async () => {
    const { update } = useHabits.getState();
    await addHabit('每天');
    await update((await addHabit('週一')).id, { frequency: { type: 'weekdays', days: [1] } });
    const twice = await addHabit('兩次');
    await update(twice.id, { frequency: { type: 'timesPerWeek', times: 2 } });
    await update((await addHabit('封存')).id, { archived: true });
    const names = (...dates: string[]) =>
      todayHabits(useHabits.getState().items, (id) => new Set(id === twice.id ? dates : []), TODAY).map((h) => h.title);
    expect(names('2026-12-21')).toEqual(['每天', '兩次']);
    expect(names('2026-12-21', '2026-12-22')).toEqual(['每天']);
    expect(names('2026-12-21', TODAY)).toEqual(['每天', '兩次']);
  });

  it('可以新增、完成待辦與打卡', async () => {
    await addHabit('讀書');
    await addGoal('完成作品集', 'week', '2026-W52');
    await captureIdea('一個想法');
    open('/');
    fireEvent.change(screen.getByLabelText('新增今天的待辦'), { target: { value: '寄信' } });
    fireEvent.submit(screen.getByLabelText('新增今天的待辦').closest('form')!);
    fireEvent.click(await screen.findByLabelText('完成「寄信」'));
    await screen.findByText('今天已完成 1 件');
    expect(useTasks.getState().items[0]).toMatchObject({ dueDate: TODAY, plannedWeek: '2026-W52' });
    fireEvent.click(screen.getByLabelText('今天完成「讀書」'));
    await screen.findByText('習慣 1/1');
    expect(useHabitLogs.getState().items[0]!.date).toBe(TODAY);
    expect(screen.getByText('完成作品集')).toBeTruthy();
    expect(screen.getByText('收件匣有 1 則待整理')).toBeTruthy();
  });
});

describe('全域搜尋', () => {
  const type = (q: string) => fireEvent.change(screen.getByLabelText('搜尋所有內容'), { target: { value: q } });
  const titles = () =>
    within(screen.getByRole('main')).queryAllByRole('listitem').map((li) => li.querySelector('.line-clamp-2')!.textContent);

  const seed = async () => {
    const tag = await useTags.getState().add({ name: '設計' });
    await addTask({ title: '買咖啡', noteHtml: '<p>順便問 <strong>Figma</strong> 教學 &amp; 配色</p>', tagIds: [tag.id] });
    await useProjects.getState().add({ title: 'Figma 外掛' });
    await addGoal('學會 figma 變數', 'week', '2026-W51');
    const h = await addHabit('練習 Figma');
    await setHabitDone(h.id, TODAY, true);
    await captureIdea('第一行\n內文提到 figma');
  };

  it('跨模組搜尋，標題符合排前面，內文顯示摘要', async () => {
    await seed();
    open('/search');
    expect(document.activeElement).toBe(screen.getByLabelText('搜尋所有內容'));
    type('ＦＩＧＭＡ');
    expect(titles()).toHaveLength(5);
    type('figma');
    expect(titles().slice(0, 3).sort()).toEqual(['Figma 外掛', '學會 figma 變數', '練習 Figma'].sort());
    expect(titles().slice(3).sort()).toEqual(['第一行', '買咖啡'].sort());
    expect(screen.getByText(/順便問/).textContent).toBe('順便問 Figma 教學 & 配色');
    fireEvent.click(screen.getByRole('button', { name: /^待辦/ }));
    expect(titles()).toEqual(['買咖啡']);
    type('不存在');
    expect(screen.getByText('找不到符合的內容，換個關鍵字試試。')).toBeTruthy();
  });

  it('標籤名稱搜得到，也能用標籤篩選', async () => {
    await seed();
    open('/search');
    type('設計');
    expect(titles()).toEqual(['買咖啡']);
    type('');
    fireEvent.click(screen.getByRole('button', { name: '設計' }));
    expect(titles()).toEqual(['買咖啡']);
  });

  it('打開結果再關閉，會回到原本的搜尋', async () => {
    await seed();
    open('/search');
    type('學會');
    fireEvent.click(within(screen.getByRole('main')).getByRole('link', { name: /學會/ }));
    const dialog = await screen.findByRole('dialog');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('計畫');
    fireEvent.click(within(dialog).getByRole('button', { name: '關閉' }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('搜尋'));
    expect(screen.getByLabelText<HTMLInputElement>('搜尋所有內容').value).toBe('學會');
  });

  it('按 / 開啟搜尋；打字時不觸發', async () => {
    open('/');
    fireEvent.keyDown(screen.getByLabelText('新增今天的待辦'), { key: '/', code: 'Slash' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('今日');
    fireEvent.keyDown(document.body, { key: 'ㄥ', code: 'Slash' });
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('搜尋'));
  });

  it('標示與摘要不受特殊字元影響', () => {
    expect(highlight('a+b (c)', '+ (')).toEqual([
      { text: 'a', hit: false }, { text: '+', hit: true }, { text: 'b ', hit: false }, { text: '(', hit: true }, { text: 'c)', hit: false },
    ]);
    expect(excerpt('沒有', 'x')).toBe('');
    expect(excerpt('沒有', '')).toBe('');
    expect(excerpt(`${'前'.repeat(50)}目標${'後'.repeat(100)}`, '目標')).toMatch(/^…前{16}目標後{62}…$/);
  });
});
