import { useState } from 'react';
import type { Tag } from '@/core/types';
import { Button, inputClass } from '@/ui/Button';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { TagLabel } from '@/ui/Tag';
import { useTheme } from './theme';

// class 必須寫成完整字串，Tailwind 才掃描得到
const SWATCHES = [
  { name: 'canvas', use: '頁面背景', className: 'bg-canvas' },
  { name: 'surface', use: '卡片、側邊欄', className: 'bg-surface' },
  { name: 'raised', use: '輸入框、hover', className: 'bg-raised' },
  { name: 'accent', use: '主要操作', className: 'bg-accent' },
  { name: 'success', use: '完成', className: 'bg-success' },
  { name: 'warning', use: '即將到期', className: 'bg-warning' },
  { name: 'danger', use: '逾期、刪除', className: 'bg-danger' },
];

const sampleTag = (id: string, name: string, color: string): Tag => ({
  id, name, color, createdAt: '', updatedAt: '', deletedAt: null,
});
const TAGS = [sampleTag('a', '設計', 'purple'), sampleTag('b', '閱讀', 'teal'), sampleTag('c', '客戶', 'orange')];

const TASKS = [
  { id: 1, title: '整理作品集首頁的文案', meta: '今天', tone: 'text-warning', tagIds: ['a'] },
  { id: 2, title: '讀完《設計的心理學》第三章', meta: '12/28', tone: 'text-muted', tagIds: ['a', 'b'] },
  { id: 3, title: '回覆客戶的修改意見', meta: '逾期 1 天', tone: 'text-danger', tagIds: ['a', 'c'] },
];

/** 設計基準頁：集中檢視色彩、文字與基本元件在兩種主題下的樣子 */
export function StyleGuide() {
  const { theme, toggleTheme } = useTheme();
  const [done, setDone] = useState<number[]>([]);
  const { filtered, bar } = useListFilter(TASKS, TAGS, (t) => t.title);
  const toggle = (id: number) =>
    setDone((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return (
    <div className="max-w-4xl">
      <header className="flex items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <h1 className="text-2xl font-semibold">設計基準</h1>
          <p className="mt-1 text-sm text-muted">之後每個模組都使用這裡的色彩與元件樣式</p>
        </div>
        <Button onClick={toggleTheme}>
          切換{theme === 'dark' ? '亮色' : '深色'}
        </Button>
      </header>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">色彩</h2>
        <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {SWATCHES.map((s) => (
            <li key={s.name}>
              <div className={`h-16 rounded-lg border border-line ${s.className}`} />
              <p className="mt-2 text-sm">{s.name}</p>
              <p className="text-sm text-muted">{s.use}</p>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-10 grid gap-10 sm:grid-cols-2">
        <section>
          <h2 className="text-lg font-semibold">文字</h2>
          <div className="mt-4 space-y-3">
            <p className="text-2xl font-semibold">頁面標題 24</p>
            <p className="text-lg font-semibold">區塊標題 18</p>
            <p>內文 16，用於筆記與待辦標題。</p>
            <p className="text-sm text-muted">輔助說明 14，用於日期、來源與提示。</p>
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold">操作</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="primary">
              主要按鈕
            </Button>
            <Button>
              次要按鈕
            </Button>
          </div>
          <label className="mt-4 block text-sm">
            輸入框
            <input
              placeholder="記下一個想法"
              className={`mt-2 ${inputClass}`}
            />
          </label>
        </section>
      </div>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">列表</h2>
        <p className="mt-1 text-sm text-muted">範例資料，可以試試搜尋與標籤篩選，勾選不會儲存</p>
        <div className="mt-4">
          <FilterBar label="搜尋範例" {...bar} />
        </div>
        {filtered.length === 0 && <p className="mt-4 text-muted">沒有符合的項目。</p>}
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
          {filtered.map((t) => {
            const checked = done.includes(t.id);
            return (
              <li key={t.id}>
                <label className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(t.id)}
                    className="size-5 shrink-0 accent-accent"
                  />
                  <span className="min-w-0 flex-1">
                    <span className={checked ? 'text-muted line-through' : ''}>{t.title}</span>
                    <span className="mt-1 flex flex-wrap gap-3">
                      {TAGS.filter((tag) => t.tagIds.includes(tag.id)).map((tag) => (
                        <TagLabel key={tag.id} tag={tag} />
                      ))}
                    </span>
                  </span>
                  <span className={`shrink-0 text-sm ${checked ? 'text-muted' : t.tone}`}>
                    {t.meta}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
