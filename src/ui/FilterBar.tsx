import { useDeferredValue, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { sortTags } from '@/core/services/tags';
import type { Tag } from '@/core/types';
import { matchesQuery, matchesTags } from '@/core/utils/search';
import { inputClass } from './Button';
import { TagToggle } from './Tag';

const COLLAPSED_COUNT = 8;

/** 列表的搜尋與標籤篩選狀態。text 回傳要被搜尋的文字 */
export function useListFilter<T>(items: T[], tags: Tag[], text: (item: T) => string) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const search = useDeferredValue(query); // 資料很多時，打字不用等清單更新
  const tagIdsOf = (item: T) => (item as { tagIds?: string[] }).tagIds ?? [];

  // 只列出這份列表用得到的標籤，選了一定有結果
  const available = useMemo(() => {
    const used = new Set(items.flatMap(tagIdsOf));
    return sortTags(tags.filter((t) => used.has(t.id)));
  }, [items, tags]);
  // 選取中的標籤若已被刪除，就不再套用，避免列表莫名變空
  const active = selected.filter((id) => available.some((t) => t.id === id));

  const filtered = items.filter(
    (item) => matchesTags(tagIdsOf(item), active) && (!search.trim() || matchesQuery(text(item), search)),
  );
  return {
    filtered,
    /** 目前的篩選條件，交給 useShowMore 判斷是否從頭顯示 */
    filterKey: `${search} ${active.join()}`,
    isFiltering: query.trim() !== '' || active.length > 0,
    bar: { query, onQueryChange: setQuery, tags: available, selected: active, onSelectedChange: setSelected },
  };
}

interface Props {
  label: string;
  query: string;
  onQueryChange: (query: string) => void;
  tags?: Tag[];
  selected?: string[];
  onSelectedChange?: (tagIds: string[]) => void;
}

export function FilterBar({ label, query, onQueryChange, tags = [], selected = [], onSelectedChange }: Props) {
  const [expanded, setExpanded] = useState(false);
  // 收合時，選取中的標籤仍要看得到
  const shown = expanded ? tags : tags.filter((t, i) => i < COLLAPSED_COUNT || selected.includes(t.id));

  return (
    <div role="search">
      <div className="relative">
        <Search size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          aria-label={label}
          placeholder={label}
          enterKeyHint="search"
          className={`${inputClass} pr-11 pl-10`}
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="清除搜尋"
            className="absolute top-0 right-0 flex size-11 items-center justify-center text-muted hover:text-text"
          >
            <X size={18} aria-hidden />
          </button>
        )}
      </div>
      {tags.length > 0 && (
        <div role="group" aria-label="標籤篩選" className="mt-3 flex flex-wrap gap-2">
          {shown.map((tag) => {
            const pressed = selected.includes(tag.id);
            return (
              <TagToggle
                key={tag.id}
                tag={tag}
                pressed={pressed}
                onClick={() =>
                  onSelectedChange?.(pressed ? selected.filter((id) => id !== tag.id) : [...selected, tag.id])
                }
              />
            );
          })}
          {tags.length > COLLAPSED_COUNT && (
            <button type="button" onClick={() => setExpanded(!expanded)} className="min-h-9 px-2 text-sm text-accent">
              {expanded ? '收合' : '顯示全部標籤'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
