export const downloadText = (text: string, name: string, type = 'text/markdown') =>
  downloadBlob(new Blob([text], { type: `${type};charset=utf-8` }), name);

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // 太早釋放，部分瀏覽器會下載失敗
}
