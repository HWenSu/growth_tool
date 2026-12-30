import { ChevronLeft, ChevronRight } from 'lucide-react';

interface Props {
  title: string;
  subtitle: string;
  unit: string;
  isCurrent: boolean;
  onShift: (step: 1 | -1) => void;
  onReset: () => void;
}

/** 前後切換週、月、年 */
export function PeriodNav({ title, subtitle, unit, isCurrent, onShift, onReset }: Props) {
  const button = (label: string, step: 1 | -1, Icon: typeof ChevronLeft) => (
    <button
      type="button"
      aria-label={label}
      onClick={() => onShift(step)}
      className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-text"
    >
      <Icon size={20} aria-hidden />
    </button>
  );
  return (
    <div className="mt-2 flex items-center gap-1">
      {button(`前一${unit}`, -1, ChevronLeft)}
      <div className="min-w-0 flex-1 text-center sm:flex-none sm:px-3">
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-muted tabular-nums empty:hidden">{subtitle}</p>
      </div>
      {button(`後一${unit}`, 1, ChevronRight)}
      {!isCurrent && (
        <button type="button" onClick={onReset} className="min-h-11 shrink-0 px-3 text-sm text-accent">
          回到{unit === '年' ? '今年' : `本${unit}`}
        </button>
      )}
    </div>
  );
}
