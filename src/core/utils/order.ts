interface Ordered {
  id: string;
  sortOrder: number;
}

export const nextSortOrder = (items: { sortOrder: number }[]) =>
  items.reduce((max, item) => Math.max(max, item.sortOrder), 0) + 1;

/**
 * 依畫面上的新順序重排。有篩選時，看不到的項目位置不變，
 * 看得到的項目只在彼此原本的位置之間交換。
 */
export function rearrange<T extends { id: string }>(list: T[], visibleIds: string[]): T[] {
  const byId = new Map(list.map((item) => [item.id, item]));
  const queue = visibleIds.filter((id) => byId.has(id));
  const visible = new Set(queue);
  return list.map((item) => (visible.has(item.id) ? byId.get(queue.shift()!)! : item));
}

type OrderPatch = { id: string; patch: { sortOrder: number } };

const inOrder = (items: Ordered[]) => [...items].sort((a, b) => a.sortOrder - b.sortOrder);
const renumber = (items: Ordered[]): OrderPatch[] =>
  items.flatMap((item, index) => (item.sortOrder === index + 1 ? [] : [{ id: item.id, patch: { sortOrder: index + 1 } }]));

/** 拖曳後計算新的順序，只回傳有變動的項目。visibleIds 是畫面上看到的新順序 */
export const reorder = (items: Ordered[], visibleIds: string[]) => renumber(rearrange(inOrder(items), visibleIds));

/**
 * 適合項目很多的清單：把移動的項目排在前後兩項的數值中間，通常只需要改它自己一筆，
 * 同步較快，也不會蓋掉另一台裝置對其他項目的修改。前後沒有空隙時才全部重新編號。
 */
export function moveOne(items: Ordered[], visibleIds: string[], movedId: string): OrderPatch[] {
  const moved = items.find((item) => item.id === movedId);
  if (!moved) return [];
  const rest = inOrder(items).filter((item) => item.id !== movedId);
  const at = visibleIds.indexOf(movedId);
  const before = rest.findIndex((item) => item.id === visibleIds[at - 1]);
  const after = rest.findIndex((item) => item.id === visibleIds[at + 1]);
  if (before === -1 && after === -1) return [];
  const index = before === -1 ? after : before + 1;
  const low = rest[index - 1]?.sortOrder;
  const high = rest[index]?.sortOrder;
  const sortOrder = low === undefined ? high! - 1 : high === undefined ? low + 1 : (low + high) / 2;
  if ((low === undefined || low < sortOrder) && (high === undefined || sortOrder < high)) {
    return [{ id: movedId, patch: { sortOrder } }];
  }
  return renumber(rest.toSpliced(index, 0, moved));
}
