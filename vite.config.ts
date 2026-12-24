import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 用相對路徑，放在網域根目錄或子路徑（GitHub Pages 是 /growth_tool/）都能開啟
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    // 讓 import 可以寫 '@/core/...'，不用數 ../../
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: { environment: 'jsdom', setupFiles: './tests/setup.ts' },
});
