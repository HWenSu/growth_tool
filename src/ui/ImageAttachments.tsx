import { useRef, useState, type ChangeEvent } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { useAttachments } from '@/core/store';
import type { Attachment } from '@/core/types';
import { Button } from '@/ui/Button';
import { InlineUndo } from '@/ui/InlineUndo';
import { ImageViewer, StoredImage } from '@/ui/StoredImage';

interface Props {
  ownerId: string;
  onAttach: (file: File) => Promise<unknown>;
  /** 圖片是主角時放大顯示，否則排成小格子 */
  large?: boolean;
}

/** 某筆資料的圖片附件：加入、放大、移除 */
export function ImageAttachments({ ownerId, onAttach, large = false }: Props) {
  const images = useAttachments((s) => s.items).filter((a) => a.ownerId === ownerId);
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
      await onAttach(file).catch((err: Error) => setError(`${file.name}：${err.message}`));
    }
    setBusy(false);
  };

  return (
    <section>
      <h3 className="text-sm">圖片</h3>
      {images.length > 0 && (
        <ul className={`mt-2 grid gap-2 ${large ? '' : 'grid-cols-3'}`}>
          {images.map((image) => (
            <li key={image.id} className="relative">
              <button
                type="button"
                onClick={() => setViewing(image)}
                aria-label={`放大 ${image.name}`}
                className={`block w-full overflow-hidden rounded-lg border border-line bg-raised ${large ? 'min-h-24' : 'aspect-square'}`}
              >
                <StoredImage image={image} className={large ? 'max-h-[60dvh] w-full object-cover object-top' : 'size-full object-cover'} />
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
      {viewing && <ImageViewer image={viewing} onClose={() => setViewing(null)} />}
    </section>
  );
}
