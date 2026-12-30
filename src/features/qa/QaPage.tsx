import { useState } from 'react';
import { addQa, isAnswered } from '@/core/services/qa';
import { useQa, useTags } from '@/core/store';
import type { Qa } from '@/core/types';
import { htmlToText } from '@/core/utils/text';
import { Drawer } from '@/ui/Drawer';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { Segmented } from '@/ui/Segmented';
import { TagLabels } from '@/ui/TagLabels';
import { useOpenItem } from '@/ui/useOpenItem';
import { useShowMore } from '@/ui/useShowMore';
import { QaDetail } from './QaDetail';

type View = 'all' | 'open' | 'answered';

const VIEWS: { value: View; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'open', label: '待解答' },
  { value: 'answered', label: '已解答' },
];

const EMPTY: Record<View, string> = {
  all: '還沒有問答。',
  open: '沒有待解答的問題。',
  answered: '還沒有寫下解法的問題。',
};

export function QaPage() {
  const items = useQa((s) => s.items);
  const tags = useTags((s) => s.items);
  const [view, setView] = useState<View>('all');
  const { openId, open, close } = useOpenItem();
  const opened = items.find((q) => q.id === openId);
  const by = (v: View) => (v === 'all' ? items : items.filter((q) => isAnswered(q) === (v === 'answered')));
  const { filtered, filterKey, isFiltering, bar } = useListFilter(by(view), tags, (q) =>
    [q.question, htmlToText(q.answerHtml), ...q.links.flatMap((l) => [l.title, l.url])].join('\n'),
  );
  const newestFirst = [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const { visible, more } = useShowMore(newestFirst, `${view} ${filterKey}`);

  const add = async (question: string) => {
    await addQa({ question });
    if (view === 'answered') setView('all'); // 確保看得到剛記下的問題
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">問答</h1>
      <div className="mt-6">
        <QuickAddForm label="遇到的問題" onAdd={add} />
      </div>
      {items.length === 0 ? (
        <p className="mt-8 text-muted">還沒有問答。先記下問題，找到解法再補上，下次遇到直接搜尋。</p>
      ) : (
        <>
          <div className="mt-4">
            <Segmented
              label="問答範圍"
              options={VIEWS.map((v) => ({ ...v, count: by(v.value).length }))}
              value={view}
              onChange={setView}
            />
          </div>
          <div className="mt-2">
            <FilterBar label="搜尋問題與解法" {...bar} />
          </div>
          {newestFirst.length === 0 ? (
            <p className="mt-6 text-muted">{isFiltering ? '沒有符合的問答。' : EMPTY[view]}</p>
          ) : (
            <>
              <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
                {visible.map((q) => (
                  <li key={q.id}>
                    <button type="button" onClick={() => open(q.id)} className="block min-h-12 w-full px-4 py-3 text-left">
                      <QaRow qa={q} />
                    </button>
                  </li>
                ))}
              </ul>
              {more}
            </>
          )}
        </>
      )}
      {opened && (
        <Drawer title="問答" onClose={close}>
          <QaDetail key={opened.id} qa={opened} onDone={close} />
        </Drawer>
      )}
    </div>
  );
}

function QaRow({ qa }: { qa: Qa }) {
  const answer = htmlToText(qa.answerHtml);
  return (
    <>
      <span className="line-clamp-3 break-words">{qa.question}</span>
      {answer ? (
        <span className="mt-1 line-clamp-2 text-sm break-words text-muted">{answer}</span>
      ) : (
        <span className="mt-1 block text-sm text-warning">待解答</span>
      )}
      <span className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted empty:hidden">
        {qa.links.length > 0 && <span>{qa.links.length} 個來源</span>}
        <TagLabels tagIds={qa.tagIds} />
      </span>
    </>
  );
}
