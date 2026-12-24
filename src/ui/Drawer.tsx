import { useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Dialog } from './Dialog';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** 詳情抽屜：桌面從右側滑出，手機為全螢幕 */
export function Drawer({ title, onClose, children }: Props) {
  const titleId = useId();
  return (
    <Dialog
      labelledBy={titleId}
      onClose={onClose}
      className="drawer m-0 ml-auto h-dvh max-h-none w-full max-w-none md:w-[28rem] md:border-l md:border-line"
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
    </Dialog>
  );
}
