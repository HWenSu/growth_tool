/** 從剪貼簿或拖放取出圖片。同時帶有純文字時視為貼上文字，不處理 */
export function imageFilesOf(data: DataTransfer | null): File[] {
  if (!data || data.getData('text/plain')) return [];
  return [...data.files].filter((f) => f.type.startsWith('image/'));
}
