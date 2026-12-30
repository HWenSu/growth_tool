import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { CircleCheckBig, FolderKanban, BookOpen, GraduationCap, Languages, Lightbulb, MessageCircleQuestionMark, Newspaper, NotebookPen, PenLine, Quote, Repeat, Store, Table2, Target, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { create } from 'zustand';
import { SEARCH_TYPES, useSearch, useSearchItems, type SearchItem, type SearchType } from '@/core/services/search';
import { sortTags } from '@/core/services/tags';
import { useTags } from '@/core/store';
import { excerpt, highlight } from '@/core/utils/search';
import { FilterBar } from '@/ui/FilterBar';
import { Segmented } from '@/ui/Segmented';
import { TagLabels } from '@/ui/TagLabels';

export const SEARCH_ICONS: Record<SearchType, LucideIcon> = {
  task: CircleCheckBig, project: FolderKanban, product: Store, goal: Target, habit: Repeat, idea: Lightbulb, article: Newspaper, book: BookOpen, course: GraduationCap, qa: MessageCircleQuestionMark, quote: Quote, card: Languages, table: Table2, review: NotebookPen, daily: PenLine,
};
const PAGE = 30;
const RECENT = 8;

/** 搜尋條件放在頁面外，打開一筆結果再返回時還在 */
export const useSearchState = create<{ query: string; type: SearchType | 'all'; tagIds: string[] }>(() => ({
  query: '', type: 'all', tagIds: [],
}));

export function SearchPage() {
  const { query, type, tagIds } = useSearchState();
  const [limit, setLimit] = useState(PAGE);
  const box = useRef<HTMLDivElement>(null);

  // 重新開始搜尋時直接輸入；從結果返回時不搶焦點，避免手機鍵盤蓋住結果
  useEffect(() => {
    if (!useSearchState.getState().query) box.current?.querySelector('input')?.focus();
  }, []);

  const items = useSearchItems();
  const allTags = useTags((s) => s.items);
  const tags = useMemo(() => {
    const used = new Set(items.flatMap((i) => i.tagIds));
    return sortTags(allTags.filter((t) => used.has(t.id)));
  }, [items, allTags]);
  // 選取中的標籤若已被刪除就不再套用
  const activeTags = useMemo(() => tagIds.filter((id) => tags.some((t) => t.id === id)), [tagIds, tags]);

  const search = useDeferredValue(query); // 打字不用等結果
  const found = useSearch(items, search, activeTags);
  const searching = search.trim() !== '' || activeTags.length > 0;
  const results = type === 'all' ? found : found.filter((i) => i.type === type);

  const change = (patch: Partial<ReturnType<typeof useSearchState.getState>>) => {
    setLimit(PAGE);
    useSearchState.setState(patch);
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">搜尋</h1>
      <div ref={box} className="mt-4">
        <FilterBar
          label="搜尋所有內容"
          query={query}
          onQueryChange={(q) => change({ query: q })}
          tags={tags}
          selected={activeTags}
          onSelectedChange={(ids) => change({ tagIds: ids })}
        />
      </div>
      {!searching ? (
        <Recent items={items.slice(0, RECENT)} />
      ) : (
        <>
          <div className="mt-3">
            <Segmented
              label="種類"
              options={[
                { value: 'all' as const, label: '全部', count: found.length },
                ...SEARCH_TYPES.map((t) => ({ ...t, count: found.filter((i) => i.type === t.value).length })),
              ]}
              value={type}
              onChange={(value) => change({ type: value })}
            />
          </div>
          <p role="status" className={results.length > 0 ? 'sr-only' : 'mt-6 text-muted'}>
            {results.length > 0 ? `找到 ${results.length} 筆` : found.length > 0 ? '這個種類沒有符合的內容。' : '找不到符合的內容，換個關鍵字試試。'}
          </p>
          <Results items={results.slice(0, limit)} query={search} />
          {results.length > limit && (
            <button type="button" onClick={() => setLimit(limit + PAGE)} className="mt-2 min-h-11 text-sm text-accent">
              再顯示 {Math.min(PAGE, results.length - limit)} 筆
            </button>
          )}
        </>
      )}
    </div>
  );
}

function Recent({ items }: { items: SearchItem[] }) {
  if (items.length === 0) return <p className="mt-8 text-muted">還沒有內容可以搜尋。</p>;
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">最近更新</h2>
      <Results items={items} query="" />
    </section>
  );
}

function Results({ items, query }: { items: SearchItem[]; query: string }) {
  if (items.length === 0) return null;
  return (
    <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {items.map((item) => {
        const Icon = SEARCH_ICONS[item.type];
        const snippet = excerpt(item.body, query);
        return (
          <li key={item.id}>
            <Link to={item.to} state={{ canGoBack: true }} className="flex min-h-12 gap-3 px-4 py-3 hover:bg-raised">
              <Icon size={18} aria-hidden className="mt-1 shrink-0 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 break-words"><Marked text={item.title} query={query} /></span>
                {snippet && (
                  <span className="mt-0.5 line-clamp-2 break-words text-sm text-muted"><Marked text={snippet} query={query} /></span>
                )}
                <span className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted">
                  <span>{SEARCH_TYPES.find((t) => t.value === item.type)!.label}</span>
                  {item.info && <span>{item.info}</span>}
                  <TagLabels tagIds={item.tagIds} />
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function Marked({ text, query }: { text: string; query: string }) {
  return highlight(text, query).map((part, i) =>
    part.hit ? <mark key={i} className="bg-transparent font-semibold text-accent">{part.text}</mark> : part.text,
  );
}
