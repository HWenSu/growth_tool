import { useEffect, useEffectEvent, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { ImagePlus, Images } from 'lucide-react';
import { addImageIdeas, hasCaption, imagesByOwner, tileRatio, toColumns } from '@/core/services/imageIdeas';
import { firstLine } from '@/core/services/links';
import { useAttachments, useIdeas, useTags } from '@/core/store';
import type { Attachment, Idea } from '@/core/types';
import { Button } from '@/ui/Button';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { imageFilesOf } from '@/ui/imageFiles';
import { StoredImage } from '@/ui/StoredImage';
import { TagLabels } from '@/ui/TagLabels';
import { showToast } from '@/ui/toast';
import { useMediaQuery } from '@/ui/useMediaQuery';
import { useShowMore } from '@/ui/useShowMore';

/** 圖片牆：所有附有圖片的靈感，已封存的除外 */
export function Gallery({ onOpen }: { onOpen: (id: string) => void }) {
  const images = imagesByOwner(useAttachments((s) => s.items));
  const ideas = useIdeas((s) => s.items).filter((i) => i.status !== 'archived' && images.has(i.id));
  const tags = useTags((s) => s.items);
  const { filtered, filterKey, bar } = useListFilter(ideas, tags, (i) => i.content);
  const newestFirst = [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const { visible, more } = useShowMore(newestFirst, filterKey, '張');
  const medium = useMediaQuery('(min-width: 768px)');
  const large = useMediaQuery('(min-width: 1280px)');
  const columns = toColumns(visible, large ? 4 : medium ? 3 : 2, (i) => tileRatio(images.get(i.id)![0]!) + 0.2);

  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const activeTags = tags.filter((t) => bar.selected.includes(t.id));

  const add = async (files: File[]) => {
    if (files.length === 0 || busy) return;
    setBusy(true);
    try {
      const result = await addImageIdeas(files, bar.selected);
      setErrors(result.errors);
      if (result.ids.length > 0) {
        bar.onQueryChange(''); // 確保看得到剛加入的圖片
        showToast(`已加入 ${result.ids.length} 張`, { label: '復原', run: () => useIdeas.getState().removeMany(result.ids) });
      }
    } catch (e) {
      setErrors([(e as Error).message]);
    }
    setBusy(false);
  };
  const choose = (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    void add(files);
  };

  // 在頁面任何地方貼上；抽屜或快速記錄打開時由它們自己處理
  const onPaste = useEffectEvent((e: ClipboardEvent) => {
    if (document.querySelector('dialog[open]')) return;
    const files = imageFilesOf(e.clipboardData);
    if (files.length === 0) return;
    e.preventDefault();
    void add(files);
  });
  useEffect(() => {
    const listener = (e: ClipboardEvent) => onPaste(e);
    window.addEventListener('paste', listener);
    return () => window.removeEventListener('paste', listener);
  }, []);

  const onDragOver = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    setDragging(true);
  };
  const onDrop = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault(); // 否則瀏覽器會直接打開圖片，離開這個頁面
    setDragging(false);
    void add([...e.dataTransfer.files].filter((f) => f.type.startsWith('image/')));
  };

  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDragging(false)}
      onDrop={onDrop}
      className={`mt-4 min-h-[60dvh] rounded-xl ${dragging ? 'outline-2 outline-offset-8 outline-accent outline-dashed' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="primary" disabled={busy} onClick={() => fileInput.current?.click()} className="inline-flex items-center gap-2">
          <ImagePlus size={18} aria-hidden />
          {busy ? '處理中…' : '加入圖片'}
        </Button>
        <p className="hidden text-sm text-muted md:block">也可以直接貼上，或把圖片拖進來</p>
      </div>
      <input ref={fileInput} type="file" accept="image/*" multiple aria-label="選擇圖片" onChange={choose} className="hidden" />
      {activeTags.length > 0 && (
        <p className="mt-2 text-sm text-muted">現在加入的圖片會標上 {activeTags.map((t) => t.name).join('、')}</p>
      )}
      {errors.length > 0 && (
        <div role="alert" className="mt-2 text-sm text-danger">
          {errors.map((text, i) => <p key={i}>{text}</p>)}
        </div>
      )}
      {ideas.length === 0 ? (
        <p className="mt-8 text-muted">還沒有圖片。看到喜歡的配色、版面或動線，截圖貼進來。</p>
      ) : (
        <>
          <div className="mt-4 max-w-2xl">
            <FilterBar label="搜尋圖片" {...bar} />
          </div>
          {newestFirst.length === 0 && <p className="mt-6 text-muted">沒有符合的圖片。</p>}
          <div className="mt-4 flex items-start gap-3 md:gap-4">
            {columns.map((column, i) => (
              <ul key={i} className="min-w-0 flex-1 space-y-3 md:space-y-4">
                {column.map((idea) => <Tile key={idea.id} idea={idea} images={images.get(idea.id)!} onOpen={() => onOpen(idea.id)} />)}
              </ul>
            ))}
          </div>
          {more}
        </>
      )}
    </div>
  );
}

function Tile({ idea, images, onOpen }: { idea: Idea; images: Attachment[]; onOpen: () => void }) {
  const cover = images[0]!;
  const caption = firstLine(idea.content);
  return (
    <li>
      <button type="button" onClick={onOpen} className="group block w-full text-left">
        <span
          style={{ aspectRatio: 1 / tileRatio(cover) }}
          className="relative block overflow-hidden rounded-lg border border-line bg-raised group-hover:border-line-strong"
        >
          <StoredImage thumb image={cover} alt={hasCaption(idea) ? '' : caption} className="size-full object-cover object-top" />
          {images.length > 1 && (
            <span className="absolute right-1.5 bottom-1.5 inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface px-2 py-0.5 text-sm">
              <Images size={14} role="img" aria-label="共" />{images.length}<span className="sr-only">張</span>
            </span>
          )}
        </span>
        {hasCaption(idea) && <span className="mt-1.5 line-clamp-2 text-sm break-words">{caption}</span>}
        <span className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted empty:hidden"><TagLabels tagIds={idea.tagIds} /></span>
      </button>
    </li>
  );
}
