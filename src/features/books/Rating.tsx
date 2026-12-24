import { Star } from 'lucide-react';

const SCORES = [1, 2, 3, 4, 5] as const;

export function Rating({ value, onChange }: { value: number | null; onChange: (value: number | null) => void }) {
  return (
    <fieldset>
      <legend className="text-sm">評分</legend>
      <div className="mt-1 -ml-2.5 flex items-center">
        {SCORES.map((n) => (
          <label key={n} className="flex size-11 cursor-pointer items-center justify-center rounded-lg has-focus-visible:outline-2 has-focus-visible:outline-accent">
            <input
              type="radio"
              name="rating"
              checked={value === n}
              onChange={() => onChange(n)}
              aria-label={`${n} 顆星`}
              className="sr-only"
            />
            <Star size={24} aria-hidden className={value !== null && n <= value ? 'fill-warning text-warning' : 'text-muted'} />
          </label>
        ))}
        {value !== null && (
          <button type="button" onClick={() => onChange(null)} className="min-h-11 px-3 text-sm text-muted hover:text-text">
            清除
          </button>
        )}
      </div>
    </fieldset>
  );
}
