import { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { create } from 'zustand';
import { captureIdea } from '@/core/services/ideas';
import { Button, inputClass } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { isComposing } from '@/ui/keyboard';
import { showToast } from '@/ui/toast';

const useCapture = create(() => ({ open: false }));
export const openCapture = () => useCapture.setState({ open: true });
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

/** 在任何頁面按 C 開啟；正在打字或已有對話框時不觸發 */
function useShortcut() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // 注音輸入法下 key 會是「ㄏ」，所以也檢查實體按鍵
      if (e.key.toLowerCase() !== 'c' && e.code !== 'KeyC') return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement;
      if (target.isContentEditable || target.closest?.('input, textarea, select')) return;
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      openCapture();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

/** 放在版型裡一次即可 */
export function QuickCapture() {
  useShortcut();
  const open = useCapture((s) => s.open);
  return open ? <CaptureDialog /> : null;
}

function CaptureDialog() {
  const titleId = useId();
  const navigate = useNavigate();
  const [text, setText] = useState(readDraft);
  const [error, setError] = useState('');
  // 觸控裝置的鍵盤沒有 Shift+Enter，所以 Enter 保留為換行，用按鈕儲存
  const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;

  const change = (value: string) => {
    setText(value);
    writeDraft(value);
  };
  const save = async () => {
    if (!text.trim()) return;
    try {
      await captureIdea(text);
      writeDraft('');
      close();
      showToast('已存到收件匣', { label: '查看', run: async () => void navigate('/inbox') });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Dialog
      labelledBy={titleId}
      onClose={close}
      className="mx-auto mt-[calc(1rem+env(safe-area-inset-top))] mb-auto w-[calc(100%-2rem)] max-w-xl rounded-xl border border-line-strong p-4 md:mt-[15vh]"
    >
      <form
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
        {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        <div className="mt-3 flex items-center justify-end gap-3">
          {!touch && <p className="mr-auto text-sm text-muted">Enter 儲存，Shift+Enter 換行</p>}
          <Button onClick={close}>關閉</Button>
          <Button type="submit" variant="primary" disabled={!text.trim()}>
            儲存
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
