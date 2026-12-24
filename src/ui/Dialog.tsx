import { useLayoutEffect, useRef, type ReactNode } from 'react';

interface Props {
  labelledBy: string;
  onClose: () => void;
  className: string;
  children: ReactNode;
}

/**
 * 對話框的共用底層，需要時才渲染（{open && <Dialog>…}）。
 * 使用瀏覽器內建的 dialog，焦點鎖定與關閉後焦點回到原位都由瀏覽器處理。
 * 內容若有 data-autofocus 的元素，開啟時會聚焦在它上面。
 */
export function Dialog({ labelledBy, onClose, className, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  // 用 useLayoutEffect 才會在元素移除「之前」關閉，瀏覽器才能把焦點還給原本的按鈕；
  // 手機也需要在點擊的當下聚焦，鍵盤才會自動彈出
  useLayoutEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault(); // 由外層移除元件，避免瀏覽器與 React 狀態不一致
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose(); // 點到背景
      }}
      className={`bg-surface text-text backdrop:bg-black/50 ${className}`}
    >
      {children}
    </dialog>
  );
}
