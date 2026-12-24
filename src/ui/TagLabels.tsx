import { useTags } from '@/core/store';
import { TagLabel } from './Tag';

/** 列表項目下方的標籤；已刪除的標籤不顯示 */
export function TagLabels({ tagIds }: { tagIds: string[] }) {
  const tags = useTags((s) => s.items).filter((t) => tagIds.includes(t.id));
  return tags.map((tag) => <TagLabel key={tag.id} tag={tag} />);
}
