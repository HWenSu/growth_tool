import { useRef, useState, type ChangeEvent } from 'react';
import { Check, ImagePlus, X } from 'lucide-react';
import { addCaseImage, CASE_SECTIONS, imagesOf, pickTaskImage, reorderImages, sectionOf, taskImagesOf } from '@/core/services/caseImages';
import { useAttachments, useTasks } from '@/core/store';
import type { Attachment } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button, inputClass } from '@/ui/Button';
import { InlineUndo } from '@/ui/InlineUndo';
import { DragHandle, Sortable, SortableItem } from '@/ui/Sortable';
import { ImageViewer, StoredImage } from '@/ui/StoredImage';

/** 逐張加入：其中一張失敗，其他張仍會加入。回傳錯誤訊息 */
export async function addFiles(projectId: string, files: File[]): Promise<string> {
  let message = '';
  for (const file of files) {
    await addCaseImage(projectId, file).catch((e: Error) => (message = `${file.name}：${e.message}`));
  }
  return message;
}

/** 案例的圖片：說明、放在哪一段與順序 */
export function CaseImages({ projectId }: { projectId: string }) {
  const attachments = useAttachments((s) => s.items);
  const images = imagesOf(attachments, projectId);
  const candidates = taskImagesOf(attachments, useTasks((s) => s.items).filter((t) => t.projectId === projectId));
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const [removed, setRemoved] = useState<Attachment | null>(null);
  const [viewing, setViewing] = useState<Attachment | null>(null);
  const { update, remove, restore } = useAttachments.getState();
  const report = (e: Error) => setError(e.message);

  const choose = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    setBusy(true);
    setError(await addFiles(projectId, files));
    setBusy(false);
  };
  const toggle = (image: Attachment) => {
    const used = images.find((i) => i.ref === image.ref);
    (used ? remove(used.id) : pickTaskImage(projectId, image)).then(() => setError(''), report);
  };

  return (
    <section>
      <h4 className="text-sm">圖片</h4>
      <p className="mt-1 text-sm text-muted">可以直接貼上截圖。下載時會放進選擇的段落。</p>
      {images.length > 0 && (
        <Sortable
          ids={images.map((i) => i.id)}
          titleOf={(id) => images.find((i) => i.id === id)?.name ?? ''}
          onReorder={(ids) => reorderImages(images, ids)}
          disabled={images.length < 2}
        >
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line">
            {images.map((image) => (
              <SortableItem key={image.id} id={image.id} className="flex items-start gap-1 py-3 pr-1 pl-3">
                <div className="w-24 shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewing(image)}
                    aria-label={`放大 ${image.name}`}
                    className="block aspect-[4/3] w-full overflow-hidden rounded-lg border border-line bg-raised"
                  >
                    <StoredImage image={image} className="size-full object-cover" />
                  </button>
                </div>
                <div className="min-w-0 flex-1 space-y-3 pl-2">
                  <label className="block text-sm">
                    放在
                    <select
                      value={sectionOf(image)}
                      onChange={(e) => update(image.id, { section: e.target.value }).catch(report)}
                      className={`mt-2 ${inputClass}`}
                    >
                      {CASE_SECTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                  </label>
                  <AutoSaveText label="圖片說明" optional value={image.caption} onSave={(caption) => update(image.id, { caption })} />
                </div>
                <div className="flex shrink-0 flex-col items-center">
                  <button
                    type="button"
                    aria-label={`移除 ${image.name}`}
                    onClick={() => remove(image.id).then(() => setRemoved(image), report)}
                    className="flex size-11 items-center justify-center text-muted hover:text-text"
                  >
                    <X size={16} aria-hidden />
                  </button>
                  {images.length > 1 && <DragHandle title={image.name} />}
                </div>
              </SortableItem>
            ))}
          </ul>
        </Sortable>
      )}
      {removed && (
        <InlineUndo text={`已移除 ${removed.name}`} onUndo={() => restore(removed.id).then(() => setRemoved(null), report)} />
      )}
      <div className="mt-3 flex flex-wrap gap-3">
        <Button disabled={busy} onClick={() => fileInput.current?.click()} className="inline-flex items-center gap-2">
          <ImagePlus size={18} aria-hidden />
          {busy ? '處理中…' : '加入圖片'}
        </Button>
        {candidates.length > 0 && (
          <Button aria-expanded={picking} onClick={() => setPicking(!picking)}>{picking ? '收起待辦圖片' : `從待辦挑選（${candidates.length}）`}</Button>
        )}
      </div>
      <input ref={fileInput} type="file" accept="image/*" multiple aria-label="選擇圖片" onChange={choose} className="hidden" />
      {picking && (
        <ul className="mt-3 grid grid-cols-3 gap-2">
          {candidates.map((image) => {
            const used = images.some((i) => i.ref === image.ref);
            return (
              <li key={image.id}>
                <button
                  type="button"
                  aria-pressed={used}
                  aria-label={`選用 ${image.name}`}
                  onClick={() => toggle(image)}
                  className={`relative block aspect-square w-full overflow-hidden rounded-lg border bg-raised ${used ? 'border-accent' : 'border-line'}`}
                >
                  <StoredImage image={image} className="size-full object-cover" />
                  {used && (
                    <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-accent text-on-accent">
                      <Check size={14} aria-hidden />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {viewing && <ImageViewer image={viewing} onClose={() => setViewing(null)} />}
    </section>
  );
}
