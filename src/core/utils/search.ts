const normalize = (text: string) => text.normalize('NFKC').toLowerCase();

/** 關鍵字以空白分隔，全部出現才算符合；忽略大小寫與全半形 */
export function matchesQuery(text: string, query: string): boolean {
  const target = normalize(text);
  return normalize(query).split(/\s+/).every((word) => target.includes(word));
}

/** 選了多個標籤時，必須全部符合 */
export const matchesTags = (tagIds: string[], selected: string[]) =>
  selected.every((id) => tagIds.includes(id));
