import { useEffect, useId, useState } from 'react';
import { X } from 'lucide-react';
import { loadImage, loadThumb } from '@/core/sync/images';
import type { Attachment } from '@/core/types';
import { Dialog } from './Dialog';

/** 放大檢視圖片 */
export function ImageViewer({ image, onClose }: { image: Attachment; onClose: () => void }) {
  const titleId = useId();
  // 整頁截圖這類長圖，依寬度顯示並往下捲，縮成一頁高會看不清楚
  const [tall, setTall] = useState(false);
  return (
    <Dialog labelledBy={titleId} onClose={onClose} className="m-auto max-h-[95dvh] max-w-[95vw] overflow-auto rounded-xl">
      <h2 id={titleId} className="sr-only">
        {image.name}
      </h2>
      <StoredImage
        image={image}
        onLoad={(img) => setTall(img.naturalHeight > img.naturalWidth * 2.2)}
        className={tall ? 'w-[min(95vw,64rem)]' : 'max-h-[95dvh] max-w-full object-contain'}
      />
      <button
        type="button"
        onClick={onClose}
        aria-label="關閉圖片"
        className="fixed top-4 right-4 flex size-11 items-center justify-center rounded-full border border-line-strong bg-surface"
      >
        <X size={20} aria-hidden />
      </button>
    </Dialog>
  );
}

/** 讀出圖片並顯示；這台裝置沒有時會從雲端下載 */
interface Props {
  image: Attachment;
  className: string;
  alt?: string;
  /** 圖很多時用小圖，省記憶體 */
  thumb?: boolean;
  onLoad?: (image: HTMLImageElement) => void;
}

export function StoredImage({ image, className, alt = image.name, thumb = false, onLoad }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (image.storage === 'remote') return setSrc(image.ref);
    let url: string | undefined;
    let cancelled = false;
    (thumb ? loadThumb : loadImage)(image.ref).then(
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
  }, [image.storage, image.ref, thumb]);

  if (missing) return <span className="block p-2 text-sm text-muted">找不到圖片</span>;
  return src ? <img src={src} alt={alt} onLoad={(e) => onLoad?.(e.currentTarget)} className={className} /> : null;
}
