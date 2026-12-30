import { useState } from 'react';
import { Star } from 'lucide-react';
import { addBook, BOOK_STATUSES, finishedInYear, sortBooks } from '@/core/services/books';
import { useBooks, useTags } from '@/core/store';
import type { Book } from '@/core/types';
import { htmlToText } from '@/core/utils/text';
import { Drawer } from '@/ui/Drawer';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { Progress } from '@/ui/Progress';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { Segmented } from '@/ui/Segmented';
import { TagLabels } from '@/ui/TagLabels';
import { useOpenItem } from '@/ui/useOpenItem';
import { useShowMore } from '@/ui/useShowMore';
import { useToday } from '@/ui/useToday';
import { BookDetail } from './BookDetail';

const EMPTY: Record<Book['status'], string> = {
  reading: '目前沒有在讀的書。',
  want: '想讀清單是空的。',
  done: '還沒有讀完的書。',
};

export function BooksPage() {
  const books = useBooks((s) => s.items);
  const tags = useTags((s) => s.items);
  const year = useToday().slice(0, 4);
  const by = (status: Book['status']) => books.filter((b) => b.status === status);
  const [view, setView] = useState<Book['status']>(() => (by('reading').length > 0 ? 'reading' : 'want'));
  const { openId, open, close } = useOpenItem();
  const opened = books.find((b) => b.id === openId);
  const { filtered, filterKey, isFiltering, bar } = useListFilter(by(view), tags, (b) =>
    [b.title, b.author, htmlToText(b.noteHtml), ...b.excerpts.map((x) => x.text)].join('\n'),
  );
  const shown = sortBooks(filtered, view);
  const { visible, more } = useShowMore(shown, `${view} ${filterKey}`);

  const add = async (title: string) => {
    await addBook(title);
    setView('want'); // 確保看得到剛加入的書
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">閱讀</h1>
      <div className="mt-6">
        <QuickAddForm label="書名" onAdd={add} />
      </div>
      {books.length === 0 ? (
        <p className="mt-8 text-muted">還沒有書。先加入一本想讀的，作者和頁數之後再補。</p>
      ) : (
        <>
          <div className="mt-4">
            <Segmented
              label="書況"
              options={BOOK_STATUSES.map((s) => ({ ...s, count: by(s.value).length }))}
              value={view}
              onChange={setView}
            />
          </div>
          <div className="mt-2">
            <FilterBar label="搜尋書籍" {...bar} />
          </div>
          {view === 'done' && !isFiltering && shown.length > 0 && (
            <p className="mt-4 text-sm text-muted">今年讀完 {finishedInYear(books, year)} 本</p>
          )}
          {shown.length === 0 ? (
            <p className="mt-6 text-muted">{isFiltering ? '沒有符合的書。' : EMPTY[view]}</p>
          ) : (
            <>
              <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
                {visible.map((b) => (
                  <li key={b.id}>
                    <button type="button" onClick={() => open(b.id)} className="block min-h-12 w-full px-4 py-3 text-left">
                      <BookRow book={b} />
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
        <Drawer title="閱讀" onClose={close}>
          <BookDetail key={opened.id} book={opened} onDone={close} />
        </Drawer>
      )}
    </div>
  );
}

function BookRow({ book }: { book: Book }) {
  return (
    <>
      <span className="block break-words">{book.title}</span>
      <span className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted empty:hidden">
        {book.author && <span className="min-w-0 truncate">{book.author}</span>}
        {book.rating !== null && (
          <span className="flex items-center gap-1 tabular-nums">
            <Star size={14} role="img" aria-label="評分" className="fill-warning text-warning" />
            {book.rating}
          </span>
        )}
        {book.status === 'done' && book.finishedOn && <span>{book.finishedOn.replaceAll('-', '/')} 讀完</span>}
        {book.excerpts.length > 0 && <span>{book.excerpts.length} 則摘錄</span>}
        <TagLabels tagIds={book.tagIds} />
      </span>
      {book.status === 'reading' &&
        (book.totalPages !== null ? (
          <Progress done={book.currentPage} total={book.totalPages} />
        ) : (
          book.currentPage > 0 && <span className="mt-1 block text-sm text-muted">讀到第 {book.currentPage} 頁</span>
        ))}
    </>
  );
}
