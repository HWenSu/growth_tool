import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { addChapters, chapterProgress, editChapters, reorderChapters, setChapterDone, setCourseStatus, type Chapter } from '@/core/services/courses';
import type { Course } from '@/core/types';
import { Button, inputClass } from '@/ui/Button';
import { InlineUndo } from '@/ui/InlineUndo';
import { Progress } from '@/ui/Progress';
import { DragHandle, Sortable, SortableItem } from '@/ui/Sortable';

const FOLD_MIN = 5;

/** 章節清單：可以一次貼上多行，逐章勾選 */
export function Chapters({ course }: { course: Course }) {
  const { chapters } = course;
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [undo, setUndo] = useState<{ text: string; run: (list: Chapter[]) => Chapter[] } | null>(null);
  // 只收起打開前就完成的，剛勾選的留在原位，才方便改回來
  const [folded, setFolded] = useState(() => new Set(chapters.filter((c) => c.done).map((c) => c.id)));
  const hidden = chapters.filter((c) => c.done && folded.has(c.id));
  const isFolded = hidden.length >= FOLD_MIN;
  const shown = isFolded ? chapters.filter((c) => !hidden.includes(c)) : chapters;

  const run = (action: Promise<unknown>) => void action.then(() => setError(''), (e: Error) => setError(e.message));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setText('');
    setError('');
    try {
      const ids = await addChapters(course.id, text);
      setUndo({ text: `已加入 ${ids.length} 章`, run: (list) => list.filter((c) => !ids.includes(c.id)) });
    } catch (err) {
      setText((now) => now || text);
      setError((err as Error).message);
    }
  };

  return (
    <section>
      <h3 className="text-sm">章節</h3>
      {chapters.length > 0 && <Progress {...chapterProgress(course)} />}
      {isFolded && (
        <button type="button" onClick={() => setFolded(new Set())} className="mt-1 min-h-11 text-sm text-accent">
          顯示之前完成的 {hidden.length} 章
        </button>
      )}
      {shown.length > 0 && (
        <Sortable
          ids={shown.map((c) => c.id)}
          titleOf={(id) => chapters.find((c) => c.id === id)?.title ?? ''}
          onReorder={(ids) => reorderChapters(course.id, ids)}
          disabled={shown.length < 2}
        >
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line">
            {shown.map((c) => (
              <ChapterRow
                key={c.id}
                chapter={c}
                sortable={shown.length > 1}
                onDone={(done) => run(setChapterDone(course.id, c.id, done))}
                onRename={(title) => run(editChapters(course.id, (list) => list.map((x) => (x.id === c.id ? { ...x, title } : x))))}
                onRemove={() => {
                  const index = chapters.indexOf(c);
                  setUndo({ text: `已移除 ${c.title}`, run: (list) => list.toSpliced(index, 0, c) });
                  run(editChapters(course.id, (list) => list.filter((x) => x.id !== c.id)));
                }}
              />
            ))}
          </ul>
        </Sortable>
      )}
      {undo && (
        <InlineUndo
          text={undo.text}
          onUndo={() => {
            run(editChapters(course.id, undo.run));
            setUndo(null);
          }}
        />
      )}
      <form onSubmit={submit} className="mt-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="新章節"
          placeholder="一行一章，可以一次貼上整份目錄"
          rows={2}
          className={`block field-sizing-content max-h-60 min-h-20 py-2 ${inputClass}`}
        />
        <Button type="submit" className="mt-2">新增章節</Button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {course.status !== 'done' && chapters.length > 0 && chapters.every((c) => c.done) && (
        <Button
          variant="primary"
          className="mt-3"
          onClick={() => run(setCourseStatus(course.id, 'done'))}
        >
          標為學完
        </Button>
      )}
    </section>
  );
}

interface RowProps {
  chapter: Chapter;
  sortable: boolean;
  onDone: (done: boolean) => void;
  onRename: (title: string) => void;
  onRemove: () => void;
}

function ChapterRow({ chapter, sortable, onDone, onRename, onRemove }: RowProps) {
  const [title, setTitle] = useState(chapter.title);
  return (
    <SortableItem id={chapter.id} className="flex items-start">
      {sortable && <DragHandle title={chapter.title} />}
      <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
        <input
          type="checkbox"
          checked={chapter.done}
          onChange={(e) => onDone(e.target.checked)}
          aria-label={`完成「${chapter.title}」`}
          className="size-5 accent-accent"
        />
      </label>
      {/* 用 textarea 讓長章節名稱可以換行，但不接受換行字元 */}
      <textarea
        value={title}
        rows={1}
        aria-label="章節名稱"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.preventDefault();
        }}
        onChange={(e) => {
          const next = e.target.value.replace(/\n/g, ' ');
          setTitle(next);
          if (next.trim()) onRename(next.trim());
        }}
        onBlur={() => setTitle(chapter.title)} // 清空後離開會回到原本的名稱
        className={`field-sizing-content min-h-11 min-w-0 flex-1 resize-none rounded-lg bg-transparent px-1 py-2.5 text-base ${chapter.done ? 'text-muted' : ''}`}
      />
      <button
        type="button"
        aria-label={`移除章節 ${chapter.title}`}
        onClick={onRemove}
        className="flex size-11 shrink-0 items-center justify-center text-muted hover:text-text"
      >
        <X size={16} aria-hidden />
      </button>
    </SortableItem>
  );
}
