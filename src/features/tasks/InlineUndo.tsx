interface Props {
  text: string;
  onUndo: () => void;
}

/** 抽屜內的復原提示。頁面底部的提示會被抽屜蓋住，所以改放在原地 */
export function InlineUndo({ text, onUndo }: Props) {
  return (
    <p role="status" className="mt-2 flex items-center gap-1 text-sm text-muted">
      <span className="min-w-0 truncate">{text}</span>
      <button type="button" onClick={onUndo} className="min-h-9 shrink-0 px-2 font-medium text-accent">
        復原
      </button>
    </p>
  );
}
