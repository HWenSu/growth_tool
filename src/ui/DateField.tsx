import { inputClass } from './Button';

interface Props {
  label: string;
  value: string | null;
  onChange: (value: string | null) => unknown;
}

export function DateField({ label, value, onChange }: Props) {
  return (
    <label className="block max-w-48 min-w-0 flex-1 text-sm">
      {label}
      <input
        type="date"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        className={`mt-2 min-w-0 appearance-none ${inputClass}`}
      />
    </label>
  );
}
