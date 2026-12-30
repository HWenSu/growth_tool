import { useDeferredValue, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { useNavigate } from 'react-router';
import { restoreItems, useTrash, type TrashItem } from '@/core/services/trash';
import { matchesQuery } from '@/core/utils/search';
import { FilterBar } from '@/ui/FilterBar';
import { Segmented } from '@/ui/Segmented';
import { showToast } from '@/ui/toast';
import { useShowMore } from '@/ui/useShowMore';

/** 同一次操作刪除的，刪除時間完全相同 */
const batchOf = (item: TrashItem) => `${item.collection} ${item.deletedAt}`;

export function TrashPage() {
  const navigate = useNavigate();
  const { items, error } = useTrash();
  const [query, setQuery] = useState('');
  const [chosenKind, setKind] = useState('all');
  const [busy, setBusy] = useState(false);
  const search = useDeferredValue(query);

  const all = useMemo(() => items ?? [], [items]);
  const kinds = [...new Set(all.map((x) => x.kind))];
  const kind = kinds.includes(chosenKind) ? chosenKind : 'all';
  const found = all.filter(
    (x) => (kind === 'all' || x.kind === kind) && (!search.trim() || matchesQuery([x.title, x.info, x.body].join('\n'), search)),
  );
  const { visible, more } = useShowMore(found, `${kind} ${search}`);
  const batches = useMemo(() => {
    const map = new Map<string, TrashItem[]>();
    for (const item of all) map.set(batchOf(item), [...(map.get(batchOf(item)) ?? []), item]);
    return map;
  }, [all]);

  const restore = async (list: TrashItem[]) => {
    setBusy(true);
    try {
      await restoreItems(list);
      const [first] = list;
      showToast(list.length > 1 ? `已還原 ${list.length} 筆` : `已還原「${first!.title}」`, {
        label: '查看',
        run: async () => void navigate(list.length > 1 ? first!.to.split('?')[0]! : first!.to),
      });
    } catch (e) {
      showToast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">最近刪除</h1>
      <p className="mt-1 text-sm text-muted">還原後，標籤與關聯也會一起回來。單獨移除的圖片只保留 30 天。</p>
      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
      {items && all.length === 0 && <p className="mt-8 text-muted">沒有刪除過的內容。</p>}
      {all.length > 0 && (
        <>
          <div className="mt-4">
            <FilterBar label="搜尋刪除的內容" query={query} onQueryChange={setQuery} />
          </div>
          {kinds.length > 1 && (
            <div className="mt-3">
              <Segmented
                label="種類"
                options={[
                  { value: 'all', label: '全部', count: all.length },
                  ...kinds.map((value) => ({ value, label: value, count: all.filter((x) => x.kind === value).length })),
                ]}
                value={kind}
                onChange={setKind}
              />
            </div>
          )}
          {found.length === 0 && <p role="status" className="mt-6 text-muted">找不到符合的內容。</p>}
          <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface empty:hidden">
            {visible.map((item, i) => {
              const batch = batches.get(batchOf(item))!;
              const isFirst = i === 0 || batchOf(visible[i - 1]!) !== batchOf(item);
              return (
                <li key={`${item.collection} ${item.id}`}>
                  {batch.length > 1 && isFirst && (
                    <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line bg-raised pl-4 text-sm">
                      <span>一起刪除的 {batch.length} 筆{item.kind}</span>
                      <button type="button" disabled={busy} onClick={() => void restore(batch)} className="min-h-12 shrink-0 px-4 text-accent disabled:opacity-50">
                        全部還原
                      </button>
                    </div>
                  )}
                  <div className="flex items-start">
                    <div className="min-w-0 flex-1 py-3 pl-4">
                      <p className="line-clamp-2 break-words">{item.title}</p>
                      {item.body && <p className="mt-0.5 truncate text-sm text-muted">{item.body.slice(0, 200)}</p>}
                      <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted">
                        <span>{item.kind}</span>
                        {item.info && <span className="max-w-full truncate">{item.info}</span>}
                        <span className="tabular-nums">{format(new Date(item.deletedAt), 'yyyy/MM/dd HH:mm')} 刪除</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void restore([item])}
                      aria-label={`還原「${item.title}」`}
                      className="min-h-12 shrink-0 px-4 text-sm text-accent disabled:opacity-50"
                    >
                      還原
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {more}
        </>
      )}
    </div>
  );
}
