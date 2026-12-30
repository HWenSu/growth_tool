import type { z } from 'zod';
import { useStore, type StoreApi } from 'zustand';
import { LocalRepository } from '@/core/repository/local';
import type { Repository } from '@/core/repository/types';
import * as t from '@/core/types';
import { createCollection } from './createCollection';

type LoadState = {
  items: t.BaseEntity[];
  load: () => Promise<void>;
  error: Error | null;
  updateMany(patches: { id: string; patch: object }[]): Promise<void>;
  restoreMany(ids: string[]): Promise<void>;
};

export interface CollectionInfo {
  name: string;
  /** 顯示給使用者看的名稱 */
  label: string;
  schema: z.ZodType<t.BaseEntity>;
  repository: Pick<Repository<t.BaseEntity>, 'list' | 'replaceMany'>;
  store: Pick<StoreApi<LoadState>, 'getState' | 'getInitialState' | 'subscribe'>;
}

/** 所有資料種類。用 collection() 建立的資料會自動登記，備份也會自動包含 */
export const COLLECTIONS: CollectionInfo[] = [];

/** 更換後端時只改這裡：把 LocalRepository 換成其他 Repository 實作 */
function collection<T extends t.BaseEntity, Input>(
  name: string,
  label: string,
  idPrefix: string,
  schema: z.ZodType<T, Input>,
) {
  const repository = new LocalRepository(name, schema);
  const store = createCollection(idPrefix, schema, repository);
  COLLECTIONS.push({ name, label, schema, repository, store });
  return store;
}

export const useTags = collection('tags', '標籤', 'tag', t.tagSchema);
export const useLinks = collection('links', '關聯', 'link', t.linkSchema);
export const useAttachments = collection('attachments', '圖片', 'att', t.attachmentSchema);
export const useGoals = collection('goals', '目標', 'goal', t.goalSchema);
export const useProjects = collection('projects', '專案', 'proj', t.projectSchema);
export const useTasks = collection('tasks', '待辦', 'task', t.taskSchema);
export const useFocusSessions = collection('focusSessions', '專注紀錄', 'focus', t.focusSessionSchema);
export const useHabits = collection('habits', '習慣', 'habit', t.habitSchema);
export const useHabitLogs = collection('habitLogs', '習慣打卡', 'hlog', t.habitLogSchema);
export const useIdeas = collection('ideas', '靈感', 'idea', t.ideaSchema);
export const useArticles = collection('articles', '文章', 'art', t.articleSchema);
export const useBooks = collection('books', '書籍', 'book', t.bookSchema);
export const useCourses = collection('courses', '課程', 'course', t.courseSchema);
export const useQa = collection('qa', '問答', 'qa', t.qaSchema);
export const useQuotes = collection('quotes', '金句', 'quote', t.quoteSchema);
export const useCards = collection('cards', '語言卡片', 'card', t.cardSchema);
export const useTables = collection('tables', '表格', 'table', t.tableSchema);
export const useTableRows = collection('tableRows', '表格內容', 'row', t.tableRowSchema);
export const useReviews = collection('reviews', '回顧筆記', 'review', t.reviewSchema);
export const useTemplates = collection('projectTemplates', '專案範本', 'tmpl', t.projectTemplateSchema);
export const useDailyNotes = collection('dailyNotes', '每日一行', 'day', t.dailyNoteSchema);
export const useCaseStudies = collection('caseStudies', '作品集案例', 'case', t.caseStudySchema);
export const useProducts = collection('products', '產品', 'prod', t.productSchema);
export const useMoney = collection('money', '收支紀錄', 'money', t.moneySchema);

/** 啟動時載入全部資料。讀取失敗不會丟出錯誤，請用 useLoadErrors 取得 */
export async function loadAll(): Promise<void> {
  await Promise.all(COLLECTIONS.map(({ store }) => store.getState().load()));
}

/** 目前讀取失敗的資料 */
export function useLoadErrors(): Error[] {
  // COLLECTIONS 在啟動後是固定不變的陣列，因此每次呼叫 hook 的順序與數量都相同
  return COLLECTIONS.map(({ store }) => useStore(store, (s) => s.error)).filter((e) => e !== null);
}
