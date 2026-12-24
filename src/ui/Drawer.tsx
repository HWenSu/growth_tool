import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * 詳情抽屜：桌面從右側滑出，手機為全螢幕。
 * 需要時才渲染它（{selected && <Drawer>…}）。
 * 使用瀏覽器內建的 dialog，Esc 關閉、焦點鎖定與關閉後回到原位都由瀏覽器處理。
 */
export function Drawer({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // 用 useLayoutEffect 才會在元素移除「之前」關閉，瀏覽器才能把焦點還給原本的按鈕
  useLayoutEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault(); // 由外層移除元件，避免瀏覽器與 React 狀態不一致
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose(); // 點到背景
      }}
      className="drawer m-0 ml-auto h-dvh max-h-none w-full max-w-none bg-surface text-text backdrop:bg-black/50 md:w-[28rem] md:border-l md:border-line"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line pt-[env(safe-area-inset-top)] pl-4 md:pl-6">
          <h2 id={titleId} className="truncate py-3 text-lg font-semibold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className="m-1 flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-text"
          >
            <X size={20} aria-hidden />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] md:p-6">
          {children}
        </div>
      </div>
    </dialog>
  );
}
