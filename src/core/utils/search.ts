export const normalize = (text: string) => text.normalize('NFKC').toLowerCase();

/** 關鍵字以空白分隔，全部出現才算符合；忽略大小寫與全半形 */
export const matchesQuery = (text: string, query: string) => matchesNormalized(normalize(text), query);

/** text 已經用 normalize 處理過，適合反覆搜尋同一批內容 */
export const matchesNormalized = (text: string, query: string) =>
  normalize(query).split(/\s+/).every((word) => text.includes(word));

/** 選了多個標籤時，必須全部符合 */
export const matchesTags = (tagIds: string[], selected: string[]) =>
  selected.every((id) => tagIds.includes(id));

const words = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

/** 把文字切成一段一段，標出符合關鍵字的部分 */
export function highlight(text: string, query: string): { text: string; hit: boolean }[] {
  const list = words(query).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (list.length === 0) return [{ text, hit: false }];
  // 有括號的 split 會保留符合的部分，並固定落在奇數位置
  return text
    .split(new RegExp(`(${list.join('|')})`, 'gi'))
    .map((part, i) => ({ text: part, hit: i % 2 === 1 }))
    .filter((part) => part.text);
}

/** 取出關鍵字前後的一小段內容；內容裡沒有關鍵字時回傳空字串 */
export function excerpt(text: string, query: string): string {
  const flat = text.replace(/\s+/g, ' ');
  const at = Math.min(...words(query).map((w) => flat.toLowerCase().indexOf(w)).filter((i) => i >= 0));
  if (at === Infinity) return '';
  const start = Math.max(0, at - 16);
  const end = at + 64;
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`;
}
