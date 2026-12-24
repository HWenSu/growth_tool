import { z } from 'zod';
import { deleteImages, readAllImages, writeImages } from '@/core/images';
import { replaceCollections, serialize } from '@/core/repository/local';
import { DataUnreadableError } from '@/core/repository/types';
import { pauseSync } from '@/core/sync/config';
import { COLLECTIONS, loadAll } from '@/core/store';
import type { Attachment } from '@/core/types';
import { base64ToBlob, blobToBase64 } from './base64';
import { saveSnapshot } from './snapshots';

const APP = 'growth-os';
const BACKUP_VERSION = 1;

const backupSchema = z.object({
  app: z.literal(APP),
  backupVersion: z.number(),
  exportedAt: z.iso.datetime(),
  /** 每種資料的全部內容，包含已刪除的 */
  collections: z.record(z.string(), z.array(z.unknown())),
  /** 匯出當時就無法讀取的資料，原封不動保留 */
  unreadable: z.record(z.string(), z.string()).default({}),
  images: z.record(z.string(), z.object({ type: z.string().startsWith('image/'), base64: z.string() })),
});

export type Backup = z.infer<typeof backupSchema>;

/** 備份檔本身有問題，訊息可以直接顯示給使用者 */
export class InvalidBackupError extends Error {}

export async function createBackup(): Promise<Backup> {
  const collections: Backup['collections'] = {};
  const unreadable: Backup['unreadable'] = {};
  for (const { name, repository } of COLLECTIONS) {
    try {
      collections[name] = await repository.list({ includeDeleted: true });
    } catch (error) {
      if (!(error instanceof DataUnreadableError)) throw error;
      unreadable[name] = error.raw;
    }
  }
  const images: Backup['images'] = {};
  for (const [ref, blob] of await readAllImages()) {
    images[ref] = { type: blob.type, base64: await blobToBase64(blob) };
  }
  return {
    app: APP, backupVersion: BACKUP_VERSION, exportedAt: new Date().toISOString(),
    collections, unreadable, images,
  };
}

/** 檢查備份檔。只讀不寫，任何一處有問題就拒絕整個檔案 */
export function parseBackup(text: string): Backup {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new InvalidBackupError('這個檔案不是完整的 JSON，可能下載中斷或被修改過。');
  }
  const result = backupSchema.safeParse(json);
  if (!result.success) throw new InvalidBackupError('這不是成長 OS 的備份檔，或內容已損壞。');
  const backup = result.data;

  const known = new Set(COLLECTIONS.map((c) => c.name));
  const names = [...Object.keys(backup.collections), ...Object.keys(backup.unreadable)];
  if (backup.backupVersion > BACKUP_VERSION || names.some((name) => !known.has(name))) {
    throw new InvalidBackupError('這個備份來自較新的版本，請先更新程式再匯入。');
  }

  for (const { name, label, schema } of COLLECTIONS) {
    const seen = new Set<string>();
    backup.collections[name] = (backup.collections[name] ?? []).map((item, index) => {
      const parsed = schema.safeParse(item);
      if (!parsed.success || seen.has(parsed.data.id)) {
        throw new InvalidBackupError(`「${label}」的第 ${index + 1} 筆資料有問題，沒有匯入任何內容。`);
      }
      seen.add(parsed.data.id);
      return parsed.data;
    });
  }
  return backup;
}

/**
 * 用備份取代目前的全部資料。
 * 順序：自動備份現況 → 圖片 → 文字資料 → 清掉不再使用的圖片。
 * 前三步任何一步失敗，現有資料都維持原樣。
 * 有連接同步時會先暫停，由使用者決定要合併還是覆蓋雲端。
 */
export async function restoreBackup(backup: Backup): Promise<void> {
  await saveSnapshot(await createBackup());

  await writeImages(
    Object.entries(backup.images).map(([ref, { type, base64 }]) => [ref, base64ToBlob(base64, type)]),
  );

  pauseSync();
  replaceCollections(
    Object.fromEntries(
      COLLECTIONS.map(({ name }) => [
        name,
        backup.unreadable[name] ?? serialize(backup.collections[name] ?? []),
      ]),
    ),
  );
  await loadAll();

  // 圖片清單讀不出來時無法判斷哪些還在用，就全部留著
  if (backup.unreadable.attachments === undefined) {
    const used = new Set(Object.keys(backup.images));
    for (const a of (backup.collections.attachments ?? []) as Attachment[]) used.add(a.ref);
    const refs = (await readAllImages()).map(([ref]) => ref);
    await deleteImages(refs.filter((ref) => !used.has(ref)));
  }
}

/** 各種資料的筆數（不含已刪除），用於匯入前的比較 */
export function countItems(collections: Backup['collections']): Record<string, number> {
  return Object.fromEntries(
    Object.entries(collections).map(([name, items]) => [
      name,
      (items as { deletedAt: string | null }[]).filter((item) => item.deletedAt === null).length,
    ]),
  );
}
