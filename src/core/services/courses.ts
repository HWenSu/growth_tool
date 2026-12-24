import { useCourses } from '@/core/store';
import type { Course } from '@/core/types';
import { toDateKey } from '@/core/utils/date';
import { newId } from '@/core/utils/id';
import { rearrange } from '@/core/utils/order';
import { urlName } from '@/core/utils/text';
import { parseArticleInput, sameUrl } from './articles';

export type Chapter = Course['chapters'][number];

export const COURSE_STATUSES: { value: Course['status']; label: string }[] = [
  { value: 'learning', label: '在學' },
  { value: 'want', label: '想學' },
  { value: 'done', label: '學完' },
];

export const courseStatusLabel = (status: Course['status']) => COURSE_STATUSES.find((s) => s.value === status)!.label;

const getCourse = (id: string) => {
  const course = useCourses.getState().items.find((c) => c.id === id);
  if (!course) throw new Error('找不到這門課程。');
  return course;
};

export const findCourseByUrl = (courses: Course[], url: string) => courses.find((c) => c.url && sameUrl(c.url, url));

/** 標為學完時記下日期；改回來不會清掉，誤點也不會遺失 */
export const setCourseStatus = async (id: string, status: Course['status']) =>
  useCourses.getState().update(id, {
    status,
    ...(status === 'done' && { finishedOn: getCourse(id).finishedOn ?? toDateKey() }),
  });

/** 可以只打名稱、只貼網址，或名稱與網址一起貼 */
export async function addCourse(text: string): Promise<Course> {
  const { items, add } = useCourses.getState();
  const parsed = parseArticleInput(text);
  const title = parsed ? parsed.title || urlName(parsed.url) : text.trim();
  const url = parsed?.url ?? '';
  const same = (url && findCourseByUrl(items, url)) || items.find((c) => c.title === title);
  if (same) throw new Error(`「${same.title}」已經在「${courseStatusLabel(same.status)}」裡。`);
  return add({ title, url });
}

/** 一行一章。從課程網站複製時常夾帶項目符號與單獨一行的影片長度，一併清掉 */
export const parseChapters = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.replace(/^\s*[-*•·▪◦☐☑✓]\s*/, '').trim())
    .filter((line) => line && !/^(\d{1,3}(:\d{2}){1,2}|\d+\s*(分鐘|分|小時|mins?|hrs?))$/i.test(line));

/** 每次都從最新資料改，避免連續勾選時互相蓋掉 */
export const editChapters = async (id: string, edit: (chapters: Chapter[]) => Chapter[]) =>
  useCourses.getState().update(id, { chapters: edit(getCourse(id).chapters) });

/** visibleIds 是拖曳後畫面上的順序；收起來的章節留在原位 */
export const reorderChapters = (id: string, visibleIds: string[]) => editChapters(id, (list) => rearrange(list, visibleIds));

/** 回傳新增的章節 ID，供復原使用 */
export async function addChapters(id: string, text: string): Promise<string[]> {
  const added = parseChapters(text).map((title) => ({ id: newId('ch'), title, done: false }));
  if (added.length === 0) throw new Error('請輸入章節名稱，一行一章。');
  await editChapters(id, (list) => [...list, ...added]);
  return added.map((c) => c.id);
}

/** 想學的課程一勾章節，就當作開始學了 */
export async function setChapterDone(id: string, chapterId: string, done: boolean) {
  const course = getCourse(id);
  await useCourses.getState().update(id, {
    chapters: course.chapters.map((c) => (c.id === chapterId ? { ...c, done } : c)),
    ...(done && course.status === 'want' && { status: 'learning' as const }),
  });
}

export const nextChapter = (course: Course) => course.chapters.find((c) => !c.done);

export const chapterProgress = (course: Course) => ({
  done: course.chapters.filter((c) => c.done).length,
  total: course.chapters.length,
});

/** 在學與學完的，把最近動過的放前面；想學的依加入時間 */
export function sortCourses(courses: Course[], status: Course['status']): Course[] {
  const key = (c: Course) => (status === 'want' ? c.createdAt : c.updatedAt);
  return [...courses].sort((a, b) => key(b).localeCompare(key(a)));
}
