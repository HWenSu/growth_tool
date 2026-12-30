import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { nextDue, REPEATS } from '@/core/services/repeat';
import { addTask, setDueDate, setRepeat, setTaskDone } from '@/core/services/tasks';
import { loadAll, useTags, useTasks } from '@/core/store';
import { parseQuick } from '@/core/utils/quickParse';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T10:00:00') }); // 週三
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const repeat = (value: string) => REPEATS.find((r) => r.value === value)!.repeat;
const tasks = () => useTasks.getState().items;

describe('下一次的日期', () => {
  it('依原本的節奏推算', () => {
    expect(nextDue(repeat('day'), '2026-12-30', '2026-12-30')).toBe('2026-12-31');
    expect(nextDue(repeat('workday'), '2027-01-01', '2027-01-01')).toBe('2027-01-04');
    expect(nextDue(repeat('week2'), '2026-12-30', '2026-12-30')).toBe('2027-01-13');
    expect(nextDue(repeat('year'), '2028-02-29', '2028-02-29')).toBe('2029-02-28');
  });
  it('提早完成不會重複同一天，拖很久才完成也只排之後的一次', () => {
    expect(nextDue(repeat('week'), '2027-01-01', '2026-12-30')).toBe('2027-01-08');
    expect(nextDue(repeat('week'), '2026-12-01', '2026-12-30')).toBe('2027-01-05');
  });
  it('每月 31 日遇到小月用最後一天，之後會回到 31 日', async () => {
    vi.setSystemTime(new Date('2027-01-31T10:00:00'));
    let task = await addTask({ title: '帳單', dueDate: '2027-01-31', repeat: repeat('month') });
    const dates = [];
    for (let i = 0; i < 3; i++) {
      task = (await setTaskDone(task.id, true))!;
      dates.push(task.dueDate);
    }
    expect(dates).toEqual(['2027-02-28', '2027-03-31', '2027-04-30']);
  });
});

it('完成後建立下一次，取消完成會收回；改過的不收回', async () => {
  const task = await addTask({ title: '倒垃圾', dueDate: '2026-12-30', plannedWeek: '2026-W53', repeat: repeat('week'), priority: 'high' });
  const next = await setTaskDone(task.id, true);
  expect(next).toMatchObject({ title: '倒垃圾', dueDate: '2027-01-06', plannedWeek: '2027-W01', status: 'todo', priority: 'high' });
  await setTaskDone(task.id, false);
  expect(tasks()).toHaveLength(1);

  vi.setSystemTime(new Date('2026-12-30T11:00:00'));
  await setTaskDone(task.id, true);
  vi.setSystemTime(new Date('2026-12-30T12:00:00'));
  await useTasks.getState().update(next!.id, { title: '倒垃圾和回收' });
  await setTaskDone(task.id, false);
  expect(tasks()).toHaveLength(2);
  await setTaskDone(task.id, true); // 已經有下一次，不會多一筆
  expect(tasks()).toHaveLength(2);
});

it('清除截止日就不再重複；沒有截止日時設定重複會從今天開始', async () => {
  const { id } = await addTask({ title: 'a' });
  const now = () => tasks().find((t) => t.id === id)!;
  await setRepeat(now(), repeat('month'));
  expect(now().dueDate).toBe('2026-12-30');
  await setDueDate(now(), null);
  expect(now().repeat).toBeNull();
});

describe('看懂輸入', () => {
  const p = (text: string) => {
    const r = parseQuick(text);
    return [r.text, r.dueDate, ...(r.repeat ? [r.repeat.every] : []), ...r.tags];
  };
  it.each([
    ['明天交報價 #工作', '交報價', '2026-12-31', '工作'],
    ['交報價 後天', '交報價', '2027-01-01'],
    ['大後天看牙醫', '看牙醫', '2027-01-02'],
    ['週五開會', '開會', '2027-01-01'],
    ['週三開會', '開會', '2026-12-30'],
    ['下週三開會', '開會', '2027-01-06'],
    ['1/5 續約', '續約', '2027-01-05'],
    ['續約 12/31', '續約', '2026-12-31'],
    ['12月25日慶生', '慶生', '2027-12-25'],
    ['3天後回信', '回信', '2027-01-02'],
    ['月底結帳', '結帳', '2026-12-31'],
    ['每週五交週報', '交週報', '2027-01-01', 'week'],
    ['每月5號繳房租 #家', '繳房租', '2027-01-05', 'month', '家'],
    ['每天背單字', '背單字', '2026-12-30', 'day'],
    ['每個工作日站會', '站會', '2026-12-30', 'workday'],
  ])('%s', (input, ...expected) => expect(p(input)).toEqual(expected));
  it.each([
    '整理今天的筆記', '今天的筆記整理', '週一到週五的行程', '調整 #FF5500 的對比', '修 #12 的問題', '比例3/4的圖', '99/99 測試', '明天', '#工作', '寫週報',
  ])('不誤判：%s', (input) => expect(p(input)).toEqual([input, null]));
  it('2/29 這種今年沒有的日期', () => expect(p('2/30 測試')).toEqual(['2/30 測試', null]));
});

it('畫面：先顯示看懂了什麼，可以照原文新增', async () => {
  window.location.hash = '#/tasks';
  render(<App />);
  const input = screen.getByLabelText('新待辦');
  const add = (text: string, literal = false) => {
    fireEvent.change(input, { target: { value: text } });
    if (literal) fireEvent.click(screen.getByRole('button', { name: '照原文新增' }));
    fireEvent.submit(input.closest('form')!);
  };
  fireEvent.change(input, { target: { value: '每週五交週報 #工作' } });
  expect(screen.getByText('截止日 1/1・每週・#工作'.replace('1/1', '2027/1/1'))).toBeTruthy();
  add('每週五交週報 #工作');
  await waitFor(() => expect(tasks()[0]).toMatchObject({ title: '交週報', dueDate: '2027-01-01' }));
  expect(useTags.getState().items.map((t) => t.name)).toEqual(['工作']);
  add('明天過後', true);
  await waitFor(() => expect(tasks()[1]).toMatchObject({ title: '明天過後', dueDate: null }));

  fireEvent.click(await screen.findByLabelText('完成「交週報」'));
  expect(await screen.findByText(/下次 2027\/1\/8/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '復原' }));
  await waitFor(() => expect(tasks()).toHaveLength(2));
});

it('詳情可以設定重複，並說明下一次是哪天', async () => {
  const task = await addTask({ title: '繳費', dueDate: '2026-12-31' });
  window.location.hash = `#/tasks?open=${task.id}`;
  render(<App />);
  const drawer = within(await screen.findByRole('dialog'));
  fireEvent.change(drawer.getByLabelText('重複'), { target: { value: 'month' } });
  expect(await drawer.findByText('完成後會建立下一次：2027/1/31')).toBeTruthy();
});
