import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { milestonesInWeek, nextMilestone, upcomingMilestones, type Milestone } from '@/core/services/milestones';
import { addProject, moveProject } from '@/core/services/projects';
import { loadAll, useProjects } from '@/core/store';
import { projectSchema, type Project } from '@/core/types';

const TODAY = '2026-12-24'; // 週四，W52
const wide = (on: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: on && query.includes('min-width'), addEventListener: () => {}, removeEventListener: () => {},
  }));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24, 8) });
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const open = (path = '/projects') => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const get = (title: string) => useProjects.getState().items.find((p) => p.title === title)!;
const ms = (title: string, dueDate: string | null, done = false): Milestone => ({ id: `ms_${title}`, title, dueDate, done, doneOn: null });
const project = (status: Project['status'], milestones: Milestone[]) =>
  projectSchema.parse({ id: status, title: status, status, milestones, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' });

it('舊的專案資料沒有備註欄位也讀得進來', () => {
  expect(project('active', []).noteHtml).toBe('');
});

it('里程碑：提醒 7 天內與逾期的，略過已達成、沒日期與沒在進行的專案', () => {
  const list = [
    project('active', [ms('第七天', '2026-12-31'), ms('第八天', '2027-01-01'), ms('逾期', '2026-12-01'), ms('達成', TODAY, true), ms('沒日期', null)]),
    project('planned', [ms('今天', TODAY)]),
    project('paused', [ms('暫停', TODAY)]),
  ];
  expect(upcomingMilestones(list, TODAY).map((m) => m.title)).toEqual(['逾期', '今天', '第七天']);
  expect(milestonesInWeek(list, '2026-W52').map((m) => m.title)).toEqual(['達成', '今天', '暫停']);
  expect(nextMilestone(list[0]!)!.title).toBe('逾期');
  expect(nextMilestone(project('active', [ms('沒日期', null), ms('達成', TODAY, true)]))!.title).toBe('沒日期');
});

it('看板移動會同時更新狀態與順序，不影響其他欄', async () => {
  for (const title of ['A', 'B', 'C']) await addProject({ title });
  await moveProject(get('B').id, 'active', [get('B').id]);
  await addProject({ title: 'D' });
  await moveProject(get('D').id, 'active', [get('D').id, get('B').id]);
  const order = (status: string) =>
    useProjects.getState().items.filter((p) => p.status === status).sort((a, b) => a.sortOrder - b.sortOrder).map((p) => p.title);
  expect(order('active')).toEqual(['D', 'B']);
  expect(order('planned')).toEqual(['A', 'C']);
  await loadAll();
  expect(order('active')).toEqual(['D', 'B']);
});

it('電腦預設看板並記住選擇；手機一律清單', async () => {
  await addProject({ title: '作品集' });
  wide(true);
  open();
  expect(within(screen.getByRole('region', { name: '規劃中' })).getByRole('button', { name: /^作品集/ })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '清單' }));
  expect(screen.queryByRole('region', { name: '規劃中' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '看板' }));
  cleanup();
  wide(false);
  open();
  expect(screen.queryByRole('region', { name: '規劃中' })).toBeNull();
  expect(screen.getByRole('button', { name: /^作品集/ })).toBeTruthy();
});

it('里程碑可以新增、設日期、達成、移除與復原，並出現在今日與計畫', async () => {
  const p = await addProject({ title: '作品集' });
  open(`/projects?open=${p.id}`);
  const drawer = within(screen.getByRole('dialog'));
  fireEvent.change(drawer.getByLabelText('新里程碑'), { target: { value: '上線' } });
  fireEvent.submit(drawer.getByLabelText('新里程碑').closest('form')!);
  fireEvent.change(await drawer.findByLabelText('上線 的日期'), { target: { value: '2026-12-26' } });
  await waitFor(() => expect(get('作品集').milestones[0]).toMatchObject({ title: '上線', dueDate: '2026-12-26' }));

  const name = drawer.getByLabelText('里程碑名稱');
  fireEvent.change(name, { target: { value: '' } });
  fireEvent.blur(name);
  expect(get('作品集').milestones[0]!.title).toBe('上線');

  fireEvent.click(drawer.getByRole('button', { name: '移除里程碑 上線' }));
  await waitFor(() => expect(get('作品集').milestones).toEqual([]));
  fireEvent.click(drawer.getByRole('button', { name: '復原' }));
  await waitFor(() => expect(get('作品集').milestones).toHaveLength(1));
  cleanup();

  for (const path of ['/', '/plan']) {
    open(path);
    expect(screen.getByRole('link', { name: /上線/ }).getAttribute('href')).toContain(`/projects?open=${p.id}`);
    cleanup();
  }
  open(`/projects?open=${p.id}`);
  fireEvent.click(screen.getByLabelText('達成「上線」'));
  await waitFor(() => expect(get('作品集').milestones[0]!.done).toBe(true));
  cleanup();
  open('/');
  expect(screen.queryByText('近期里程碑')).toBeNull();
});
