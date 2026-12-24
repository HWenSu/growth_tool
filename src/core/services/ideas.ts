import { useIdeas, useLinks, useProjects, useTasks } from '@/core/store';
import { firstLine } from './links';
import { addProject } from './projects';
import { addTask } from './tasks';

export const captureIdea = (content: string) => useIdeas.getState().add({ content: content.trim() });

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * 把靈感轉成待辦或專案：第一行當標題，其餘放進待辦備註。
 * 靈感原文會保留，並記錄它變成了什麼。回傳復原用的函式。
 */
export async function convertIdea(id: string, to: 'task' | 'project'): Promise<() => Promise<void>> {
  const idea = useIdeas.getState().items.find((x) => x.id === id);
  if (!idea) throw new Error('找不到這則靈感。');

  const title = firstLine(idea.content);
  const { tagIds } = idea;
  let target;
  if (to === 'project') {
    target = await addProject({ title, tagIds });
  } else {
    const rest = idea.content.trim().split('\n').slice(1).map((line) => line.trim()).filter(Boolean);
    const noteHtml = rest.map((line) => `<p>${escapeHtml(line)}</p>`).join('');
    target = await addTask({ title, tagIds, noteHtml });
  }
  const link = await useLinks.getState().add({
    fromType: 'idea', fromId: id, toType: to, toId: target.id, relation: 'converted_to',
  });
  await useIdeas.getState().update(id, { status: 'converted' });

  return async () => {
    await (to === 'project' ? useProjects : useTasks).getState().remove(target.id);
    await useLinks.getState().remove(link.id);
    await useIdeas.getState().update(id, { status: idea.status });
  };
}
