import { addArticle, parseArticle } from '@/core/services/articles';
import { captureText } from '@/core/services/ideas';
import { showToast } from '@/ui/toast';

/** 把分享的內容分類：有網址的收進待讀，其他存到收件匣 */
export async function saveShared(shared: { title?: string; text?: string; url?: string }): Promise<'article' | 'idea' | null> {
  const title = shared.title?.trim() ?? '';
  const all = [title, shared.text, shared.url].map((x) => x?.trim()).filter(Boolean).join('\n');
  if (!all) return null;
  const article = parseArticle(shared.url ?? '') ?? parseArticle(all);
  if (article) {
    await addArticle({ url: article.url, title: title || parseArticle(shared.text ?? '')?.title || '' });
    return 'article';
  }
  await captureText(all);
  return 'idea';
}

/** 從其他 App 的分享選單打開時，內容會放在網址的 ?title=&text=&url= */
export async function receiveShare(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const shared = Object.fromEntries(['title', 'text', 'url'].flatMap((k) => (params.get(k) ? [[k, params.get(k)!]] : [])));
  if (Object.keys(shared).length === 0) return;
  // 先清掉網址，重新整理才不會再存一次
  history.replaceState(null, '', `${location.pathname}${location.hash}`);
  try {
    const kind = await saveShared(shared);
    if (!kind) return;
    location.hash = kind === 'article' ? '#/articles' : '#/inbox';
    showToast(kind === 'article' ? '已收藏到待讀' : '已存到收件匣');
  } catch (e) {
    showToast((e as Error).message);
  }
}
