import { useState, type FormEvent } from 'react';
import { addQuote, splitSource } from '@/core/services/quotes';
import { useQuotes, useTags } from '@/core/store';
import { htmlToText } from '@/core/utils/text';
import { Button, inputClass } from '@/ui/Button';
import { Drawer } from '@/ui/Drawer';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { TagLabels } from '@/ui/TagLabels';
import { useOpenItem } from '@/ui/useOpenItem';
import { useShowMore } from '@/ui/useShowMore';
import { QuoteDetail } from './QuoteDetail';

export function QuotesPage() {
  const quotes = useQuotes((s) => s.items);
  const tags = useTags((s) => s.items);
  const { openId, open, close } = useOpenItem();
  const opened = quotes.find((q) => q.id === openId);
  const { filtered, filterKey, bar } = useListFilter(quotes, tags, (q) => [q.text, q.source, htmlToText(q.noteHtml)].join('\n'));
  const newestFirst = [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const { visible, more } = useShowMore(newestFirst, filterKey);

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">金句</h1>
      <NewQuote />
      {quotes.length === 0 ? (
        <p className="mt-8 text-muted">還沒有金句。抄下一句喜歡的，也可以從「閱讀」的核心摘錄收進來。每天會在今日頁顯示一則。</p>
      ) : (
        <>
          <div className="mt-6">
            <FilterBar label="搜尋金句" {...bar} />
          </div>
          {newestFirst.length === 0 ? (
            <p className="mt-6 text-muted">沒有符合的金句。</p>
          ) : (
            <>
              <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
                {visible.map((q) => (
                  <li key={q.id}>
                    <button type="button" onClick={() => open(q.id)} className="block min-h-12 w-full px-4 py-4 text-left">
                      <span className="line-clamp-6 leading-relaxed break-words whitespace-pre-line">{q.text}</span>
                      <span className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-muted empty:hidden">
                        {q.source && <span className="min-w-0 break-words">{q.source}</span>}
                        <TagLabels tagIds={q.tagIds} />
                      </span>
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
        <Drawer title="金句" onClose={close}>
          <QuoteDetail key={opened.id} quote={opened} onDone={close} />
        </Drawer>
      )}
    </div>
  );
}

function NewQuote() {
  const [text, setText] = useState('');
  const [source, setSource] = useState('');
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return setError('請輸入句子。');
    // 已經另外填了出處，就完整保留句子
    const input = source.trim() ? { text, source: source.trim() } : splitSource(text);
    setText('');
    setSource('');
    setError('');
    try {
      await addQuote(input);
    } catch (err) {
      setText((now) => now || text);
      setSource((now) => now || source);
      setError((err as Error).message);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="新金句"
        placeholder="抄下或貼上一句"
        rows={2}
        className={`field-sizing-content min-h-20 py-2 ${inputClass}`}
      />
      <div className="mt-2 flex gap-3">
        <input
          value={source}
          onChange={(e) => setSource(e.target.value)}
          aria-label="新金句的出處"
          placeholder="出處（選填）"
          autoComplete="off"
          className={`min-w-0 flex-1 ${inputClass}`}
        />
        <Button type="submit" variant="primary">新增</Button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </form>
  );
}
