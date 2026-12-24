import { useState } from 'react';
import { formatDuration } from '@/core/services/focus';
import { WEEKDAY_NAMES as WEEKDAYS } from '@/core/utils/date';

interface Props {
  days: { date: string; seconds: number }[];
  today: string;
}

/** 每日專注時數。點選或移到某一天會在上方顯示數字，手機沒有 hover 也能看 */
export function WeekChart({ days, today }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const max = Math.max(...days.map((d) => d.seconds));
  const index = Math.max(0, days.findIndex((d) => d.date === (selected ?? today)));
  const shown = days[index]!;

  return (
    <div className="mt-3">
      <p className="text-sm" aria-live="polite">
        週{WEEKDAYS[index]}
        {shown.date === today && '（今天）'}　{shown.seconds > 0 ? formatDuration(shown.seconds) : '沒有紀錄'}
      </p>
      <div role="group" aria-label="每日專注時數" className="mt-2 grid grid-cols-7" onMouseLeave={() => setSelected(null)}>
        {days.map((d, i) => (
          <button
            key={d.date}
            type="button"
            aria-label={`週${WEEKDAYS[i]} ${formatDuration(d.seconds)}`}
            aria-pressed={i === index}
            onMouseEnter={() => setSelected(d.date)}
            onFocus={() => setSelected(d.date)}
            onClick={() => setSelected(d.date)}
            className="group"
          >
            <span className="flex h-32 items-end justify-center border-b border-line-strong">
              <span
                className={`w-6 rounded-t bg-accent ${i === index ? '' : 'opacity-60'}`}
                // 有紀錄就至少看得到一小段
                style={{ height: d.seconds > 0 ? `max(3px, ${(d.seconds / max) * 100}%)` : 0 }}
              />
            </span>
            <span className={`block py-2 text-sm ${d.date === today ? 'font-semibold' : 'text-muted'}`}>{WEEKDAYS[i]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
