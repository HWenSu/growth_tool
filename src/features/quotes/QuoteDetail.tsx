import { lazy, Suspense, useState } from 'react';
import { useConvertedFrom, useInspired } from '@/core/services/links';
import { addInspiredIdea, RHETORIC } from '@/core/services/quotes';
import { ensureTag, findTagByName } from '@/core/services/tags';
import { useQuotes, useTags } from '@/core/store';
import type { Quote } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button, inputClass } from '@/ui/Button';
import { LinkedItems } from '@/ui/LinkedItems';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { RelatedItems } from '@/ui/RelatedItems';
import { TagField } from '@/ui/TagPicker';
import { showToast } from '@/ui/toast';

const RichText = lazy(() => import('@/ui/RichText').then((m) => ({ default: m.RichText })));

export function QuoteDetail({ quote, onDone }: { quote: Quote; onDone: () => void }) {
  const [source, setSource] = useState(quote.source);
  const [error, setError] = useState('');
  const from = useConvertedFrom('quote', quote.id);
  const ideas = useInspired('quote', quote.id);
  const { update, remove, restore } = useQuotes.getState();
  const report = (e: Error) => setError(e.message);

  const removeQuote = async () => {
    try {
      await remove(quote.id);
      onDone();
      showToast('已刪除金句', { label: '復原', run: () => restore(quote.id) });
    } catch (e) {
      report(e as Error);
    }
  };

  return (
    <div className="space-y-6">
      <AutoSaveText label="句子" multiline value={quote.text} onSave={(text) => update(quote.id, { text })} />
      <label className="block text-sm">
        出處
        <input
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            update(quote.id, { source: e.target.value.trim() }).catch(report);
          }}
          placeholder="作者、書名或網站"
          autoComplete="off"
          className={`mt-2 ${inputClass}`}
        />
      </label>
      <Rhetoric quote={quote} onError={report} />
      <TagField value={quote.tagIds} onChange={(tagIds) => update(quote.id, { tagIds }).catch(report)} />
      <section className="space-y-3">
        <LinkedItems title="啟發的靈感" items={ideas} />
        <QuickAddForm label="這句話讓我想到" variant="secondary" onAdd={(text) => addInspiredIdea(quote.id, text)} />
      </section>
      <Suspense fallback={<div className="h-48 text-sm text-muted">賞析載入中…</div>}>
        <RichText label="賞析" value={quote.noteHtml} onSave={(noteHtml) => update(quote.id, { noteHtml })} />
      </Suspense>
      <LinkedItems title="來自" items={from} />
      <RelatedItems item={quote} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button variant="danger" className="-ml-4" onClick={removeQuote}>刪除金句</Button>
    </div>
  );
}

/** 修辭就是一般的共用標籤，這裡只是省去打字 */
function Rhetoric({ quote, onError }: { quote: Quote; onError: (e: Error) => void }) {
  const tags = useTags((s) => s.items);

  const toggle = async (name: string) => {
    const tag = await ensureTag(name);
    const { items, update } = useQuotes.getState();
    const current = items.find((q) => q.id === quote.id)?.tagIds ?? [];
    const next = current.includes(tag.id) ? current.filter((x) => x !== tag.id) : [...current, tag.id];
    await update(quote.id, { tagIds: next });
  };

  return (
    <section>
      <h3 className="text-sm">修辭</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        {RHETORIC.map((name) => {
          const tag = findTagByName(tags, name);
          const pressed = tag !== undefined && quote.tagIds.includes(tag.id);
          return (
            <button
              key={name}
              type="button"
              aria-pressed={pressed}
              onClick={() => void toggle(name).catch(onError)}
              className={`min-h-11 rounded-lg border px-3 text-sm ${pressed ? 'border-accent text-accent' : 'border-line-strong hover:bg-raised'}`}
            >
              {name}
            </button>
          );
        })}
      </div>
    </section>
  );
}
