import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// 從專案根目錄讀取（npm test 的執行位置）
const css = readFileSync('src/styles/tokens.css', 'utf8');

function readTokens(theme: string): Record<string, string> {
  const block = css.split(`[data-theme='${theme}']`)[1]?.split('}')[0] ?? '';
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]),
  );
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe.each(['dark', 'light'])('%s 主題對比度', (theme) => {
  const t = readTokens(theme);
  const backgrounds = ['canvas', 'surface', 'raised'];

  it.each(['text', 'muted', 'accent', 'success', 'warning', 'danger'])(
    '%s 文字在所有底色上至少 4.5:1',
    (fg) => {
      for (const bg of backgrounds) {
        expect(contrast(t[fg]!, t[bg]!), `${fg} / ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it('主要按鈕文字至少 4.5:1', () => {
    expect(contrast(t['on-accent']!, t.accent!)).toBeGreaterThanOrEqual(4.5);
  });

  it('輸入框邊框至少 3:1', () => {
    for (const bg of backgrounds) {
      expect(contrast(t['line-strong']!, t[bg]!), bg).toBeGreaterThanOrEqual(3);
    }
  });

  it('標籤色點至少 3:1', () => {
    const dots = Object.entries(t).filter(([name]) => name.startsWith('tag-'));
    expect(dots).toHaveLength(8);
    for (const [name, color] of dots) {
      for (const bg of backgrounds) expect(contrast(color, t[bg]!), `${name} / ${bg}`).toBeGreaterThanOrEqual(3);
    }
  });
});
