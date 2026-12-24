import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { addHabit, describeFrequency, getStreak, setHabitDone } from '@/core/services/habits';
import { loadAll, useHabitLogs, useHabits } from '@/core/store';
import type { Habit } from '@/core/types';

type Frequency = Habit['frequency'];
const TODAY = '2026-12-24'; // 週四

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24, 8) });
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never; // 新版瀏覽器會回傳 Promise
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const open = (path = '/habits') => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const dates = () => useHabitLogs.getState().items.map((l) => l.date).sort();
const habit = () => useHabits.getState().items[0]!;

describe('連續紀錄', () => {
  const streak = (f: Frequency, days: string[], today = TODAY) => {
    const s = getStreak(f, new Set(days), today);
    return [s.current, s.longest, s.unit];
  };
  const daily: Frequency = { type: 'daily' };
  const mwf: Frequency = { type: 'weekdays', days: [1, 3, 5] };
  const twice: Frequency = { type: 'timesPerWeek', times: 2 };

  it('每天：今天還沒做不算中斷，昨天沒做才中斷', () => {
    expect(streak(daily, [])).toEqual([0, 0, '天']);
    expect(streak(daily, ['2026-12-22', '2026-12-23', '2026-12-24'])).toEqual([3, 3, '天']);
    expect(streak(daily, ['2026-12-22', '2026-12-23'])).toEqual([2, 2, '天']);
    expect(streak(daily, ['2026-12-20', '2026-12-21', '2026-12-22'])).toEqual([0, 3, '天']);
  });
  it('補打卡後接起來', () => {
    const days = ['2026-12-20', '2026-12-21', '2026-12-23', '2026-12-24'];
    expect(streak(daily, days)).toEqual([2, 2, '天']);
    expect(streak(daily, [...days, '2026-12-22'])).toEqual([5, 5, '天']);
  });
  it('固定星期：休息日不中斷，休息日打卡也不多算', () => {
    expect(streak(mwf, ['2026-12-18', '2026-12-21', '2026-12-23'])).toEqual([3, 3, '次']);
    expect(streak(mwf, ['2026-12-18', '2026-12-19', '2026-12-21', '2026-12-23'])).toEqual([3, 3, '次']);
    expect(streak(mwf, ['2026-12-18', '2026-12-23'])).toEqual([1, 1, '次']);
  });
  it('每週幾次：以週計算，本週未達標先不中斷，跨年正確', () => {
    const w51 = ['2026-12-14', '2026-12-20'];
    const w50 = ['2026-12-07', '2026-12-08', '2026-12-09'];
    expect(streak(twice, [...w50, ...w51, '2026-12-21'])).toEqual([2, 2, '週']);
    expect(streak(twice, [...w50, ...w51, '2026-12-21', '2026-12-24'])).toEqual([3, 3, '週']);
    expect(streak(twice, [...w50, '2026-12-14'])).toEqual([0, 1, '週']);
    // 2026-W53 為 12/28 – 1/3，下一週是 2027-W01
    expect(streak(twice, ['2026-12-31', '2027-01-01', '2027-01-04', '2027-01-05'], '2027-01-05')).toEqual([2, 2, '週']);
  });
  it('頻率文字', () => {
    expect([daily, mwf, twice].map(describeFrequency)).toEqual(['每天', '每週一、三、五', '每週 2 次']);
  });
});

it('同一天重複打卡只有一筆，取消後可以再打', async () => {
  const h = await addHabit('讀書');
  await setHabitDone(h.id, TODAY, true);
  await setHabitDone(h.id, TODAY, true);
  expect(dates()).toEqual([TODAY]);
  await setHabitDone(h.id, TODAY, false);
  expect(dates()).toEqual([]);
  await setHabitDone(h.id, TODAY, true);
  await useHabitLogs.getState().load();
  expect(dates()).toEqual([TODAY]);
});

it('新增後直接設定頻率；至少保留一天', async () => {
  open();
  fireEvent.change(screen.getByLabelText('新習慣'), { target: { value: '運動' } });
  fireEvent.submit(screen.getByLabelText('新習慣').closest('form')!);
  const drawer = within(await screen.findByRole('dialog'));
  fireEvent.click(drawer.getByRole('button', { name: '固定星期' }));
  for (const day of ['週二', '週三', '週四', '週五']) {
    fireEvent.click(await drawer.findByRole('button', { name: day, pressed: true }));
  }
  await waitFor(() => expect(habit().frequency).toEqual({ type: 'weekdays', days: [1] }));
  expect(drawer.getByRole<HTMLButtonElement>('button', { name: '週一' }).disabled).toBe(true);
  fireEvent.click(drawer.getByRole('button', { name: '每週幾次' }));
  fireEvent.click(await drawer.findByRole('button', { name: '4 次' }));
  await waitFor(() => expect(habit().frequency).toEqual({ type: 'timesPerWeek', times: 4 }));
});

it('週檢視可以打卡與補打卡，未來不能點', async () => {
  await addHabit('讀書');
  open();
  fireEvent.click(screen.getByRole('button', { name: '12/24 未打卡' }));
  fireEvent.click(screen.getByRole('button', { name: '12/23 未打卡' }));
  await screen.findByText('連續 2 天');
  expect(dates()).toEqual(['2026-12-23', '2026-12-24']);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: '12/25 還沒到' }).disabled).toBe(true);
});

it('月曆可以補打上個月的卡', async () => {
  const h = await addHabit('讀書');
  open(`/habits?open=${h.id}`);
  const drawer = within(screen.getByRole('dialog'));
  expect(drawer.getByRole<HTMLButtonElement>('button', { name: '下個月' }).disabled).toBe(true);
  fireEvent.click(drawer.getByRole('button', { name: '上個月' }));
  expect(drawer.getByText('2026 年 11 月')).toBeTruthy();
  expect(drawer.queryByRole('button', { name: /^12\// })).toBeNull();
  fireEvent.click(drawer.getByRole('button', { name: '11/30 未打卡' }));
  await waitFor(() => expect(dates()).toEqual(['2026-11-30']));
});

it('週計畫顯示當週打卡；封存的習慣不出現', async () => {
  const h = await addHabit('讀書');
  await setHabitDone(h.id, '2026-12-16', true);
  open('/plan?week=2026-W51');
  expect(screen.getByRole('button', { name: '12/16 已打卡' })).toBeTruthy();
  cleanup();
  await useHabits.getState().update(h.id, { archived: true });
  open('/plan');
  expect(screen.queryByRole('group', { name: '讀書 打卡' })).toBeNull();
});
