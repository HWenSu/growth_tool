import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { addTask } from '@/core/services/tasks';
import { loadAll, useArticles, useProjects, useTasks } from '@/core/store';
import { dismissTimer, useTimer } from '@/core/timer/timer';
import { shiftDay, toDateKey } from '@/core/utils/date';

beforeEach(async () => {
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
  dismissTimer();
  await loadAll();
});
afterEach(() => {
  // 留在畫面上的視窗要先關掉，下一個測試才會從頭開始
  document.querySelectorAll('dialog').forEach((dialog) => fireEvent(dialog, new Event('cancel')));
  cleanup();
});

const start = (path = '/') => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const press = (init: object, target: Element | Window = window) => fireEvent.keyDown(target, { key: 'k', code: 'KeyK', ctrlKey: true, ...init });
const box = () => screen.getByRole<HTMLInputElement>('combobox', { name: '要去哪裡，或做什麼' });
const type = (value: string) => fireEvent.change(box(), { target: { value } });
const key = (name: string, extra = {}) => fireEvent.keyDown(box(), { key: name, ...extra });
const selected = () => screen.getByRole('option', { selected: true }).textContent;
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

it('快捷鍵打開與關閉；打字中也能用，注音輸入法也認得', () => {
  start('/tasks');
  press({ key: 'ㄜ' }, screen.getByLabelText('新待辦'));
  expect(document.activeElement).toBe(box());
  press({});
  expect(screen.queryByRole('combobox', { name: '要去哪裡，或做什麼' })).toBeNull();
  press({ ctrlKey: false });
  press({ shiftKey: true });
  expect(screen.queryByRole('combobox', { name: '要去哪裡，或做什麼' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '快速跳轉' }));
  expect(box()).toBeTruthy();
});

it('打幾個字按 Enter 就換頁，英文也找得到', () => {
  start();
  press({});
  type('習');
  key('Enter');
  expect(heading()).toBe('習慣');
  press({});
  type('proj');
  expect(selected()).toContain('專案');
  key('Enter');
  expect(heading()).toBe('專案');
});

it('打開某一筆內容；名稱開頭符合的在前，內文不算', async () => {
  await useProjects.getState().add({ title: '官網改版' });
  await addTask({ title: '整理官網文案' });
  await useArticles.getState().add({ title: '別的文章', noteHtml: '<p>官網</p>' });
  start('/habits');
  press({});
  type('官網');
  const options = await screen.findAllByRole('option', { name: /官網/ });
  expect(options[0]!.textContent).toContain('官網改版');
  expect(options[1]!.textContent).toContain('整理官網文案');
  expect(screen.queryByText('別的文章')).toBeNull();
  key('Enter');
  expect(within(screen.getByRole('dialog', { name: '專案' })).getByLabelText<HTMLInputElement>('名稱').value).toBe('官網改版');
});

it('方向鍵循環移動；注音選字時的方向鍵與 Enter 不處理', () => {
  start();
  press({});
  const first = selected();
  key('ArrowUp');
  expect(selected()).not.toBe(first);
  key('ArrowDown');
  expect(selected()).toBe(first);
  key('ArrowDown', { isComposing: true });
  key('Enter', { keyCode: 229 });
  expect(selected()).toBe(first);
  expect(box().getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { selected: true }).id);
});

it('找不到時可以直接新增成待辦，看得懂日期；或搜尋所有內容', async () => {
  start();
  press({});
  type('買色票 明天');
  const add = screen.getByRole('option', { name: /新增待辦「買色票」/ });
  expect(add.textContent).toContain('明天');
  fireEvent.click(add);
  expect(await screen.findByText('已新增「買色票」')).toBeTruthy();
  expect(useTasks.getState().items[0]).toMatchObject({ title: '買色票', dueDate: shiftDay(toDateKey(new Date()), 1) });
  press({});
  type('沒有這個東西');
  expect(selected()).toContain('搜尋所有內容');
  key('Enter');
  expect(heading()).toBe('搜尋');
  expect(screen.getByLabelText<HTMLInputElement>('搜尋所有內容').value).toBe('沒有這個東西');
});

it('執行動作：開始與暫停專注、切換主題、快速記錄', async () => {
  start('/settings');
  press({});
  type('番茄');
  key('Enter');
  expect(useTimer.getState().timer.phase).toBe('running');
  press({});
  type('專注');
  fireEvent.click(screen.getByRole('option', { name: '暫停計時' }));
  expect(useTimer.getState().timer.phase).toBe('paused');
  cleanup();

  start('/settings');
  const before = document.documentElement.dataset.theme;
  press({});
  type('theme');
  key('Enter');
  await waitFor(() => expect(document.documentElement.dataset.theme).not.toBe(before));
  const label = document.documentElement.dataset.theme === 'light' ? '亮色' : '深色';
  expect(screen.getByRole<HTMLInputElement>('radio', { name: label }).checked).toBe(true);

  press({});
  type('快速記錄');
  key('Enter');
  expect(screen.getByLabelText('想法內容')).toBeTruthy();
  press({}); // 正在記錄時不打斷
  expect(screen.queryByRole('combobox', { name: '要去哪裡，或做什麼' })).toBeNull();
});

it('不能做的動作不列出', () => {
  start();
  press({});
  expect(screen.queryByRole('option', { name: '立即同步' })).toBeNull();
  expect(screen.queryByRole('option', { name: /複習語言卡片/ })).toBeNull();
});
