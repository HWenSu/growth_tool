import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { ALL_ITEMS, TAB_PATHS } from '@/app/nav';
import { STORAGE_PREFIX } from '@/core/repository/local';
import { loadAll } from '@/core/store';

beforeEach(() => {
  localStorage.clear();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never; // 新版瀏覽器會回傳 Promise
});
afterEach(cleanup);

const open = (path: string) => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

it.each(ALL_ITEMS)('$path 會開啟「$label」', ({ path, label }) => {
  open(path);
  expect(heading()).toBe(label);
  expect(document.title).toBe(`${label}｜成長 OS`);
});

it('點側邊欄會換頁', () => {
  open('/');
  const sidebar = screen.getByRole('navigation', { name: '主選單' });
  fireEvent.click(within(sidebar).getByRole('link', { name: '習慣' }));
  expect(heading()).toBe('習慣');
});

it('手機上每一頁都到得了：底部導覽加上「更多」涵蓋全部', () => {
  open('/more');
  const main = within(screen.getByRole('main'));
  for (const item of ALL_ITEMS.filter((i) => !TAB_PATHS.includes(i.path))) {
    expect(main.getByRole('link', { name: item.label })).toBeTruthy();
  }
});

it('設定頁可以切換主題', () => {
  open('/settings');
  fireEvent.click(screen.getByRole('radio', { name: '亮色' }));
  expect(document.documentElement.dataset.theme).toBe('light');
});

it('錯誤網址會顯示找不到頁面', () => {
  open('/nope');
  expect(heading()).toBe('找不到這個頁面');
});

it('資料讀取失敗時在畫面上提示', async () => {
  localStorage.setItem(`${STORAGE_PREFIX}tasks`, '{壞掉');
  await loadAll();
  open('/');
  expect(screen.getByRole('alert').textContent).toContain('tasks');
  localStorage.clear();
  await loadAll();
});
