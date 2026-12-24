import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';

/** 注音、拼音選字時按的 Enter 不算送出。Safari 需要額外檢查 keyCode 229 */
export const isComposing = (e: ReactKeyboardEvent) => e.nativeEvent.isComposing || e.keyCode === 229;

/**
 * 全站單鍵快捷鍵；正在打字或已有對話框時不觸發。
 * 注音輸入法下 key 會變成注音符號，所以也要給實體按鍵的 code。
 */
export function useShortcut(key: string, code: string, run: () => void) {
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== key && (e.code !== code || e.shiftKey)) return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement;
      if (target.isContentEditable || target.closest?.('input, textarea, select')) return;
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      latest.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [key, code]);
}
