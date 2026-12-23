import { createStore, get, set } from 'idb-keyval';
import { StorageFullError } from '@/core/repository/types';
import { useAttachments } from '@/core/store';
import type { Attachment, EntityType } from '@/core/types';
import { newId } from '@/core/utils/id';
import { compressImage } from './compress';

// 圖片存在 IndexedDB：localStorage 只有約 5MB，幾張照片就會滿
const store = createStore('growth-os-images', 'images');

/**
 * 壓縮圖片並附加到某筆資料。
 * 先存圖片、再存紀錄：中途失敗頂多留下一張沒用到的圖，不會出現破圖。
 */
export async function attachImage(ownerType: EntityType, ownerId: string, file: File): Promise<Attachment> {
  const blob = await compressImage(file);
  const ref = newId('img');
  try {
    await set(ref, blob, store);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') throw new StorageFullError(error);
    throw error;
  }
  return useAttachments.getState().add({
    ownerType, ownerId, name: file.name, mimeType: blob.type, storage: 'local', ref,
  });
}

/** 讀取本機圖片；找不到時回傳 undefined */
export const readImage = (ref: string) => get<Blob>(ref, store);
