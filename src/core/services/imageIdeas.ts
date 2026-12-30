import { attachImage } from '@/core/images';
import { fitLong } from '@/core/images/compress';
import { useIdeas } from '@/core/store';
import type { Attachment, Idea } from '@/core/types';
import { toDateKey } from '@/core/utils/date';
import { newId } from '@/core/utils/id';

/** 參考圖常有整頁截圖，依短邊縮小，長圖的字才看得清楚 */
const FIT = fitLong(1200, 6_000_000);

/** 沒有寫說明時的內容；圖庫裡不特別顯示 */
const DEFAULT_NAME = '參考圖';
export const defaultCaption = () => `${DEFAULT_NAME} ${toDateKey().replaceAll('-', '/')}`;
export const hasCaption = (idea: Idea) => !new RegExp(`^${DEFAULT_NAME} \\d{4}/\\d{2}/\\d{2}$`).test(idea.content.trim());

export const attachIdeaImage = (ideaId: string, file: File) => attachImage('idea', ideaId, file, undefined, FIT);

/** 逐張處理：其中一張失敗，其他張仍會加入。errors 是失敗的說明 */
export async function attachAll(ideaId: string, files: File[]): Promise<{ added: number; errors: string[] }> {
  const errors: string[] = [];
  for (const file of files) {
    await attachIdeaImage(ideaId, file).catch((e: Error) => errors.push(`${file.name}：${e.message}`));
  }
  return { added: files.length - errors.length, errors };
}

/** 每張圖片各成一則靈感，直接保留，不進收件匣 */
export async function addImageIdeas(files: File[], tagIds: string[] = []): Promise<{ ids: string[]; errors: string[] }> {
  const ids: string[] = [];
  const errors: string[] = [];
  for (const file of files) {
    const id = newId('idea');
    // 先存圖片，失敗時不會留下沒有圖片的靈感
    const result = await attachAll(id, [file]);
    errors.push(...result.errors);
    if (result.added === 0) continue;
    await useIdeas.getState().add({ content: defaultCaption(), status: 'kept', tagIds }, id);
    ids.push(id);
  }
  return { ids, errors };
}

/** 每則靈感的圖片，依加入的先後 */
export function imagesByOwner(attachments: Attachment[]): Map<string, Attachment[]> {
  const map = new Map<string, Attachment[]>();
  for (const a of attachments) {
    if (a.ownerType !== 'idea') continue;
    const list = map.get(a.ownerId);
    if (list) list.push(a);
    else map.set(a.ownerId, [a]);
  }
  return map;
}

/** 顯示比例（高／寬）：太長的截圖只露出上半部，太扁的也留一點高度 */
export const tileRatio = ({ width, height }: Attachment) => (width && height ? Math.min(2, Math.max(0.5, height / width)) : 1);

/** 依序放進目前最短的一欄，順序大致由左到右、由上到下；之後再顯示更多時，前面的位置不變 */
export function toColumns<T>(items: T[], count: number, heightOf: (item: T) => number): T[][] {
  const columns = Array.from({ length: count }, () => ({ height: 0, items: [] as T[] }));
  for (const item of items) {
    const shortest = columns.reduce((a, b) => (b.height < a.height - 0.001 ? b : a));
    shortest.items.push(item);
    shortest.height += heightOf(item);
  }
  return columns.map((c) => c.items);
}
