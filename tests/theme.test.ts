import { readFileSync } from 'node:fs';
import { beforeEach, expect, it } from 'vitest';
import { applyTheme, readTheme, THEME_KEY } from '@/app/theme';

beforeEach(() => localStorage.clear());

it('預設為深色', () => {
  expect(readTheme()).toBe('dark');
});

it('切換後會套用並記住', () => {
  applyTheme('light');
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(readTheme()).toBe('light');
});

it('index.html 的預載程式使用相同的 key', () => {
  expect(readFileSync('index.html', 'utf8')).toContain(`'${THEME_KEY}'`);
});
