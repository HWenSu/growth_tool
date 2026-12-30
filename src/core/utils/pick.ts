function score(text: string): number {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  // 多攪拌一次，否則只差一個字的日期會得到相近的分數
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/** 每天固定的隨機順序：同一天在每台裝置上都相同，刪掉別筆也不會跟著換 */
export const dailyOrder = <T extends { id: string }>(items: T[], today: string): T[] =>
  items
    .map((item) => ({ item, score: score(today + item.id) }))
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
