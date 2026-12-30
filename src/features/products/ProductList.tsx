import { formatMoney } from '@/core/services/money';
import { addProduct, hourlyRate, PRODUCT_STATUSES, useProductTotals, type ProductTotals } from '@/core/services/products';
import { useProducts, useTags } from '@/core/store';
import type { Product } from '@/core/types';
import { htmlToText } from '@/core/utils/text';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { TagLabels } from '@/ui/TagLabels';

/** 產品數量不多，直接依狀態分組，一眼看完目前手上有什麼 */
export function ProductList({ onOpen }: { onOpen: (id: string) => void }) {
  const products = useProducts((s) => s.items);
  const tags = useTags((s) => s.items);
  const totals = new Map(useProductTotals().map((t) => [t.productId, t]));
  const { filtered, isFiltering, bar } = useListFilter(products, tags, (p) => [p.title, p.pitch, htmlToText(p.noteHtml)].join('\n'));
  const groups = PRODUCT_STATUSES.map((status) => ({
    ...status,
    items: filtered
      .filter((p) => p.status === status.value)
      .sort((a, b) => totals.get(b.id)!.net - totals.get(a.id)!.net || b.createdAt.localeCompare(a.createdAt)),
  })).filter((g) => g.items.length > 0);

  return (
    <>
      <div className="mt-4">
        <QuickAddForm label="新產品" onAdd={addProduct} />
      </div>
      {products.length === 0 ? (
        <p className="mt-8 text-muted">還沒有產品。先記下一個構想，例如你重複做過三次以上的元件或模板。</p>
      ) : (
        <>
          <div className="mt-4">
            <FilterBar label="搜尋產品" {...bar} />
          </div>
          {isFiltering && groups.length === 0 && <p className="mt-6 text-muted">沒有符合的產品。</p>}
          {groups.map((group) => (
            <section key={group.value} className="mt-6">
              <h2 className="font-semibold">
                {group.label}
                <span className="ml-2 font-normal text-muted tabular-nums">{group.items.length}</span>
              </h2>
              <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface">
                {group.items.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => onOpen(p.id)} className="block min-h-12 w-full px-4 py-3 text-left">
                      <ProductRow product={p} totals={totals.get(p.id)!} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </>
  );
}

function ProductRow({ product, totals }: { product: Product; totals: ProductTotals }) {
  const rate = hourlyRate(totals);
  const hasMoney = totals.income > 0 || totals.expense > 0;
  return (
    <>
      <span className="flex justify-between gap-3">
        <span className="min-w-0 break-words">{product.title}</span>
        {hasMoney && <span className="shrink-0 tabular-nums">{formatMoney(totals.net)}</span>}
      </span>
      <span className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted empty:hidden">
        {product.pitch && <span className="min-w-0 truncate">{product.pitch}</span>}
        {product.price !== null && <span className="tabular-nums">售價 {formatMoney(product.price)}</span>}
        {hasMoney && rate !== null && <span className="tabular-nums">每小時 {formatMoney(rate)}</span>}
        <TagLabels tagIds={product.tagIds} />
      </span>
    </>
  );
}
