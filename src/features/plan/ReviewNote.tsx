import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  doneIn, findReview, isWritten, previousKey, QUESTIONS, saveReview, shortDate, type ReviewPeriod,
} from '@/core/services/reviewNotes';
import { useBooks, useCourses, useGoals, useProjects, useReviews, useTasks } from '@/core/store';
import { AutoSaveText } from '@/ui/AutoSaveText';

const NAMES = { week: { now: '這一週', before: '上一週' }, month: { now: '這個月', before: '上個月' }, year: { now: '這一年', before: '前一年' } };
const LIMIT = 30;

/** 三個問題的回顧，旁邊列出這段期間完成的事。使用時請加 key，換期間時才會重新載入內容 */
export function ReviewNote({ period, periodKey }: { period: ReviewPeriod; periodKey: string }) {
  const reviews = useReviews((s) => s.items);
  const sources = {
    tasks: useTasks((s) => s.items), projects: useProjects((s) => s.items), goals: useGoals((s) => s.items),
    books: useBooks((s) => s.items), courses: useCourses((s) => s.items),
  };
  const [showAll, setShowAll] = useState(false);
  const [params] = useSearchParams();
  const section = useRef<HTMLElement>(null);
  const focused = params.has('review'); // 從今日頁的提醒或搜尋過來，直接捲到這裡
  useEffect(() => {
    if (!focused) return;
    // 換頁時版型會先捲回最上面，等它做完再捲
    const timer = setTimeout(() => section.current?.scrollIntoView?.({ block: 'start' }));
    return () => clearTimeout(timer);
  }, [focused]);

  const review = findReview(reviews, period, periodKey);
  // 只在打開頁面時決定，否則寫下第一個字清單就收合，版面會跳動
  const [startOpen] = useState(() => !isWritten(review));
  const before = findReview(reviews, period, previousKey(period, periodKey));
  // 月和年的里程碑、書與課程，上方的回顧已經列出，這裡只補待辦
  const done = doneIn(sources, period, periodKey).filter((item) => period === 'week' || item.kind === '待辦');
  const shown = showAll ? done : done.slice(0, LIMIT);
  const name = NAMES[period];

  return (
    <section ref={section} className="mt-10 scroll-mt-6">
      <h2 className="text-lg font-semibold">回顧筆記</h2>
      <p className="mt-1 text-sm text-muted">想到什麼寫什麼，可以只回答一題。會自動儲存。</p>
      {before?.next && (
        <div className="mt-4 rounded-xl border border-line bg-surface p-4">
          <p className="text-sm text-muted">{name.before}想調整的事</p>
          <p className="mt-1 break-words whitespace-pre-line">{before.next}</p>
        </div>
      )}
      {done.length > 0 && (
        <details open={startOpen} className="mt-4 rounded-xl border border-line bg-surface">
          <summary className="min-h-11 cursor-pointer px-4 py-3">{name.now}完成了 {done.length} 件{period === 'week' ? '事' : '待辦'}</summary>
          <ul className="px-4 pb-2">
            {shown.map((item) => (
              <li key={item.id}>
                <Link to={item.to} state={{ canGoBack: true }} className="flex min-h-11 items-start gap-3 py-2 hover:underline">
                  <span className="w-12 shrink-0 text-sm leading-6 text-muted">{item.kind}</span>
                  <span className="min-w-0 flex-1 break-words">{item.title}</span>
                  <span className="shrink-0 text-sm leading-6 text-muted tabular-nums">{shortDate(item.date)}</span>
                </Link>
              </li>
            ))}
          </ul>
          {done.length > LIMIT && !showAll && (
            <button type="button" onClick={() => setShowAll(true)} className="min-h-11 px-4 text-sm text-accent">
              顯示全部 {done.length} 件
            </button>
          )}
        </details>
      )}
      <div className="mt-4 space-y-4">
        {QUESTIONS.map(({ field, label }) => (
          <AutoSaveText
            key={field}
            label={label}
            multiline
            optional
            value={review?.[field] ?? ''}
            onSave={(text) => saveReview(period, periodKey, { [field]: text })}
          />
        ))}
      </div>
    </section>
  );
}
