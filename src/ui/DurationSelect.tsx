import { DURATIONS } from '@/core/services/estimates';
import { formatDuration } from '@/core/services/focus';
import { inputClass } from './Button';

interface Props {
  label: string;
  /** 分鐘 */
  value: number | null;
  onChange: (minutes: number | null) => void;
  empty: string;
}

export function DurationSelect({ label, value, onChange, empty }: Props) {
  const options = value && !DURATIONS.includes(value) ? [...DURATIONS, value].sort((a, b) => a - b) : DURATIONS;
  return (
    <label className="block min-w-0 flex-1 text-sm">
      {label}
      <select value={value ?? ''} onChange={(e) => onChange(Number(e.target.value) || null)} className={`mt-2 ${inputClass}`}>
        <option value="">{empty}</option>
        {options.map((m) => <option key={m} value={m}>{formatDuration(m * 60)}</option>)}
      </select>
    </label>
  );
}
