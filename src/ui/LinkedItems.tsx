import { Link } from 'react-router';
import type { LinkedItem } from '@/core/services/links';
import type { EntityType } from '@/core/types';

const LABELS: Partial<Record<EntityType, string>> = {
  idea: '靈感', project: '專案', task: '待辦', article: '文章', qa: '問答', book: '閱讀', quote: '金句',
};
/** 已經有頁面可以打開的種類 */
const PATHS: Partial<Record<EntityType, string>> = {
  idea: '/ideas', project: '/projects', task: '/tasks', article: '/articles', qa: '/qa', book: '/books', quote: '/quotes',
};

export function LinkedItems({ title, items }: { title: string; items: LinkedItem[] }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h3 className="text-sm">{title}</h3>
      <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
        {items.map((item) => {
          const content = (
            <>
              <span className="shrink-0 text-sm text-muted">{LABELS[item.type]}</span>
              <span className="min-w-0 flex-1 break-words">{item.title}</span>
            </>
          );
          const path = PATHS[item.type];
          const className = 'flex min-h-11 items-center gap-3 px-3 py-2';
          return (
            <li key={item.id}>
              {path ? (
                <Link to={`${path}?open=${item.id}`} state={{ canGoBack: true }} className={`${className} text-accent`}>{content}</Link>
              ) : (
                <div className={className}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
