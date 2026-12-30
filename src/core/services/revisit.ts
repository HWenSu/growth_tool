import type { Article, Book, Idea, Qa, ReviewNote } from '@/core/types';
import { shiftDay, toDateKey } from '@/core/utils/date';
import { dailyOrder } from '@/core/utils/pick';
import { htmlToText } from '@/core/utils/text';
import { describeReview, reviewPath } from './reviewNotes';

export interface Memory {
  id: string;
  kind: string;
  text: string;
  /** 出自哪裡；沒有就是空字串 */
  source: string;
  to: string;
}

interface Sources {
  books: Book[];
  articles: Article[];
  qa: Qa[];
  ideas: Idea[];
  reviews: ReviewNote[];
}

const MIN_AGE_DAYS = 7;

/** 一週以前寫下、值得再看一次的內容。金句已經另外顯示，不放進來 */
export function memoriesOf({ books, articles, qa, ideas, reviews }: Sources, today: string): Memory[] {
  const limit = shiftDay(today, -MIN_AGE_DAYS);
  const isOld = (item: { createdAt: string }) => toDateKey(new Date(item.createdAt)) <= limit;
  const all: Memory[] = [
    ...books.filter(isOld).flatMap((b) =>
      b.excerpts.map((x) => ({ id: x.id, kind: '書摘', text: x.text, source: `《${b.title}》`, to: `/books?open=${b.id}` })),
    ),
    ...articles.filter(isOld).map((a) => ({
      id: a.id, kind: '文章筆記', text: htmlToText(a.noteHtml), source: a.title, to: `/articles?open=${a.id}`,
    })),
    ...qa.filter(isOld).map((q) => ({
      id: q.id, kind: '問答', text: htmlToText(q.answerHtml), source: q.question, to: `/qa?open=${q.id}`,
    })),
    ...ideas.filter((i) => i.status === 'kept' && isOld(i)).map((i) => ({
      id: i.id, kind: '靈感', text: i.content, source: '', to: `/ideas?open=${i.id}`,
    })),
    ...reviews.filter(isOld).map((r) => ({
      id: r.id, kind: '回顧', text: r.learned, source: describeReview(r), to: reviewPath(r),
    })),
  ];
  return dailyOrder(all.filter((m) => m.text.trim()), today);
}
