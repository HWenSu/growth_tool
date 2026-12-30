import { createStore, delMany, entries, get, keys, set, setMany } from 'idb-keyval';
import { StorageFullError } from '@/core/repository/types';
import { useAttachments } from '@/core/store';
import type { Attachment, EntityType } from '@/core/types';
import { newId } from '@/core/utils/id';
import { compressImage, type Fit } from './compress';

// 圖片存在 IndexedDB：localStorage 只有約 5MB，幾張照片就會滿
const store = createStore('growth-os-images', 'images');
// 圖庫用的小圖，隨時可以重做，所以不備份也不同步
const thumbs = createStore('growth-os-thumbs', 'thumbs');

/**
 * 壓縮圖片並附加到某筆資料。
 * 先存圖片、再存紀錄：中途失敗頂多留下一張沒用到的圖，不會出現破圖。
 */
export async function attachImage(
  ownerType: EntityType, ownerId: string, file: File,
  /** 存檔當下才計算，一次加入多張時順序才會正確 */
  extra: () => Partial<Pick<Attachment, 'section' | 'sortOrder'>> = () => ({}),
  fit?: Fit,
): Promise<Attachment> {
  const { blob, width, height } = await compressImage(file, fit);
  const ref = newId('img');
  try {
    await set(ref, blob, store);
  } catch (error) {
    throw toStorageError(error);
  }
  return useAttachments.getState().add({
    ownerType, ownerId, name: file.name, mimeType: blob.type, storage: 'local', ref, width, height, ...extra(),
  });
}

/** 讀取本機圖片；找不到時回傳 undefined */
export const readImage = (ref: string) => get<Blob>(ref, store);

/** 以下供備份與清理使用 */
export const readAllImages = () => entries<string, Blob>(store);
export const readImageRefs = () => keys<string>(store);
export const writeImages = (images: [string, Blob][]) =>
  setMany(images, store).catch((error) => {
    throw toStorageError(error);
  });
export const deleteImages = async (refs: string[]) => {
  await delMany(refs, store);
  await delMany(refs, thumbs).catch(() => {}); // 小圖清不掉只是多佔一點空間
};

export const readThumb = (ref: string) => get<Blob>(ref, thumbs);
export const writeThumb = (ref: string, blob: Blob) => set(ref, blob, thumbs);

/** 把 IndexedDB 的空間不足錯誤換成看得懂的訊息 */
export function toStorageError(error: unknown) {
  return error instanceof DOMException && error.name === 'QuotaExceededError'
    ? new StorageFullError(error)
    : error;
}
