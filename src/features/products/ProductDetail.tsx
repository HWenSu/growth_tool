import { lazy, Suspense, useState } from 'react';
import { X } from 'lucide-react';
import { Link } from 'react-router';
import { formatDuration } from '@/core/services/focus';
import { formatMoney, sortMoney } from '@/core/services/money';
import {
  createProjectFor, hourlyRate, linkProject, PRODUCT_STATUSES, setProductStatus, unlinkProject, useProductTotals,
} from '@/core/services/products';
import { projectStatusLabel } from '@/core/services/projects';
import { useMoney, useProducts, useProjects } from '@/core/store';
import type { Product } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button, inputClass } from '@/ui/Button';
import { DateField } from '@/ui/DateField';
import { LinkList } from '@/ui/LinkList';
import { NumberField } from '@/ui/NumberField';
import { RelatedItems } from '@/ui/RelatedItems';
import { TagField } from '@/ui/TagPicker';
import { showToast } from '@/ui/toast';
import { useOpenItem } from '@/ui/useOpenItem';
import { useToday } from '@/ui/useToday';
import { EntryForm } from './EntryForm';
import { EntryList } from './EntryList';
import { Stats } from './Stats';

const RichText = lazy(() => import('@/ui/RichText').then((m) => ({ default: m.RichText })));
const RECENT = 5;

export function ProductDetail({ product, onDone }: { product: Product; onDone: () => void }) {
  const [error, setError] = useState('');
  const { update, remove, restore } = useProducts.getState();
  const report = (e: Error) => setError(e.message);
  const run = (task: Promise<unknown>) => void task.then(() => setError(''), report);

  const removeProduct = async () => {
    try {
      await remove(product.id);
      onDone();
      showToast(`已刪除「${product.title}」`, { label: '復原', run: () => restore(product.id) });
    } catch (e) {
      report(e as Error);
    }
  };

  return (
    <div className="space-y-6">
      <AutoSaveText label="名稱" value={product.title} onSave={(title) => update(product.id, { title })} />
      <AutoSaveText label="給誰用、解決什麼" multiline compact optional value={product.pitch} onSave={(pitch) => update(product.id, { pitch })} />
      <div className="flex flex-wrap gap-3">
        <label className="block min-w-32 flex-1 text-sm">
          狀態
          <select value={product.status} onChange={(e) => run(setProductStatus(product.id, e.target.value as Product['status']))} className={`mt-2 ${inputClass}`}>
            {PRODUCT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <NumberField label="售價（台幣）" money value={product.price} onSave={(price) => update(product.id, { price })} />
      </div>
      {(product.launchedOn || product.status === 'selling') && (
        <DateField label="上架日" value={product.launchedOn} onChange={(launchedOn) => run(update(product.id, { launchedOn }))} />
      )}
      <Results product={product} />
      <Projects product={product} run={run} />
      <LinkList title="販售頁面" links={product.links} onSave={(links) => update(product.id, { links })} read={() => useProducts.getState().items.find((x) => x.id === product.id)?.links} />
      <Suspense fallback={<div className="h-48 text-sm text-muted">備註載入中…</div>}>
        <RichText label="備註" value={product.noteHtml} onSave={(noteHtml) => update(product.id, { noteHtml })} />
      </Suspense>
      <TagField value={product.tagIds} onChange={(tagIds) => run(update(product.id, { tagIds }))} />
      <RelatedItems item={product} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div>
        <Button variant="danger" className="-ml-4" onClick={removeProduct}>刪除產品</Button>
        <p className="text-sm text-muted">刪除產品不會刪除收支紀錄和專案。</p>
      </div>
    </div>
  );
}

/** 累計成果與記帳。還沒開始賣的先收合記帳表單，畫面才不會太長 */
function Results({ product }: { product: Product }) {
  const today = useToday();
  const { open } = useOpenItem();
  const [expanded, setExpanded] = useState(false);
  const totals = useProductTotals().find((t) => t.productId === product.id)!;
  const entries = sortMoney(useMoney((s) => s.items).filter((m) => m.productId === product.id));
  const rate = hourlyRate(totals);
  return (
    <section>
      <h3 className="mb-2 text-sm">目前成果</h3>
      <Stats
        items={[
          { label: '累計淨利', value: formatMoney(totals.net), note: totals.expense > 0 ? `支出 ${formatMoney(totals.expense)}` : undefined },
          { label: '投入時間', value: formatDuration(totals.seconds), note: rate !== null && entries.length > 0 ? `每小時 ${formatMoney(rate)}` : undefined },
        ]}
      />
      {entries.length > 0 && <EntryList entries={entries.slice(0, expanded ? undefined : RECENT)} onOpen={open} showProduct={false} />}
      {entries.length > RECENT && !expanded && (
        <button type="button" onClick={() => setExpanded(true)} className="min-h-11 text-sm text-accent">顯示全部 {entries.length} 筆</button>
      )}
      <details className="mt-1">
        <summary className="min-h-11 cursor-pointer py-3 text-sm text-accent">記一筆收入或支出</summary>
        <EntryForm date={today} productId={product.id} />
      </details>
    </section>
  );
}

function Projects({ product, run }: { product: Product; run: (task: Promise<unknown>) => void }) {
  const projects = useProjects((s) => s.items);
  const products = useProducts((s) => s.items);
  const taken = new Set(products.flatMap((p) => p.projectIds));
  const linked = projects.filter((p) => product.projectIds.includes(p.id));
  const options = projects.filter((p) => !taken.has(p.id)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return (
    <section>
      <h3 className="text-sm">製作專案</h3>
      <p className="mt-1 text-sm text-muted">專注時選這些專案，時間就會算進投入時間。</p>
      {linked.length > 0 && (
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
          {linked.map((p) => (
            <li key={p.id} className="flex items-center">
              <Link to={`/projects?open=${p.id}`} state={{ canGoBack: true }} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-2 pl-3 text-accent">
                <span className="min-w-0 flex-1 break-words">{p.title}</span>
                <span className="shrink-0 text-sm text-muted">{projectStatusLabel(p.status)}</span>
              </Link>
              <button type="button" aria-label={`移除 ${p.title}`} onClick={() => run(unlinkProject(product.id, p.id))} className="flex size-11 shrink-0 items-center justify-center text-muted hover:text-text">
                <X size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap gap-3">
        {options.length > 0 && (
          <select aria-label="連結現有專案" value="" onChange={(e) => run(linkProject(product.id, e.target.value))} className={`min-w-40 flex-1 ${inputClass}`}>
            <option value="" disabled>連結現有專案</option>
            {options.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        )}
        {linked.length === 0 && <Button onClick={() => run(createProjectFor(product.id))}>建立製作專案</Button>}
      </div>
    </section>
  );
}
