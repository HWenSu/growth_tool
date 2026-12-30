import { useId, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { useNavigate } from 'react-router';
import { create } from 'zustand';
import { captureWithImages } from '@/core/services/ideas';
import { takeTags } from '@/core/utils/quickParse';
import { Button, inputClass } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { imageFilesOf } from '@/ui/imageFiles';
import { isComposing, useShortcut } from '@/ui/keyboard';
import { showToast } from '@/ui/toast';

const useCapture = create(() => ({ open: false }));
export const openCapture = () => useCapture.setState({ open: true });
export const isCapturing = () => useCapture.getState().open;
const close = () => useCapture.setState({ open: false });

/** 還沒存的文字先記著，不小心關掉或手機重新載入時不會不見 */
const DRAFT_KEY = 'growth-os:captureDraft';
const readDraft = () => {
  try {
    return localStorage.getItem(DRAFT_KEY) ?? '';
  } catch {
    return '';
  }
};
const writeDraft = (text: string) => {
  try {
    if (text) localStorage.setItem(DRAFT_KEY, text);
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // 草稿只是輔助，存不了不影響輸入
  }
};

/** 放在版型裡一次即可 */
export function QuickCapture() {
  useShortcut('c', 'KeyC', openCapture);
  const open = useCapture((s) => s.open);
  return open ? <CaptureDialog /> : null;
}

function CaptureDialog() {
  const titleId = useId();
  const navigate = useNavigate();
  const [text, setText] = useState(readDraft);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  // 觸控裝置的鍵盤沒有 Shift+Enter，所以 Enter 保留為換行，用按鈕儲存
  const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;

  const { tags } = takeTags(text);

  const change = (value: string) => {
    setText(value);
    writeDraft(value);
  };
  const save = async () => {
    if ((!text.trim() && files.length === 0) || busy) return;
    setBusy(true);
    try {
      const { errors } = await captureWithImages(text, files);
      writeDraft('');
      close();
      showToast(errors.length > 0 ? `已存到收件匣，但有 ${errors.length} 張圖片沒加成功` : '已存到收件匣', { label: '查看', run: async () => void navigate('/inbox') });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog
      labelledBy={titleId}
      onClose={close}
      className="mx-auto mt-[calc(1rem+env(safe-area-inset-top))] mb-auto w-[calc(100%-2rem)] max-w-xl rounded-xl border border-line-strong p-4 md:mt-[15vh]"
    >
      <form
        onPaste={(e) => {
          const pasted = imageFilesOf(e.clipboardData);
          if (pasted.length === 0) return;
          e.preventDefault();
          setFiles([...files, ...pasted]);
        }}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <h2 id={titleId} className="font-semibold">
          快速記錄
        </h2>
        <textarea
          data-autofocus
          value={text}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || isComposing(e)) return;
            if (e.metaKey || e.ctrlKey || (!touch && !e.shiftKey)) {
              e.preventDefault();
              void save();
            }
          }}
          rows={4}
          aria-label="想法內容"
          placeholder="現在想到什麼？"
          className={`mt-3 field-sizing-content max-h-[40dvh] min-h-28 py-2 ${inputClass}`}
        />
        {tags.length > 0 && <p role="status" className="mt-2 text-sm text-muted">會加上標籤 {tags.map((t) => `#${t}`).join('、')}</p>}
        {files.length > 0 && (
          <p role="status" className="mt-2 flex items-center gap-2 text-sm text-muted">
            已選 {files.length} 張圖片
            <button type="button" onClick={() => setFiles([])} className="min-h-11 px-2 text-accent">清除</button>
          </p>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          aria-label="選擇圖片"
          onChange={(e) => {
            const chosen = [...(e.target.files ?? [])];
            e.target.value = '';
            setFiles([...files, ...chosen]);
          }}
          className="hidden"
        />
        {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        <div className="mt-3 flex items-center justify-end gap-3">
          <button
            type="button"
            aria-label="加入圖片"
            onClick={() => fileInput.current?.click()}
            className="mr-auto flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-text"
          >
            <ImagePlus size={20} aria-hidden />
          </button>
          {!touch && <p className="text-sm text-muted">Enter 儲存，Shift+Enter 換行</p>}
          <Button onClick={close}>關閉</Button>
          <Button type="submit" variant="primary" disabled={busy || (!text.trim() && files.length === 0)}>
            {busy ? '處理中…' : '儲存'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
