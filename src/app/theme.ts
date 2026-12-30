import { create } from 'zustand';

export type Theme = 'dark' | 'light';

/** 與 index.html 內的預載程式使用同一個 key */
export const THEME_KEY = 'growth-os:theme';

export function readTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    // 瀏覽器禁止儲存時，沿用畫面目前的主題
    return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  }
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  // 手機瀏覽器網址列的顏色跟著背景走
  const canvas = getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim();
  if (canvas) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', canvas);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // 存不了就只在這次瀏覽有效
  }
}

const useThemeStore = create(() => ({ theme: readTheme() }));

function setTheme(theme: Theme) {
  applyTheme(theme);
  useThemeStore.setState({ theme });
}

/** 設定頁與快速跳轉共用，任一處切換都會一起更新 */
export function useTheme() {
  const { theme } = useThemeStore();
  return { theme, setTheme, toggleTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark') };
}
