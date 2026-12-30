import type { SearchItem, SearchType } from './search';

/** 知識類的內容才推薦，待辦與習慣不算 */
const KINDS: SearchType[] = ['article', 'book', 'course', 'qa', 'idea', 'quote', 'project', 'product', 'table'];

/** 標籤相同的其他內容。越少人用的標籤越能代表關聯，所以分數越高 */
export function relatedItems(items: SearchItem[], self: { id: string; tagIds: string[] }, limit: number): SearchItem[] {
  if (self.tagIds.length === 0) return [];
  const pool = items.filter((i) => KINDS.includes(i.type) && !i.to.includes('&open=')); // 表格的每一列不單獨列出
  const usage = new Map<string, number>();
  for (const item of pool) for (const id of item.tagIds) usage.set(id, (usage.get(id) ?? 0) + 1);
  return pool
    .filter((i) => i.id !== self.id)
    .map((item) => ({ item, score: item.tagIds.reduce((sum, id) => (self.tagIds.includes(id) ? sum + 1 / usage.get(id)! : sum), 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score) // 分數相同時維持最近更新的在前
    .slice(0, limit)
    .map((x) => x.item);
}
