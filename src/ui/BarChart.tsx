import { useRef, useState, type KeyboardEvent } from 'react';

export interface Bar {
  key: string;
  label: string;
  name: string;
  value: number;
}

interface Props {
  label: string;
  bars: Bar[];
  format: (value: number) => string;
  /** 今天、本月等要標示的那一格 */
  current?: string;
}

/**
 * 單一數列的長條圖。點選、滑過或用方向鍵移到某一格，數字會顯示在上方，手機沒有 hover 也能看。
 * 整張圖只佔一個 Tab 停留點，格數多時鍵盤才不會卡住。
 */
export function BarChart({ label, bars, format, current }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const group = useRef<HTMLDivElement>(null);
  const max = Math.max(...bars.map((b) => b.value));
  const index = Math.max(0, bars.findIndex((b) => b.key === (selected ?? current)));
  const shown = bars[index]!;
  const dense = bars.length > 12;

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = Math.min(Math.max(index + step, 0), bars.length - 1);
    group.current?.querySelectorAll('button')[next]?.focus();
  };

  return (
    <div className="mt-3">
      <p className="text-sm" aria-live="polite">
        {shown.name}　{shown.value > 0 ? format(shown.value) : '沒有紀錄'}
      </p>
      <div
        ref={group}
        role="group"
        aria-label={label}
        className="mt-2 grid"
        style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}
        onMouseLeave={() => setSelected(null)}
        onKeyDown={onKeyDown}
      >
        {bars.map((b, i) => (
          <button
            key={b.key}
            type="button"
            tabIndex={i === index ? 0 : -1}
            aria-label={`${b.name} ${format(b.value)}`}
            aria-pressed={i === index}
            onMouseEnter={() => setSelected(b.key)}
            onFocus={() => setSelected(b.key)}
            onClick={() => setSelected(b.key)}
          >
            <span className="flex h-32 items-end justify-center border-b border-line-strong px-px">
              <span
                className={`w-full max-w-6 rounded-t bg-accent ${i === index ? '' : 'opacity-60'}`}
                // 有紀錄就至少看得到一小段
                style={{ height: b.value > 0 ? `max(3px, ${(b.value / max) * 100}%)` : 0 }}
              />
            </span>
            <span className={`flex justify-center py-2 text-sm whitespace-nowrap tabular-nums ${b.key === current ? 'font-semibold' : 'text-muted'}`}>
              {/* 格子太窄時只標 1、5、10…，保留空白維持高度 */}
              {!dense || i === 0 || (i + 1) % 5 === 0 ? b.label : '\u00a0'}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
