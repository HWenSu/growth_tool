import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { Link } from 'react-router';
import { addExcerpt, editExcerpts, type Excerpt } from '@/core/services/books';
import { findQuote, quoteFromBook } from '@/core/services/quotes';
import { useQuotes } from '@/core/store';
import type { Book } from '@/core/types';
import { Button, inputClass } from '@/ui/Button';
import { InlineUndo } from '@/ui/InlineUndo';

const toPage = (text: string) => (/^\d{1,6}$/.test(text.trim()) ? Number(text.trim()) : null);

/** 核心摘錄：書裡值得留下的段落，可以附上頁碼 */
export function Excerpts({ book }: { book: Book }) {
  const [error, setError] = useState('');
  const [removed, setRemoved] = useState<{ item: Excerpt; index: number } | null>(null);
  const edit = (change: (list: Excerpt[]) => Excerpt[]) =>
    editExcerpts(book.id, change).then(() => setError(''), (e: Error) => setError(e.message));

  return (
    <section>
      <h3 className="text-sm">
        核心摘錄
        {book.excerpts.length > 0 && <span className="ml-2 text-muted tabular-nums">{book.excerpts.length}</span>}
      </h3>
      {book.excerpts.length > 0 && (
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
          {book.excerpts.map((item, index) => (
            <ExcerptRow
              key={item.id}
              item={item}
              onQuote={() => void quoteFromBook(book, item.text).then(() => setError(''), (e: Error) => setError(e.message))}
              onChange={(patch) => void edit((list) => list.map((x) => (x.id === item.id ? { ...x, ...patch } : x)))}
              onRemove={() => {
                setRemoved({ item, index });
                void edit((list) => list.filter((x) => x.id !== item.id));
              }}
            />
          ))}
        </ul>
      )}
      {removed && (
        <InlineUndo
          text="已移除摘錄"
          onUndo={() => {
            void edit((list) => list.toSpliced(removed.index, 0, removed.item));
            setRemoved(null);
          }}
        />
      )}
      <NewExcerpt bookId={book.id} />
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </section>
  );
}

interface RowProps {
  item: Excerpt;
  onQuote: () => void;
  onChange: (patch: Partial<Excerpt>) => void;
  onRemove: () => void;
}

function ExcerptRow({ item, onQuote, onChange, onRemove }: RowProps) {
  const quote = findQuote(useQuotes((s) => s.items), item.text);
  const [text, setText] = useState(item.text);
  return (
    <li className="flex items-start">
      <div className="min-w-0 flex-1 py-1 pl-1">
        <textarea
          value={text}
          aria-label="摘錄內容"
          rows={1}
          onChange={(e) => {
            setText(e.target.value);
            if (e.target.value.trim()) onChange({ text: e.target.value.trim() });
          }}
          onBlur={() => setText(item.text)} // 清空後離開會回到原本的內容
          className="block field-sizing-content min-h-11 w-full resize-none rounded-lg bg-transparent px-2 py-2 text-base"
        />
        <p className="flex min-h-11 items-center gap-4 px-2 text-sm text-muted">
          {item.page !== null && <span>第 {item.page} 頁</span>}
          {quote ? (
            <Link to={`/quotes?open=${quote.id}`} state={{ canGoBack: true }} className="flex min-h-11 items-center">
              已收進金句
            </Link>
          ) : (
            <button type="button" onClick={onQuote} className="min-h-11 text-accent">收進金句</button>
          )}
        </p>
      </div>
      <button
        type="button"
        aria-label={`移除摘錄 ${item.text.slice(0, 20)}`}
        onClick={onRemove}
        className="flex size-11 shrink-0 items-center justify-center text-muted hover:text-text"
      >
        <X size={16} aria-hidden />
      </button>
    </li>
  );
}

function NewExcerpt({ bookId }: { bookId: string }) {
  const [text, setText] = useState('');
  const [page, setPage] = useState('');
  const [error, setError] = useState('');
  const draft = useRef({ text: '', page: '' });
  useEffect(() => {
    draft.current = { text, page };
  }, [text, page]);
  // 還沒按新增就關掉時也存起來，抄了一大段不會不見
  useEffect(
    () => () => {
      const { text, page } = draft.current;
      if (text.trim()) addExcerpt(bookId, text, toPage(page)).catch(() => {}); // 書剛被刪除時不用存
    },
    [bookId],
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return setError('請輸入摘錄內容。');
    if (page.trim() && toPage(page) === null) return setError('頁碼請輸入數字，或留空。');
    try {
      draft.current = { text: '', page: '' }; // 存檔途中關掉也不會重複新增
      await addExcerpt(bookId, text, toPage(page));
      setText('');
      setPage('');
      setError('');
    } catch (err) {
      draft.current = { text, page };
      setError((err as Error).message);
    }
  };

  return (
    <form onSubmit={submit} className="mt-2">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="新摘錄"
        placeholder="抄下或貼上一段"
        rows={2}
        className={`block field-sizing-content min-h-20 py-2 ${inputClass}`}
      />
      <div className="mt-2 flex gap-3">
        <input
          value={page}
          onChange={(e) => setPage(e.target.value)}
          inputMode="numeric"
          autoComplete="off"
          aria-label="摘錄頁碼"
          placeholder="頁碼（選填）"
          className={`min-w-0 flex-1 ${inputClass}`}
        />
        <Button type="submit">新增摘錄</Button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </form>
  );
}
