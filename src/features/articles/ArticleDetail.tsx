import { lazy, Suspense, useState } from 'react';
import { ARTICLE_STATUSES, findArticleByUrl, planReading } from '@/core/services/articles';
import { useConvertedFrom, useConvertedTo } from '@/core/services/links';
import { canFetchTitle, fetchPageTitle, usePageTitles } from '@/core/services/pageTitle';
import { useArticles } from '@/core/store';
import type { Article } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button } from '@/ui/Button';
import { InlineUndo } from '@/ui/InlineUndo';
import { LinkedItems } from '@/ui/LinkedItems';
import { Segmented } from '@/ui/Segmented';
import { RelatedItems } from '@/ui/RelatedItems';
import { TagField } from '@/ui/TagPicker';
import { showToast } from '@/ui/toast';
import { UrlField } from '@/ui/UrlField';

const RichText = lazy(() => import('@/ui/RichText').then((m) => ({ default: m.RichText })));

export function ArticleDetail({ article, onDone }: { article: Article; onDone: () => void }) {
  const [error, setError] = useState('');
  const [undoTask, setUndoTask] = useState<(() => Promise<void>) | null>(null);
  const source = useConvertedFrom('article', article.id);
  const tasks = useConvertedTo('article', article.id);
  const { update, remove, restore } = useArticles.getState();
  const report = (e: Error) => setError(e.message);

  const checkUrl = (url: string) => {
    const same = findArticleByUrl(useArticles.getState().items.filter((a) => a.id !== article.id), url);
    return same ? `「${same.title}」已經使用這個網址，目前保留原本的內容。` : '';
  };

  const filled = usePageTitles((s) => s.filled[article.id] ?? 0);
  const [resets, setResets] = useState(0); // 標題不是由輸入框改的，要讓輸入框重新讀取
  const [busy, setBusy] = useState(false);
  const [oldTitle, setOldTitle] = useState<string | null>(null);
  const setTitle = async (title: string) => {
    await update(article.id, { title });
    setResets((n) => n + 1);
  };
  const readTitle = async () => {
    setBusy(true);
    setError('');
    try {
      const title = await fetchPageTitle(article.url);
      const before = useArticles.getState().items.find((a) => a.id === article.id)?.title;
      if (!title) setError('讀不到這個網頁的標題，可能需要登入，或網站不開放讀取。');
      else if (before && title !== before) {
        await setTitle(title);
        setOldTitle(before);
      }
    } catch (e) {
      report(e as Error);
    }
    setBusy(false);
  };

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
      <div>
        <AutoSaveText key={`${filled}-${resets}`} label="標題" value={article.title} onSave={(title) => update(article.id, { title })} />
        {article.url && canFetchTitle() && (
          <button type="button" disabled={busy} onClick={() => void readTitle()} className="min-h-11 text-sm text-accent disabled:text-muted">
            {busy ? '正在讀取標題…' : '帶入網頁標題'}
          </button>
        )}
        {oldTitle && <InlineUndo text="已換成網頁標題" onUndo={() => void setTitle(oldTitle).then(() => setOldTitle(null), report)} />}
      </div>
      <UrlField value={article.url} openLabel="開啟原文" check={checkUrl} onSave={(url) => update(article.id, { url })} />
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
      <RelatedItems item={article} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button variant="danger" className="-ml-4" onClick={removeArticle}>刪除文章</Button>
    </div>
  );
}
