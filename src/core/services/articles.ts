import { useArticles, useLinks, useTasks } from '@/core/store';
import type { Article } from '@/core/types';
import { toHttpUrl, urlName } from '@/core/utils/text';
import { addTask } from './tasks';

export const ARTICLE_STATUSES: { value: Article['status']; label: string }[] = [
  { value: 'unread', label: '待讀' },
  { value: 'reading', label: '精讀' },
  { value: 'archived', label: '已歸檔' },
];

export const articleStatusLabel = (status: Article['status']) => ARTICLE_STATUSES.find((s) => s.value === status)!.label;

const TRACKING = /^(utm_\w+|fbclid|gclid|igshid|mc_[ce]id)$/i;

/** 去掉廣告追蹤參數，同一篇文章從不同地方分享才會是同一個網址 */
export function cleanUrl(url: string): string {
  const clean = new URL(url);
  // 沒有追蹤參數時不要碰，重新組合可能改變原本的編碼
  const extra = [...clean.searchParams.keys()].filter((key) => TRACKING.test(key));
  extra.forEach((key) => clean.searchParams.delete(key));
  return clean.href;
}

/** 從一段文字找出 http(s) 網址，其餘當作標題；支援手機分享時「標題＋網址」一起貼上 */
export function parseArticle(text: string): { url: string; title: string } | null {
  // 遇到中文標點就停，句尾的英文標點也不算網址的一部分
  const found = /https?:\/\/[^\s<>"'「」『』（）《》，。、；：！？]+/i.exec(text)?.[0].replace(/[.,;:!?]+$/, '');
  const url = found && toHttpUrl(found);
  if (!url) return null;
  const title = text.replace(found, ' ').replace(/\s+/g, ' ').replace(/\s*[：:]\s*$/, '').trim();
  return { url: cleanUrl(url), title };
}

/** 在文章頁輸入時，也接受省略 https:// 的網址。靈感不適用，否則「Node.js」也會被當成網址 */
export function parseArticleInput(text: string) {
  const isBareUrl = /^[^\s/:]+\.[a-z]{2,}(:\d+)?([/?#]\S*)?$/i.test(text.trim());
  return parseArticle(isBareUrl ? `https://${text.trim()}` : text);
}

const compareKey = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/#.*$/, '').replace(/\/$/, '');

export const sameUrl = (a: string, b: string) => compareKey(a) === compareKey(b);

export const findArticleByUrl = (articles: Article[], url: string) =>
  articles.find((a) => a.url && sameUrl(a.url, url));

export async function addArticle(input: { url: string; title: string; tagIds?: string[]; noteHtml?: string }): Promise<Article> {
  const existing = findArticleByUrl(useArticles.getState().items, input.url);
  if (existing) throw new Error(`已經收藏過「${existing.title}」，在「${articleStatusLabel(existing.status)}」。`);
  return useArticles.getState().add({ ...input, title: input.title || urlName(input.url) });
}

/** 建立閱讀這篇文章的待辦，回傳復原用的函式 */
export async function planReading(article: Article): Promise<() => Promise<void>> {
  const task = await addTask({
    title: `閱讀：${article.title}`,
    tagIds: article.tagIds,
    links: article.url ? [{ title: article.title, url: article.url }] : [],
  });
  const link = await useLinks.getState().add({
    fromType: 'article', fromId: article.id, toType: 'task', toId: task.id, relation: 'converted_to',
  });
  return async () => {
    await useTasks.getState().remove(task.id);
    await useLinks.getState().remove(link.id);
  };
}
