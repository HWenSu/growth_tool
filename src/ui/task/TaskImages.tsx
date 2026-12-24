import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { attachImage } from '@/core/images';
import { useAttachments } from '@/core/store';
import { loadImage } from '@/core/sync/images';
import type { Attachment } from '@/core/types';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { InlineUndo } from '@/ui/InlineUndo';

export function TaskImages({ taskId }: { taskId: string }) {
  const images = useAttachments((s) => s.items).filter((a) => a.ownerId === taskId);
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [removed, setRemoved] = useState<Attachment | null>(null);
  const [viewing, setViewing] = useState<Attachment | null>(null);
  const { remove, restore } = useAttachments.getState();
  const report = (e: Error) => setError(e.message);

  const choose = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    setBusy(true);
    setError('');
    // 逐張處理：其中一張失敗，其他張仍會加入
    for (const file of files) {
      await attachImage('task', taskId, file).catch((err: Error) => setError(`${file.name}：${err.message}`));
    }
    setBusy(false);
  };

  return (
    <section>
      <h3 className="text-sm">圖片</h3>
      {images.length > 0 && (
        <ul className="mt-2 grid grid-cols-3 gap-2">
          {images.map((image) => (
            <li key={image.id} className="relative">
              <button
                type="button"
                onClick={() => setViewing(image)}
                aria-label={`放大 ${image.name}`}
                className="block aspect-square w-full overflow-hidden rounded-lg border border-line bg-raised"
              >
                <StoredImage image={image} className="size-full object-cover" />
              </button>
              <button
                type="button"
                aria-label={`移除 ${image.name}`}
                onClick={() => remove(image.id).then(() => setRemoved(image), report)}
                className="absolute top-0 right-0 flex size-11 items-start justify-end p-1.5"
              >
                <span className="flex size-6 items-center justify-center rounded-full border border-line-strong bg-surface">
                  <X size={14} aria-hidden />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {removed && (
        <InlineUndo text={`已移除 ${removed.name}`} onUndo={() => restore(removed.id).then(() => setRemoved(null), report)} />
      )}
      <Button disabled={busy} onClick={() => fileInput.current?.click()} className="mt-2 inline-flex items-center gap-2">
        <ImagePlus size={18} aria-hidden />
        {busy ? '處理中…' : '加入圖片'}
      </Button>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        aria-label="選擇圖片"
        onChange={choose}
        className="hidden"
      />
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {viewing && <Viewer image={viewing} onClose={() => setViewing(null)} />}
    </section>
  );
}

function Viewer({ image, onClose }: { image: Attachment; onClose: () => void }) {
  const titleId = useId();
  return (
    <Dialog labelledBy={titleId} onClose={onClose} className="m-auto max-h-[95dvh] max-w-[95vw] overflow-hidden rounded-xl">
      <h2 id={titleId} className="sr-only">
        {image.name}
      </h2>
      <StoredImage image={image} className="max-h-[95dvh] max-w-full object-contain" />
      <button
        type="button"
        onClick={onClose}
        aria-label="關閉圖片"
        className="absolute top-2 right-2 flex size-11 items-center justify-center rounded-full border border-line-strong bg-surface"
      >
        <X size={20} aria-hidden />
      </button>
    </Dialog>
  );
}

/** 讀出圖片並顯示；這台裝置沒有時會從雲端下載 */
function StoredImage({ image, className }: { image: Attachment; className: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (image.storage === 'remote') return setSrc(image.ref);
    let url: string | undefined;
    let cancelled = false;
    loadImage(image.ref).then(
      (blob) => {
        if (cancelled) return;
        if (!blob) return setMissing(true);
        url = URL.createObjectURL(blob);
        setSrc(url);
      },
      () => setMissing(true),
    );
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url); // 釋放記憶體
    };
  }, [image.storage, image.ref]);

  if (missing) return <span className="block p-2 text-sm text-muted">找不到圖片</span>;
  return src ? <img src={src} alt={image.name} className={className} /> : null;
}
