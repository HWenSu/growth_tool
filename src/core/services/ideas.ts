import { useArticles, useAttachments, useIdeas, useLinks, useProjects, useQa, useQuotes, useTasks } from '@/core/store';
import { takeTags } from '@/core/utils/quickParse';
import { addArticle, parseArticle } from './articles';
import { attachAll, defaultCaption } from './imageIdeas';
import { firstLine } from './links';
import { addProject } from './projects';
import { addQa } from './qa';
import { addQuote, splitSource } from './quotes';
import { ensureTag } from './tags';
import { addTask } from './tasks';

export const captureIdea = (content: string) => useIdeas.getState().add({ content: content.trim() });

/** 快速記錄：句子裡的 #標籤 會變成標籤，不留在內容裡 */
export async function captureText(content: string) {
  const { text, tags } = takeTags(content);
  const clean = text.split('\n').map((line) => line.trimEnd()).join('\n').trim();
  if (!clean || tags.length === 0) return captureIdea(content);
  const tagIds = (await Promise.all(tags.map((name) => ensureTag(name)))).map((t) => t.id);
  return useIdeas.getState().add({ content: clean, tagIds: [...new Set(tagIds)] });
}

/** 快速記錄附圖片：圖片都附在同一則靈感。errors 是沒加成功的圖片 */
export async function captureWithImages(content: string, files: File[]): Promise<{ errors: string[] }> {
  const idea = await captureText(content.trim() || defaultCaption());
  const { added, errors } = await attachAll(idea.id, files);
  if (added === 0 && !content.trim() && files.length > 0) {
    await useIdeas.getState().remove(idea.id);
    throw new Error(errors[0]);
  }
  return { errors };
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * 把靈感轉成待辦、專案、文章、問答或金句：第一行當標題，其餘放進備註。
 * 靈感原文會保留，並記錄它變成了什麼。轉成待辦時可以直接排進某一週。回傳復原用的函式。
 */
export async function convertIdea(id: string, to: 'task' | 'project' | 'article' | 'qa' | 'quote', plannedWeek: string | null = null): Promise<() => Promise<void>> {
  const idea = useIdeas.getState().items.find((x) => x.id === id);
  if (!idea) throw new Error('找不到這則靈感。');

  const title = firstLine(idea.content);
  const { tagIds } = idea;
  let target;
  const toNote = (lines: string[]) =>
    lines.map((line) => line.trim()).filter(Boolean).map((line) => `<p>${escapeHtml(line)}</p>`).join('');
  if (to === 'project') {
    target = await addProject({ title, tagIds });
  } else if (to === 'article') {
    // 網址可能在任何一行；拿掉網址後的第一行當標題
    const lines = idea.content.split('\n').map((line) => ({ line, article: parseArticle(line) }));
    const url = lines.find((l) => l.article)?.article?.url;
    if (!url) throw new Error('這則靈感裡沒有網址。');
    const [name = '', ...rest] = lines.map((l) => (l.article?.url === url ? l.article.title : l.line.trim())).filter(Boolean);
    target = await addArticle({ url, title: name, tagIds, noteHtml: toNote(rest) });
  } else if (to === 'qa') {
    // 帶網址的那幾行變成來源連結，其餘依序是問題與解法
    const lines = idea.content.split('\n').map((line) => ({ line: line.trim(), source: parseArticle(line) }));
    const links = lines.flatMap(({ source }) => (source ? [source] : []));
    const [question = links.find((l) => l.title)?.title ?? title, ...rest] = lines.filter((l) => l.line && !l.source).map((l) => l.line);
    const unique = links.filter((l, i) => links.findIndex((x) => x.url === l.url) === i);
    target = await addQa({ question, tagIds, answerHtml: toNote(rest), links: unique });
  } else if (to === 'quote') {
    target = await addQuote({ ...splitSource(idea.content), tagIds });
  } else {
    const noteHtml = toNote(idea.content.trim().split('\n').slice(1));
    target = await addTask({ title, tagIds, noteHtml, plannedWeek });
    // 圖片一起帶過去；檔案共用，不多佔空間
    const { items, addMany } = useAttachments.getState();
    const taskId = target.id;
    await addMany(
      items
        .filter((a) => a.ownerId === id)
        .map(({ name, mimeType, storage, ref, width, height }) => ({ ownerType: 'task' as const, ownerId: taskId, name, mimeType, storage, ref, width, height })),
    );
  }
  const link = await useLinks.getState().add({
    fromType: 'idea', fromId: id, toType: to, toId: target.id, relation: 'converted_to',
  });
  await useIdeas.getState().update(id, { status: 'converted' });

  return async () => {
    const store = { project: useProjects, article: useArticles, task: useTasks, qa: useQa, quote: useQuotes }[to];
    await store.getState().remove(target.id);
    await useLinks.getState().remove(link.id);
    await useIdeas.getState().update(id, { status: idea.status });
  };
}
