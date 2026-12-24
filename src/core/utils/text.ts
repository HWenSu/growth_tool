const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&nbsp;': ' ', '&quot;': '"', '&amp;': '&' };

/** 取出富文字的純文字，供搜尋使用 */
export const htmlToText = (html: string) =>
  html
    .replace(/<\/(p|li|h\d|blockquote)>|<br\s*\/?>/g, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(lt|gt|nbsp|quot|amp);/g, (entity) => ENTITIES[entity]!)
    .trim();

/** 整理成可以安全開啟的網址；不是 http(s) 就回傳 null */
export function toHttpUrl(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) && !/^[^/]+:\d/.test(text) ? text : `${text.startsWith('localhost') ? 'http' : 'https'}://${text}`);
    const isWeb = url.protocol === 'http:' || url.protocol === 'https:';
    return isWeb && (url.hostname.includes('.') || url.hostname === 'localhost') ? url.href : null;
  } catch {
    return null;
  }
}

/** 用網域加路徑代替完整網址，比較好讀 */
export const urlName = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

/** 只取網域，例：medium.com */
export const siteName = (url: string) => urlName(url).split(/[/?#]/)[0]!;
