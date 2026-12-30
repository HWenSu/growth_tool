import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** 打包時產生 sw.js，列出這個版本的所有檔案，供離線開啟使用 */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  generateBundle(_, bundle) {
    const entry = Object.values(bundle).find((f) => f.type === 'chunk' && f.isEntry)!.fileName;
    const files = [...Object.keys(bundle).filter((f) => f.startsWith('assets/')), ...readdirSync('public')];
    const source = readFileSync('src/app/sw.js', 'utf8').replace('= __ASSETS__', `= ${JSON.stringify(files)}`).replace("'__ENTRY__'", `'${entry}'`);
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
});

export default defineConfig({
  // 用相對路徑，放在網域根目錄或子路徑（GitHub Pages 是 /growth_tool/）都能開啟
  base: './',
  plugins: [react(), tailwindcss(), offline()],
  resolve: {
    // 讓 import 可以寫 '@/core/...'，不用數 ../../
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: { environment: 'jsdom', setupFiles: './tests/setup.ts' },
});
