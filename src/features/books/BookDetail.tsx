import { lazy, Suspense, useState } from 'react';
import { BOOK_STATUSES, pageError, setBookStatus, setCurrentPage } from '@/core/services/books';
import { useBooks } from '@/core/store';
import type { Book } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button, inputClass } from '@/ui/Button';
import { NumberField } from '@/ui/NumberField';
import { Progress } from '@/ui/Progress';
import { Segmented } from '@/ui/Segmented';
import { TagField } from '@/ui/TagPicker';
import { showToast } from '@/ui/toast';
import { Excerpts } from './Excerpts';
import { Rating } from './Rating';

const RichText = lazy(() => import('@/ui/RichText').then((m) => ({ default: m.RichText })));

export function BookDetail({ book, onDone }: { book: Book; onDone: () => void }) {
  const [author, setAuthor] = useState(book.author);
  const [error, setError] = useState('');
  const { update, remove, restore } = useBooks.getState();
  const report = (e: Error) => setError(e.message);
  const save = (patch: Partial<Book>) => void update(book.id, patch).then(() => setError(''), report);

  const removeBook = async () => {
    try {
      await remove(book.id);
      onDone();
      showToast(`已刪除「${book.title}」`, { label: '復原', run: () => restore(book.id) });
    } catch (e) {
      report(e as Error);
    }
  };

  return (
    <div className="space-y-6">
      <AutoSaveText label="書名" value={book.title} onSave={(title) => update(book.id, { title })} />
      <label className="block text-sm">
        作者
        <input
          value={author}
          onChange={(e) => {
            setAuthor(e.target.value);
            save({ author: e.target.value.trim() });
          }}
          autoComplete="off"
          className={`mt-2 ${inputClass}`}
        />
      </label>

      <section>
        <h3 className="text-sm">書況</h3>
        <Segmented
          label="書況"
          options={BOOK_STATUSES}
          value={book.status}
          onChange={(status) => void setBookStatus(book.id, status).catch(report)}
        />
        {book.status !== 'want' && (
          <div className="mt-3 flex gap-3">
            <DateField label="開始日" value={book.startedOn} onChange={(startedOn) => save({ startedOn })} />
            {book.status === 'done' && (
              <DateField label="讀完日" value={book.finishedOn} onChange={(finishedOn) => save({ finishedOn })} />
            )}
          </div>
        )}
      </section>

      {book.status !== 'done' && (
        <section aria-label="進度">
          <div className="flex gap-3">
            <NumberField
              label="讀到第幾頁"
              value={book.currentPage || null}
              check={(page) => pageError(page ?? 0, book.totalPages)}
              onSave={(page) => setCurrentPage(book.id, page ?? 0)}
            />
            <NumberField
              label="總頁數"
              value={book.totalPages}
              check={(total) => (total === 0 ? '總頁數要大於 0，或留空。' : pageError(book.currentPage, total))}
              onSave={(totalPages) => update(book.id, { totalPages })}
            />
          </div>
          {book.totalPages !== null && <Progress done={book.currentPage} total={book.totalPages} />}
          {book.totalPages !== null && book.currentPage === book.totalPages && (
            <Button className="mt-3" onClick={() => void setBookStatus(book.id, 'done').catch(report)}>
              標為讀完
            </Button>
          )}
        </section>
      )}

      <Rating value={book.rating} onChange={(rating) => save({ rating })} />
      <Excerpts book={book} />
      <Suspense fallback={<div className="h-48 text-sm text-muted">心得載入中…</div>}>
        <RichText label="心得" value={book.noteHtml} onSave={(noteHtml) => update(book.id, { noteHtml })} />
      </Suspense>
      <TagField value={book.tagIds} onChange={(tagIds) => update(book.id, { tagIds }).catch(report)} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button variant="danger" className="-ml-4" onClick={removeBook}>刪除這本書</Button>
    </div>
  );
}

function DateField({ label, value, onChange }: { label: string; value: string | null; onChange: (value: string | null) => void }) {
  return (
    <label className="block max-w-48 min-w-0 flex-1 text-sm">
      {label}
      <input
        type="date"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        className={`mt-2 min-w-0 appearance-none ${inputClass}`}
      />
    </label>
  );
}
