import { lazy, Suspense, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { ARTICLE_STATUSES, findArticleByUrl, planReading } from '@/core/services/articles';
import { useConvertedFrom, useConvertedTo } from '@/core/services/links';
import { useArticles } from '@/core/store';
import type { Article } from '@/core/types';
import { toHttpUrl } from '@/core/utils/text';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button, inputClass } from '@/ui/Button';
import { InlineUndo } from '@/ui/InlineUndo';
import { LinkedItems } from '@/ui/LinkedItems';
import { Segmented } from '@/ui/Segmented';
import { TagField } from '@/ui/TagPicker';
import { showToast } from '@/ui/toast';

const RichText = lazy(() => import('@/ui/RichText').then((m) => ({ default: m.RichText })));

export function ArticleDetail({ article, onDone }: { article: Article; onDone: () => void }) {
  const [error, setError] = useState('');
  const [undoTask, setUndoTask] = useState<(() => Promise<void>) | null>(null);
  const source = useConvertedFrom('article', article.id);
  const tasks = useConvertedTo('article', article.id);
  const { update, remove, restore } = useArticles.getState();
  const report = (e: Error) => setError(e.message);
  const href = toHttpUrl(article.url);

  const removeArticle = async () => {
    try {
      await remove(article.id);
      onDone();
      showToast(`已刪除「${article.title}」`, { label: '復原', run: () => restore(article.id) });
    } catch (e) {
      report(e as Error);
    }
  };

  return (
    <div className="space-y-6">
      <AutoSaveText label="標題" value={article.title} onSave={(title) => update(article.id, { title })} />
      <div>
        <UrlField article={article} />
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-strong px-4 hover:bg-raised"
          >
            <ExternalLink size={18} aria-hidden />
            開啟原文
          </a>
        )}
      </div>
      <section>
        <h3 className="text-sm">狀態</h3>
        <Segmented
          label="狀態"
          options={ARTICLE_STATUSES}
          value={article.status}
          onChange={(status) => void update(article.id, { status }).catch(report)}
        />
      </section>
      <Suspense fallback={<div className="h-48 text-sm text-muted">筆記載入中…</div>}>
        <RichText label="筆記" value={article.noteHtml} onSave={(noteHtml) => update(article.id, { noteHtml })} />
      </Suspense>
      <TagField value={article.tagIds} onChange={(tagIds) => update(article.id, { tagIds }).catch(report)} />
      <div>
        <LinkedItems title="相關待辦" items={tasks} />
        {undoTask && (
          <InlineUndo text="已建立閱讀待辦" onUndo={() => void undoTask().then(() => setUndoTask(null), report)} />
        )}
        {tasks.length === 0 && article.status !== 'archived' && (
          <Button onClick={() => planReading(article).then((undo) => setUndoTask(() => undo), report)}>建立閱讀待辦</Button>
        )}
      </div>
      <LinkedItems title="來自" items={source} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button variant="danger" className="-ml-4" onClick={removeArticle}>刪除文章</Button>
    </div>
  );
}

/** 網址可以留空（例如紙本文章）；打到一半的無效內容不會存 */
function UrlField({ article }: { article: Article }) {
  const [text, setText] = useState(article.url);
  const [error, setError] = useState('');

  const change = (next: string) => {
    setText(next);
    const url = next.trim() ? toHttpUrl(next) : '';
    if (url === null) return setError('這不是完整的網址，目前保留原本的內容。');
    const { items, update } = useArticles.getState();
    const same = url && findArticleByUrl(items.filter((a) => a.id !== article.id), url);
    if (same) return setError(`「${same.title}」已經使用這個網址，目前保留原本的內容。`);
    setError('');
    update(article.id, { url }).catch((e: Error) => setError(e.message));
  };

  return (
    <label className="block text-sm">
      網址
      <input
        type="url"
        inputMode="url"
        value={text}
        onChange={(e) => change(e.target.value)}
        autoComplete="off"
        autoCapitalize="off"
        className={`mt-2 ${inputClass}`}
      />
      {error && <span role="alert" className="mt-2 block text-danger">{error}</span>}
    </label>
  );
}
