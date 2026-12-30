import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { byProject, formatDuration, weekByDay } from '@/core/services/focus';
import { addTask } from '@/core/services/tasks';
import { loadAll, useFocusSessions, useProjects } from '@/core/store';
import { useTimerError } from '@/core/timer/errors';
import {
  dismissTimer, formatClock, pauseTimer, remainingMs, resumeTimer, startTicking, startTimer, stopTimer, tick, useTimer,
} from '@/core/timer/timer';
import type { FocusSession } from '@/core/types';
import { readStored } from './storage';

const MIN = 60_000;
const NONE = { taskId: null, projectId: null };
const sessions = () => useFocusSessions.getState().items;
const timer = () => useTimer.getState().timer;
const left = () => remainingMs(timer(), Date.now());

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24, 10, 0) });
  localStorage.clear();
  dismissTimer();
  useTimerError.setState({ message: null });
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never; // 新版瀏覽器會回傳 Promise
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
const pass = (ms: number) => vi.setSystemTime(Date.now() + ms);

describe('計時', () => {
  it('完成後寫入紀錄；暫停的時間不計入', async () => {
    startTimer('focus', 25, { taskId: 'task_1', projectId: 'proj_1' });
    pass(10 * MIN);
    pauseTimer();
    pass(30 * MIN);
    expect(left()).toBe(15 * MIN);
    await tick();
    expect(sessions()).toHaveLength(0);
    resumeTimer();
    pass(15 * MIN);
    await tick();
    expect(sessions()).toHaveLength(1);
    expect(sessions()[0]).toMatchObject({
      taskId: 'task_1', projectId: 'proj_1', focusedSeconds: 1500, result: 'completed',
      endedAt: new Date(2026, 11, 24, 10, 55).toISOString(),
    });
    expect(timer().phase).toBe('finished');
  });

  it('時間到後很久才打開，仍以預定時間結算', async () => {
    startTimer('focus', 25, NONE);
    pass(3 * 60 * MIN);
    await tick();
    expect(sessions()[0]).toMatchObject({
      focusedSeconds: 1500, endedAt: new Date(2026, 11, 24, 10, 25).toISOString(),
    });
  });

  it('重複結算只會有一筆', async () => {
    startTimer('focus', 25, NONE);
    const before = timer();
    pass(25 * MIN);
    await tick();
    useTimer.setState({ timer: before }); // 模擬另一個分頁還停在計時中
    await tick();
    expect(sessions()).toHaveLength(1);
    expect(JSON.parse((await readStored('focusSessions'))!).items).toHaveLength(1);
  });

  it('提早結束：滿一分鐘才記錄；休息不記錄', async () => {
    startTimer('focus', 25, NONE);
    pass(59_000);
    expect(await stopTimer()).toBeNull();
    startTimer('focus', 25, NONE);
    pass(12 * MIN);
    expect((await stopTimer())?.focusedMs).toBe(12 * MIN);
    expect(sessions()).toHaveLength(1);
    expect(sessions()[0]).toMatchObject({ focusedSeconds: 720, result: 'interrupted' });
    startTimer('break', 5, NONE);
    pass(5 * MIN);
    await tick();
    expect(sessions()).toHaveLength(1);
    expect(timer()).toMatchObject({ phase: 'finished', kind: 'break' });
  });

  it('紀錄存不進去時不會遺失，之後可以重試', async () => {
    startTimer('focus', 25, NONE);
    pass(25 * MIN);
    const full = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    await tick();
    expect(timer().phase).toBe('running');
    expect(useTimerError.getState().message).toContain('空間已滿');
    full.mockRestore();
    await tick();
    expect(sessions()).toHaveLength(1);
    expect(useTimerError.getState().message).toBeNull();
  });

  it('狀態會保存；其他分頁的變更會同步', () => {
    startTimer('focus', 25, NONE);
    const stop = startTicking();
    const other = JSON.parse(localStorage.getItem('growth-os:timer')!);
    localStorage.setItem('growth-os:timer', JSON.stringify({ ...other, phase: 'paused', remainingMs: 1000 }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'growth-os:timer' }));
    expect(timer()).toMatchObject({ phase: 'paused', remainingMs: 1000 });
    stop();
  });

  it('時鐘文字', () => {
    expect(formatClock(25 * MIN)).toBe('25:00');
    expect(formatClock(59_001)).toBe('01:00');
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(120 * MIN)).toBe('120:00');
  });
});

it('統計：以開始日計算，依專案加總', () => {
  const s = (startedAt: Date, focusedSeconds: number, projectId: string | null) =>
    ({ startedAt: startedAt.toISOString(), focusedSeconds, projectId }) as FocusSession;
  const list = [
    s(new Date(2026, 11, 21, 0, 5), 600, 'a'),
    s(new Date(2026, 11, 27, 23, 50), 1500, null),
    s(new Date(2026, 11, 28, 0, 1), 999, 'a'),
    s(new Date(2026, 11, 21, 9), 1200, null),
  ];
  expect(weekByDay(list, '2026-W52').map((d) => d.seconds)).toEqual([1800, 0, 0, 0, 0, 0, 1500]);
  expect(byProject(list)).toEqual([{ projectId: null, seconds: 2700 }, { projectId: 'a', seconds: 1599 }]);
  expect(formatDuration(1500)).toBe('25 分鐘');
  expect(formatDuration(3600)).toBe('1 小時');
  expect(formatDuration(4800)).toBe('1 小時 20 分鐘');
});

it('從待辦開始，切換頁面不中斷，完成後可以勾選待辦', async () => {
  const p = await useProjects.getState().add({ title: '作品集' });
  const t = await addTask({ title: '寫文案', projectId: p.id });
  window.location.hash = `#/tasks?open=${t.id}`;
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: '開始專注' }));
  await screen.findByRole('timer');
  expect(screen.getByRole('timer').textContent).toBe('25:00');
  expect(document.title).toBe('25:00 專注中');

  fireEvent.click(screen.getAllByRole('link', { name: '習慣' })[0]!);
  pass(5 * MIN);
  await act(tick);
  expect(document.title).toBe('20:00 專注中');
  pass(20 * MIN);
  await act(tick);
  expect(document.title).toBe('習慣｜成長 OS');
  expect(sessions()[0]).toMatchObject({ taskId: t.id, projectId: p.id });

  fireEvent.click(screen.getAllByRole('link', { name: '專注' })[0]!);
  fireEvent.click(await screen.findByLabelText('這件待辦做完了'));
  await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('這件待辦做完了').checked).toBe(true));
  expect(screen.getAllByText(/25 分鐘/).length).toBeGreaterThan(0);
});
