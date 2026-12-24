import { useLinks, useQuotes } from '@/core/store';
import type { Book, Quote } from '@/core/types';
import { captureIdea } from './ideas';

/** 常見的修辭，點一下就加上同名的共用標籤 */
export const RHETORIC = ['譬喻', '擬人', '排比', '對比', '誇飾', '設問', '雙關', '象徵', '層遞', '倒裝'];

/**
 * 把「句子。——出處」拆開。
 * 破折號前面要是句尾標點、引號或換行，才不會把「人生——就是這樣」也拆掉。
 */
export function splitSource(input: string): { text: string; source: string } {
  const text = input.trim();
  const match = /^(.*(?:[。！？.!?…」』”"]|\n))\s*(?:——|—|--)\s*([^—\n]{1,80})$/s.exec(text);
  return match ? { text: match[1]!.trim(), source: match[2]!.trim() } : { text, source: '' };
}

const compareKey = (text: string) => text.replace(/[\s\p{P}]/gu, '').toLowerCase() || text.trim();

export const findQuote = (quotes: Quote[], text: string) => quotes.find((q) => compareKey(q.text) === compareKey(text));

type NewQuote = { text: string } & Partial<Pick<Quote, 'source' | 'tagIds'>>;

export async function addQuote(input: NewQuote): Promise<Quote> {
  if (findQuote(useQuotes.getState().items, input.text)) throw new Error('這句已經收藏過了。');
  return useQuotes.getState().add({ ...input, text: input.text.trim() });
}

/** 從書的摘錄收進金句，自動帶入出處並記錄來自哪本書 */
export async function quoteFromBook(book: Book, text: string): Promise<Quote> {
  const quote = await addQuote({ text, source: `${book.author}《${book.title}》`, tagIds: book.tagIds });
  await useLinks.getState().add({
    fromType: 'book', fromId: book.id, toType: 'quote', toId: quote.id, relation: 'converted_to',
  });
  return quote;
}

/** 由這句話想到的事，存進收件匣並記下來源 */
export async function addInspiredIdea(quoteId: string, content: string) {
  const idea = await captureIdea(content);
  await useLinks.getState().add({
    fromType: 'idea', fromId: idea.id, toType: 'quote', toId: quoteId, relation: 'inspired_by',
  });
  return idea;
}

function score(text: string): number {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  // 多攪拌一次，否則只差一個字的日期會得到相近的分數
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/** 每天固定一則：同一天在每台裝置上都相同，刪掉別的句子也不會跟著換 */
export function quoteOfDay(quotes: Quote[], today: string): Quote | undefined {
  return quotes.reduce<Quote | undefined>(
    (best, q) => (!best || score(today + q.id) > score(today + best.id) ? q : best),
    undefined,
  );
}
