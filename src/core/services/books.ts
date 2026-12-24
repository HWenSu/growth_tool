import { useBooks } from '@/core/store';
import type { Book } from '@/core/types';
import { toDateKey } from '@/core/utils/date';
import { newId } from '@/core/utils/id';

export type Excerpt = Book['excerpts'][number];

export const BOOK_STATUSES: { value: Book['status']; label: string }[] = [
  { value: 'reading', label: '在讀' },
  { value: 'want', label: '想讀' },
  { value: 'done', label: '讀完' },
];

export const bookStatusLabel = (status: Book['status']) => BOOK_STATUSES.find((s) => s.value === status)!.label;

const getBook = (id: string) => {
  const book = useBooks.getState().items.find((b) => b.id === id);
  if (!book) throw new Error('找不到這本書。');
  return book;
};

const compareKey = (title: string) => title.replace(/[《》\s]/g, '').toLowerCase();

export async function addBook(text: string): Promise<Book> {
  // 從別處貼上的書名常帶書名號，只在整段都包住時去掉
  const title = /^《([^《》]+)》$/.exec(text.trim())?.[1]?.trim() || text.trim();
  const same = useBooks.getState().items.find((b) => compareKey(b.title) === compareKey(title));
  if (same) throw new Error(`「${same.title}」已經在「${bookStatusLabel(same.status)}」裡。`);
  return useBooks.getState().add({ title });
}

/** 第一次開始讀與讀完時自動記下日期。改回來不會清掉，誤點也不會遺失 */
export async function setBookStatus(id: string, status: Book['status']) {
  const book = getBook(id);
  const today = toDateKey();
  await useBooks.getState().update(id, {
    status,
    ...(status === 'reading' && { startedOn: book.startedOn ?? today }),
    ...(status === 'done' && { finishedOn: book.finishedOn ?? today }),
  });
}

/** 檢查頁數，沒問題時回傳空字串 */
export function pageError(currentPage: number, totalPages: number | null): string {
  return totalPages !== null && currentPage > totalPages ? '目前頁數不能超過總頁數。' : '';
}

/** 想讀的書一填頁數，就當作開始讀了 */
export async function setCurrentPage(id: string, currentPage: number) {
  const book = getBook(id);
  if (book.status === 'want' && currentPage > 0) await setBookStatus(id, 'reading');
  await useBooks.getState().update(id, { currentPage });
}

/** 每次都從最新資料改，避免連續編輯時互相蓋掉 */
export const editExcerpts = async (id: string, edit: (excerpts: Excerpt[]) => Excerpt[]) =>
  useBooks.getState().update(id, { excerpts: edit(getBook(id).excerpts) });

export const addExcerpt = (id: string, text: string, page: number | null) =>
  editExcerpts(id, (list) => [...list, { id: newId('ex'), text: text.trim(), page }]);

/** 在讀的把最近動過的放前面，讀完的依讀完日期，想讀的依加入時間 */
export function sortBooks(books: Book[], status: Book['status']): Book[] {
  const key = (b: Book) =>
    status === 'done' ? (b.finishedOn ?? '') : status === 'reading' ? b.updatedAt : b.createdAt;
  return [...books].sort((a, b) => key(b).localeCompare(key(a)) || b.createdAt.localeCompare(a.createdAt));
}

export const finishedInYear = (books: Book[], year: string) =>
  books.filter((b) => b.status === 'done' && b.finishedOn?.startsWith(year)).length;
