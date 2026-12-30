import { useEffect } from 'react';
import { create } from 'zustand';

interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => Promise<void> };
}

const useToast = create<{ toast: Toast | null }>(() => ({ toast: null }));
const DURATION = 7000;
let nextId = 0;

/** 顯示短暫提示，可附一個動作，例如刪除後的「復原」 */
export function showToast(text: string, action?: Toast['action']) {
  useToast.setState({ toast: { id: nextId++, text, action } });
}

export const hideToast = () => useToast.setState({ toast: null });

/** 放在版型裡一次即可 */
export function Toaster() {
  const toast = useToast((s) => s.toast);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(hideToast, DURATION);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <>
      {/* 手機版在頁尾留出空間，提示才不會蓋住最下面的連結 */}
      {toast && <div aria-hidden className="h-16 md:hidden" />}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex justify-center md:bottom-6"
      >
        {toast && (
          <div className="pointer-events-auto flex min-h-12 max-w-full items-center rounded-lg border border-line-strong bg-raised pl-4 text-sm shadow-lg">
            <span className="min-w-0 truncate pr-4">{toast.text}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  const { run } = toast.action!;
                  hideToast();
                  run().catch((e: Error) => showToast(e.message));
                }}
                className="min-h-12 shrink-0 px-4 font-medium text-accent"
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
