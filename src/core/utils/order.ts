interface Ordered {
  id: string;
  sortOrder: number;
}

export const nextSortOrder = (items: { sortOrder: number }[]) =>
  items.reduce((max, item) => Math.max(max, item.sortOrder), 0) + 1;

/**
 * 拖曳後計算新的順序，只回傳有變動的項目。
 * visibleIds 是畫面上看到的新順序。有篩選時，看不到的項目位置不變，
 * 看得到的項目只在彼此原本的位置之間交換。
 */
export function reorder(items: Ordered[], visibleIds: string[]): { id: string; patch: { sortOrder: number } }[] {
  const visible = new Set(visibleIds);
  const queue = [...visibleIds];
  const byId = new Map(items.map((item) => [item.id, item]));
  return [...items]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((item) => (visible.has(item.id) ? byId.get(queue.shift()!)! : item))
    .flatMap((item, index) =>
      item.sortOrder === index + 1 ? [] : [{ id: item.id, patch: { sortOrder: index + 1 } }],
    );
}
