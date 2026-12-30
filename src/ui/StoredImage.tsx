import { useEffect, useId, useState } from 'react';
import { X } from 'lucide-react';
import { loadImage } from '@/core/sync/images';
import type { Attachment } from '@/core/types';
import { Dialog } from './Dialog';

/** 放大檢視圖片 */
export function ImageViewer({ image, onClose }: { image: Attachment; onClose: () => void }) {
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
export function StoredImage({ image, className }: { image: Attachment; className: string }) {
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
