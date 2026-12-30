import { subDays } from 'date-fns';
import { COLLECTIONS } from '@/core/store';
import type { Attachment } from '@/core/types';
import { deleteImages, readImageRefs } from './index';

export const IMAGE_KEEP_DAYS = 30;

/** 找出可以清掉的圖片：圖片本身或它所屬的項目，已經刪除超過 30 天 */
export function findExpired(
  attachments: Attachment[],
  deletedAtById: Map<string, string | null>,
  now: Date = new Date(),
): string[] {
  const limit = subDays(now, IMAGE_KEEP_DAYS).toISOString();
  const expired = (deletedAt: string | null | undefined) => !!deletedAt && deletedAt < limit;
  const gone = (a: Attachment) => expired(a.deletedAt) || expired(deletedAtById.get(a.ownerId));
  // 案例會共用待辦的圖片，只要還有一處在用就留著
  const inUse = new Set(attachments.filter((a) => !gone(a)).map((a) => a.ref));
  return attachments.filter((a) => a.storage === 'local' && gone(a) && !inUse.has(a.ref)).map((a) => a.ref);
}

/** 啟動時釋放圖片空間。任何資料讀不出來就整個跳過，寧可多佔空間也不誤刪 */
export async function purgeExpiredImages(): Promise<void> {
  const lists = await Promise.all(COLLECTIONS.map((c) => c.repository.list({ includeDeleted: true })));
  const deletedAtById = new Map(lists.flat().map((item) => [item.id, item.deletedAt]));
  const attachments = lists[COLLECTIONS.findIndex((c) => c.name === 'attachments')] as Attachment[];
  const stored = new Set(await readImageRefs());
  const refs = findExpired(attachments, deletedAtById).filter((ref) => stored.has(ref));
  if (refs.length > 0) await deleteImages(refs);
}
