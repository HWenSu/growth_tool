import { formatMoney, moneyKindLabel } from '@/core/services/money';
import { useProducts } from '@/core/store';
import type { Money } from '@/core/types';

/** 說明優先，沒有就顯示產品名稱；收入與支出用正負號區分，不只靠顏色 */
export function EntryList({ entries, onOpen, showProduct = true }: { entries: Money[]; onOpen: (id: string) => void; showProduct?: boolean }) {
  const products = useProducts((s) => s.items);
  return (
    <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface">
      {entries.map((m) => {
        const product = showProduct ? products.find((p) => p.id === m.productId)?.title : undefined;
        return (
          <li key={m.id}>
            <button type="button" onClick={() => onOpen(m.id)} className="flex min-h-12 w-full justify-between gap-3 px-4 py-3 text-left">
              <span className="min-w-0">
                <span className="block break-words">{m.note || product || moneyKindLabel(m.kind)}</span>
                <span className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted tabular-nums">
                  <span>{m.date.replaceAll('-', '/')}</span>
                  {m.note && product && <span className="min-w-0 break-words">{product}</span>}
                </span>
              </span>
              <span className="shrink-0 tabular-nums">
                <span className="sr-only">{moneyKindLabel(m.kind)} </span>
                {m.kind === 'income' ? '+' : '−'}{formatMoney(m.amount)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
