/** 幾個並排的重點數字 */
export function Stats({ items }: { items: { label: string; value: string; note?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3">
      {items.map((t) => (
        <div key={t.label} className="min-w-0 rounded-xl border border-line bg-surface p-4">
          <dt className="text-sm text-muted">{t.label}</dt>
          <dd className="mt-1 text-xl font-semibold break-words tabular-nums">{t.value}</dd>
          {t.note && <dd className="mt-1 text-sm text-muted tabular-nums">{t.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
