import { lazy, Suspense, useState } from 'react';
import { useConvertedFrom } from '@/core/services/links';
import { useQa } from '@/core/store';
import type { Qa } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button } from '@/ui/Button';
import { LinkedItems } from '@/ui/LinkedItems';
import { LinkList } from '@/ui/LinkList';
import { RelatedItems } from '@/ui/RelatedItems';
import { TagField } from '@/ui/TagPicker';
import { showToast } from '@/ui/toast';

const RichText = lazy(() => import('@/ui/RichText').then((m) => ({ default: m.RichText })));

export function QaDetail({ qa, onDone }: { qa: Qa; onDone: () => void }) {
  const [error, setError] = useState('');
  const source = useConvertedFrom('qa', qa.id);
  const { update, remove, restore } = useQa.getState();
  const report = (e: Error) => setError(e.message);

  const removeQa = async () => {
    try {
      await remove(qa.id);
      onDone();
      showToast('已刪除問答', { label: '復原', run: () => restore(qa.id) });
    } catch (e) {
      report(e as Error);
    }
  };

  return (
    <div className="space-y-6">
      <AutoSaveText label="問題" multiline value={qa.question} onSave={(question) => update(qa.id, { question })} />
      <Suspense fallback={<div className="h-48 text-sm text-muted">解法載入中…</div>}>
        <RichText label="解法或重點" value={qa.answerHtml} onSave={(answerHtml) => update(qa.id, { answerHtml })} />
      </Suspense>
      <LinkList title="來源連結" links={qa.links} onSave={(links) => update(qa.id, { links })} read={() => useQa.getState().items.find((x) => x.id === qa.id)?.links} />
      <TagField value={qa.tagIds} onChange={(tagIds) => update(qa.id, { tagIds }).catch(report)} />
      <LinkedItems title="來自" items={source} />
      <RelatedItems item={qa} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button variant="danger" className="-ml-4" onClick={removeQa}>刪除問答</Button>
    </div>
  );
}
