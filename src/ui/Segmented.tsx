interface Props<T extends string> {
  label: string;
  options: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
}

/** 單選的狀態篩選列；手機放不下時可以左右滑動 */
export function Segmented<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <div role="group" aria-label={label} className="-mx-4 flex gap-1 overflow-x-auto px-4 py-1 md:mx-0 md:px-0">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-10 shrink-0 rounded-lg px-3 text-sm ${
            o.value === value ? 'bg-raised font-medium' : 'text-muted hover:text-text'
          }`}
        >
          {o.label}
          {o.count !== undefined && <span className="ml-1.5 text-muted tabular-nums">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
