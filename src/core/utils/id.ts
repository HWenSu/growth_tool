const CHARS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // 32 個字元，去掉容易混淆的 I L O U

/** 產生如 task_8K2M… 的 ID。前綴讓人在 JSON 或試算表裡一眼看出是哪種資料 */
export function newId(prefix: string): string {
  // 不用 crypto.randomUUID：手機以區網 http 網址測試時瀏覽器不提供它
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `${prefix}_${Array.from(bytes, (b) => CHARS[b % 32]).join('')}`;
}
