import { base64ToBlob, blobToBase64 } from '@/core/backup/base64';
import { readImage, readImageRefs, readThumb, writeImages, writeThumb } from '@/core/images';
import { compressImage, fitLong } from '@/core/images/compress';
import { findExpired } from '@/core/images/purge';
import { COLLECTIONS, useAttachments } from '@/core/store';
import type { Attachment } from '@/core/types';
import { callApi } from './api';
import { readConfig, type SyncConfig, type SyncState } from './config';

const RETRY_MS = 10 * 60_000;
/** 雲端還沒有的圖片先記下時間，避免每次同步都重問 */
const notFoundAt = new Map<string, number>();
const downloading = new Map<string, Promise<Blob | undefined>>();

function download(config: SyncConfig, ref: string): Promise<Blob | undefined> {
  const running = downloading.get(ref);
  if (running) return running;
  const task = (async () => {
    const result = await callApi(config, 'getImage', { ref });
    if (!result.found) {
      notFoundAt.set(ref, Date.now());
      return undefined;
    }
    const blob = base64ToBlob(result.base64!, result.type!);
    await writeImages([[ref, blob]]);
    return blob;
  })().finally(() => downloading.delete(ref));
  downloading.set(ref, task);
  return task;
}

/** 讀取圖片；這台裝置沒有時從雲端下載 */
export async function loadImage(ref: string): Promise<Blob | undefined> {
  const local = await readImage(ref);
  const config = readConfig();
  return local ?? (config && !config.paused ? download(config, ref) : undefined);
}

const THUMB_FIT = fitLong(640, 1_500_000);
let making: Promise<unknown> = Promise.resolve();

/** 讀取小圖，沒有就用原圖做一張。一次只做一張，手機才不會記憶體不足 */
export async function loadThumb(ref: string): Promise<Blob | undefined> {
  const saved = await readThumb(ref).catch(() => undefined);
  if (saved) return saved;
  const original = await loadImage(ref);
  if (!original) return undefined;
  const task = making.then(async () => {
    const { blob } = await compressImage(original, THUMB_FIT);
    await writeThumb(ref, blob).catch(() => {}); // 空間不足時每次重做，仍然看得到
    return blob;
  });
  making = task.catch(() => {});
  return task.catch(() => original);
}

/** 上傳還沒上傳的，下載這台沒有的。全部下載是為了離線能看，匯出備份也才完整 */
export async function syncImages(config: SyncConfig, state: SyncState, save: () => void, isCurrent: () => boolean) {
  const attachments = useAttachments.getState().items.filter((a) => a.storage === 'local');
  if (attachments.length === 0) return;

  const lists = await Promise.all(COLLECTIONS.map((c) => c.repository.list({ includeDeleted: true })));
  const deletedAtById = new Map(lists.flat().map((item) => [item.id, item.deletedAt]));
  const expired = new Set(findExpired(attachments as Attachment[], deletedAtById));
  const stored = new Set(await readImageRefs());

  // 多筆紀錄可能共用同一張圖片，只處理一次
  for (const ref of new Set(attachments.map((a) => a.ref))) {
    if (!isCurrent()) return;
    if (stored.has(ref)) {
      if (state.images.includes(ref)) continue;
      const blob = await readImage(ref);
      if (!blob) continue;
      await callApi(config, 'putImage', { ref, type: blob.type, base64: await blobToBase64(blob) });
      state.images.push(ref);
      save();
    } else if (!expired.has(ref) && Date.now() - (notFoundAt.get(ref) ?? 0) > RETRY_MS) {
      if (await download(config, ref)) {
        state.images.push(ref);
        save();
      }
    }
  }
}
