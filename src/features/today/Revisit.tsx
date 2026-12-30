import { useState } from 'react';
import { Link } from 'react-router';
import { memoriesOf } from '@/core/services/revisit';
import { useArticles, useBooks, useIdeas, useQa, useReviews } from '@/core/store';

/** 每天拿一則以前寫下的內容出來，避免存了就忘 */
export function Revisit({ today }: { today: string }) {
  const [skipped, setSkipped] = useState(0);
  const memories = memoriesOf(
    {
      books: useBooks((s) => s.items), articles: useArticles((s) => s.items), qa: useQa((s) => s.items),
      ideas: useIdeas((s) => s.items), reviews: useReviews((s) => s.items),
    },
    today,
  );
  const memory = memories[skipped % memories.length];
  if (!memory) return null;
  return (
    <section>
      <div className="mb-2 flex min-h-11 items-center justify-between">
        <h2 className="text-lg font-semibold">重溫</h2>
        {memories.length > 1 && (
          <button type="button" onClick={() => setSkipped(skipped + 1)} className="min-h-11 text-sm text-accent">換一則</button>
        )}
      </div>
      <Link to={memory.to} state={{ canGoBack: true }} className="block rounded-xl border border-line bg-surface p-4">
        <span className="block text-sm break-words text-muted">
          {memory.kind}
          {memory.source && `・${memory.source}`}
        </span>
        <span className="mt-1 line-clamp-5 leading-relaxed break-words whitespace-pre-line">{memory.text}</span>
      </Link>
    </section>
  );
}
