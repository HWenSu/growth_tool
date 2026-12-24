import type { Habit } from '@/core/types';
import { WEEKDAY_NAMES } from '@/core/utils/date';
import { Segmented } from '@/ui/Segmented';

type Frequency = Habit['frequency'];

const DEFAULTS: Record<Frequency['type'], Frequency> = {
  daily: { type: 'daily' },
  weekdays: { type: 'weekdays', days: [1, 2, 3, 4, 5] },
  timesPerWeek: { type: 'timesPerWeek', times: 3 },
};

export function FrequencyField({ value, onChange }: { value: Frequency; onChange: (value: Frequency) => void }) {
  return (
    <section>
      <h3 className="text-sm">頻率</h3>
      <div className="mt-1">
        <Segmented
          label="頻率"
          options={[
            { value: 'daily', label: '每天' },
            { value: 'weekdays', label: '固定星期' },
            { value: 'timesPerWeek', label: '每週幾次' },
          ]}
          value={value.type}
          onChange={(type) => type !== value.type && onChange(DEFAULTS[type])}
        />
      </div>
      {value.type === 'weekdays' && (
        <div role="group" aria-label="星期" className="mt-2 grid grid-cols-7 gap-1">
          {WEEKDAY_NAMES.map((name, i) => {
            const day = i + 1;
            const on = value.days.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-label={`週${name}`}
                aria-pressed={on}
                // 至少要保留一天
                disabled={on && value.days.length === 1}
                onClick={() =>
                  onChange({ type: 'weekdays', days: on ? value.days.filter((d) => d !== day) : [...value.days, day].sort() })
                }
                className={`min-h-11 rounded-lg border ${on ? 'border-accent bg-raised' : 'border-line text-muted'}`}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}
      {value.type === 'timesPerWeek' && (
        <div role="group" aria-label="每週次數" className="mt-2 grid grid-cols-7 gap-1">
          {WEEKDAY_NAMES.map((_, i) => {
            const times = i + 1;
            const on = value.times === times;
            return (
              <button
                key={times}
                type="button"
                aria-label={`${times} 次`}
                aria-pressed={on}
                onClick={() => onChange({ type: 'timesPerWeek', times })}
                className={`min-h-11 rounded-lg border tabular-nums ${on ? 'border-accent bg-raised' : 'border-line text-muted'}`}
              >
                {times}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
