import { useState } from 'react';
import { Link } from 'react-router';
import { relatedItems } from '@/core/services/related';
import { SEARCH_TYPES, useSearchItems } from '@/core/services/search';

const COUNT = 5;
const MAX = 30;

/** 標籤相同的其他內容，不需要自己建立連結 */
export function RelatedItems({ item }: { item: { id: string; tagIds: string[] } }) {
  const all = useSearchItems();
  const [expanded, setExpanded] = useState(false);
  const related = relatedItems(all, item, MAX);
  if (related.length === 0) return null;
  return (
    <section>
      <h3 className="text-sm">標籤相同的內容</h3>
      <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
        {related.slice(0, expanded ? MAX : COUNT).map((r) => (
          <li key={r.id}>
            <Link to={r.to} state={{ canGoBack: true }} className="flex min-h-11 items-start gap-3 px-3 py-2.5 text-accent">
              <span className="shrink-0 text-sm leading-6 text-muted">{SEARCH_TYPES.find((t) => t.value === r.type)!.label}</span>
              <span className="line-clamp-2 min-w-0 flex-1 break-words">{r.title}</span>
            </Link>
          </li>
        ))}
      </ul>
      {related.length > COUNT && !expanded && (
        <button type="button" onClick={() => setExpanded(true)} className="min-h-11 text-sm text-accent">再顯示 {related.length - COUNT} 則</button>
      )}
    </section>
  );
}
