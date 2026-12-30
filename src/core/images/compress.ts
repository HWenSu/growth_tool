const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.82;

/** 依最長邊等比例縮小，不放大 */
export function fitWithin(width: number, height: number, maxEdge = MAX_EDGE) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** 把手機照片縮小並轉成 JPEG；GIF 保留原檔以免失去動畫 */
export async function compressImage(file: Blob, maxEdge = MAX_EDGE): Promise<Blob> {
  if (file.type === 'image/gif') return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file); // 會自動依照片方向資訊轉正
  } catch (error) {
    throw new Error('這個瀏覽器無法開啟此圖片，請改用 JPG 或 PNG。', { cause: error });
  }

  const { width, height } = fitWithin(bitmap.width, bitmap.height, maxEdge);
  const resized = width !== bitmap.width;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff'; // JPEG 沒有透明，透明處補白
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const result = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY),
  );
  if (!result) throw new Error('圖片壓縮失敗，請再試一次。');
  // 原圖本來就夠小時，保留原檔
  return !resized && file.size <= result.size ? file : result;
}
