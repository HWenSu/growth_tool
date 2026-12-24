import { useArticles, useIdeas, useLinks, useProjects, useQa, useTasks } from '@/core/store';
import type { EntityType } from '@/core/types';

export interface LinkedItem {
  type: EntityType;
  id: string;
  title: string;
}

/** 取第一行有內容的文字當標題 */
export const firstLine = (text: string) =>
  text.split('\n').map((line) => line.trim()).find(Boolean) ?? '';

function useResolve() {
  const ideas = useIdeas((s) => s.items);
  const projects = useProjects((s) => s.items);
  const tasks = useTasks((s) => s.items);
  const articles = useArticles((s) => s.items);
  const qa = useQa((s) => s.items);
  return (type: EntityType, id: string): LinkedItem[] => {
    const title =
      type === 'idea' ? firstLine(ideas.find((x) => x.id === id)?.content ?? '')
      : type === 'project' ? projects.find((x) => x.id === id)?.title
      : type === 'task' ? tasks.find((x) => x.id === id)?.title
      : type === 'article' ? articles.find((x) => x.id === id)?.title
      : type === 'qa' ? firstLine(qa.find((x) => x.id === id)?.question ?? '')
      : undefined;
    return title ? [{ type, id, title }] : []; // 對方已被刪除就不顯示
  };
}

/** 這筆資料轉換成了什麼 */
export function useConvertedTo(type: EntityType, id: string): LinkedItem[] {
  const links = useLinks((s) => s.items);
  const resolve = useResolve();
  return links
    .filter((l) => l.relation === 'converted_to' && l.fromType === type && l.fromId === id)
    .flatMap((l) => resolve(l.toType, l.toId));
}

/** 這筆資料是從哪裡轉換來的 */
export function useConvertedFrom(type: EntityType, id: string): LinkedItem[] {
  const links = useLinks((s) => s.items);
  const resolve = useResolve();
  return links
    .filter((l) => l.relation === 'converted_to' && l.toType === type && l.toId === id)
    .flatMap((l) => resolve(l.fromType, l.fromId));
}
