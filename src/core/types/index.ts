import { z } from 'zod';

/*
 * 所有資料的格式定義。
 * 每個 schema 同時負責兩件事：產生 TypeScript 型別，以及在讀寫時檢查資料是否正確。
 * 之後新增欄位時請加上 .default(...)，舊資料讀進來就會自動補值。
 */

const id = z.string().min(1);
const isoTime = z.iso.datetime(); // 精確時間點，例：2026-12-23T11:00:00.000Z
const dateKey = z.iso.date(); // 當地日期，例：2026-12-23
const weekKey = z.string().regex(/^\d{4}-W\d{2}$/); // 例：2026-W52
const sortOrder = z.number().default(0);

const baseEntity = z.object({
  id,
  createdAt: isoTime,
  updatedAt: isoTime,
  /** 軟刪除：有值代表已刪除，可復原，也能同步到其他裝置 */
  deletedAt: isoTime.nullable().default(null),
});

const taggable = baseEntity.extend({ tagIds: z.array(id).default([]) });

const entityType = z.enum([
  'goal', 'project', 'task', 'habit', 'idea', 'article', 'book',
  'course', 'qa', 'card', 'quote', 'table',
]);

// ── 共用 ──────────────────────────────

export const tagSchema = baseEntity.extend({
  name: z.string().min(1),
  color: z.string().default('gray'),
});

/** 跨模組的自由關聯，例如靈感轉成待辦、金句啟發了文章 */
export const linkSchema = baseEntity.extend({
  fromType: entityType,
  fromId: id,
  toType: entityType,
  toId: id,
  relation: z.enum(['related', 'converted_to', 'inspired_by']).default('related'),
});

export const attachmentSchema = baseEntity.extend({
  ownerType: entityType,
  ownerId: id,
  name: z.string(),
  mimeType: z.string(),
  /** local：ref 是 IndexedDB 的 key；remote：ref 是雲端網址 */
  storage: z.enum(['local', 'remote']),
  ref: z.string().min(1),
  /** 以下只有作品集案例的圖片使用：說明、放在哪一段、順序 */
  caption: z.string().default(''),
  section: z.string().nullable().default(null),
  sortOrder,
  /** 圖片尺寸，載入前就能先留好位置 */
  width: z.number().positive().nullable().default(null),
  height: z.number().positive().nullable().default(null),
});

// ── 計畫與執行 ─────────────────────────

const goalBase = taggable.extend({
  title: z.string().min(1),
  parentId: id.nullable().default(null),
  status: z.enum(['active', 'done', 'dropped']).default('active'),
  keyResults: z
    .array(z.object({ id, title: z.string(), current: z.number(), target: z.number(), unit: z.string() }))
    .default([]),
  sortOrder,
});

/** 年、月、週目標共用一張表；period 與 periodKey 的格式必須相符 */
export const goalSchema = z.discriminatedUnion('period', [
  goalBase.extend({ period: z.literal('year'), periodKey: z.string().regex(/^\d{4}$/) }),
  goalBase.extend({ period: z.literal('month'), periodKey: z.string().regex(/^\d{4}-\d{2}$/) }),
  goalBase.extend({ period: z.literal('week'), periodKey: weekKey }),
]);

export const projectSchema = taggable.extend({
  title: z.string().min(1),
  goalId: id.nullable().default(null),
  status: z.enum(['idea', 'planned', 'active', 'paused', 'done']).default('planned'),
  milestones: z
    .array(z.object({ id, title: z.string(), dueDate: dateKey.nullable(), done: z.boolean(), doneOn: dateKey.nullable().default(null) }))
    .default([]),
  noteHtml: z.string().default(''),
  sortOrder,
});

export const taskSchema = taggable.extend({
  title: z.string().min(1),
  status: z.enum(['todo', 'doing', 'done']).default('todo'),
  priority: z.enum(['high', 'medium', 'low', 'none']).default('none'),
  /** 最晚何時完成 */
  dueDate: dateKey.nullable().default(null),
  /** 打算在哪一週做 */
  plannedWeek: weekKey.nullable().default(null),
  projectId: id.nullable().default(null),
  goalId: id.nullable().default(null),
  estimateMinutes: z.number().int().positive().nullable().default(null),
  noteHtml: z.string().default(''),
  links: z.array(z.object({ title: z.string(), url: z.string() })).default([]),
  /** 完成後自動建立下一次；day 是每月重複時原本的日期 */
  repeat: z
    .object({
      every: z.enum(['day', 'workday', 'week', 'month']),
      interval: z.number().int().positive(),
      day: z.number().int().min(1).max(31).nullable().default(null),
    })
    .nullable()
    .default(null),
  sortOrder,
  completedAt: isoTime.nullable().default(null),
});

export const focusSessionSchema = baseEntity.extend({
  taskId: id.nullable().default(null),
  /** 綁定待辦時，記下當時所屬的專案；待辦之後換專案也不影響歷史時數 */
  projectId: id.nullable().default(null),
  startedAt: isoTime,
  endedAt: isoTime,
  /** 已扣除暫停時間 */
  focusedSeconds: z.number().int().nonnegative(),
  result: z.enum(['completed', 'interrupted']),
  /** 事後補記，不是用計時器記的 */
  manual: z.boolean().default(false),
});

export const habitSchema = taggable.extend({
  title: z.string().min(1),
  goalId: id.nullable().default(null),
  frequency: z
    .discriminatedUnion('type', [
      z.object({ type: z.literal('daily') }),
      /** 1 = 週一 … 7 = 週日 */
      z.object({ type: z.literal('weekdays'), days: z.array(z.number().int().min(1).max(7)).min(1) }),
      z.object({ type: z.literal('timesPerWeek'), times: z.number().int().min(1).max(7) }),
    ])
    .default({ type: 'daily' }),
  archived: z.boolean().default(false),
  sortOrder,
});

export const habitLogSchema = baseEntity.extend({ habitId: id, date: dateKey });

// ── 知識 ──────────────────────────────

export const ideaSchema = taggable.extend({
  content: z.string().min(1),
  status: z.enum(['inbox', 'kept', 'converted', 'archived']).default('inbox'),
});

export const articleSchema = taggable.extend({
  title: z.string().min(1),
  /** 可以留空，例如紙本文章 */
  url: z.string().default(''),
  /** 待讀、精讀、已歸檔 */
  status: z.enum(['unread', 'reading', 'archived']).default('unread'),
  noteHtml: z.string().default(''),
});

export const bookSchema = taggable.extend({
  title: z.string().min(1),
  author: z.string().default(''),
  /** 想讀、在讀、讀完 */
  status: z.enum(['want', 'reading', 'done']).default('want'),
  currentPage: z.number().int().nonnegative().default(0),
  totalPages: z.number().int().positive().nullable().default(null),
  rating: z.number().int().min(1).max(5).nullable().default(null),
  startedOn: dateKey.nullable().default(null),
  finishedOn: dateKey.nullable().default(null),
  /** 核心摘錄 */
  excerpts: z.array(z.object({ id, text: z.string(), page: z.number().int().nonnegative().nullable() })).default([]),
  /** 心得 */
  noteHtml: z.string().default(''),
});

export const courseSchema = taggable.extend({
  title: z.string().min(1),
  url: z.string().default(''),
  /** 想學、在學、學完 */
  status: z.enum(['want', 'learning', 'done']).default('want'),
  finishedOn: dateKey.nullable().default(null),
  chapters: z.array(z.object({ id, title: z.string(), done: z.boolean() })).default([]),
  /** 放在別處的學習筆記，例如 Notion 或 Figma */
  links: z.array(z.object({ title: z.string(), url: z.string() })).default([]),
  noteHtml: z.string().default(''),
});

export const qaSchema = taggable.extend({
  question: z.string().min(1),
  /** 解法或重點；空白代表還沒解答 */
  answerHtml: z.string().default(''),
  /** 來源連結 */
  links: z.array(z.object({ title: z.string(), url: z.string() })).default([]),
});

export const quoteSchema = taggable.extend({
  text: z.string().min(1),
  /** 出處，例如作者與書名 */
  source: z.string().default(''),
  /** 賞析 */
  noteHtml: z.string().default(''),
});

export const cardSchema = taggable.extend({
  front: z.string().min(1),
  back: z.string().default(''),
  example: z.string().default(''),
  kind: z.enum(['word', 'pattern']).default('word'),
  /** 目前的複習間隔；0 是新卡片或剛忘記的 */
  intervalDays: z.number().int().nonnegative().default(0),
  /** 下次複習日；null 是還沒複習過的新卡片 */
  dueOn: dateKey.nullable().default(null),
  lastReviewedOn: dateKey.nullable().default(null),
  reviewCount: z.number().int().nonnegative().default(0),
});

export const tableSchema = taggable.extend({
  title: z.string().min(1),
  columns: z
    .array(
      z.object({
        id,
        name: z.string(),
        type: z.enum(['text', 'number', 'date', 'checkbox', 'select', 'link']),
        /** 單選的選項；改成別的種類後仍保留，才能改回來 */
        options: z.array(z.object({ id, label: z.string() })).default([]),
      }),
    )
    .min(1),
  /** null 代表自訂順序，可以拖曳 */
  sort: z.object({ columnId: id, desc: z.boolean() }).nullable().default(null),
});

/** 每一列分開存，兩台裝置各自改不同列時才不會互相蓋掉 */
export const tableRowSchema = baseEntity.extend({
  tableId: id,
  /** 欄位 ID 對應的內容，依欄位種類解讀 */
  cells: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).default({}),
  sortOrder,
});

/** 一段期間的回顧，每段期間一篇 */
export const reviewSchema = taggable
  .extend({
    period: z.enum(['week', 'month', 'year']),
    periodKey: z.string(),
    good: z.string().default(''),
    learned: z.string().default(''),
    next: z.string().default(''),
  })
  .refine((r) => ({ week: /^\d{4}-W\d{2}$/, month: /^\d{4}-\d{2}$/, year: /^\d{4}$/ })[r.period].test(r.periodKey));

/** 專案範本。day 是從開始日算起的第幾天，開始日是第 1 天 */
export const projectTemplateSchema = taggable.extend({
  title: z.string().min(1),
  items: z
    .array(
      z.object({
        id,
        kind: z.enum(['task', 'milestone']),
        title: z.string(),
        day: z.number().int().positive().nullable().default(null),
        priority: z.enum(['high', 'medium', 'low', 'none']).default('none'),
        estimateMinutes: z.number().int().positive().nullable().default(null),
        tagIds: z.array(id).default([]),
      }),
    )
    .default([]),
});

/** 每日一行，一天一則 */
export const dailyNoteSchema = baseEntity.extend({ date: dateKey, text: z.string().default('') });

// ── 副業 ──────────────────────────────

/** 數位產品 */
export const productSchema = taggable.extend({
  title: z.string().min(1),
  /** 構想、驗證中、製作中、販售中、已停售 */
  status: z.enum(['idea', 'validating', 'making', 'selling', 'retired']).default('idea'),
  /** 給誰、解決什麼 */
  pitch: z.string().default(''),
  price: z.number().nonnegative().nullable().default(null),
  launchedOn: dateKey.nullable().default(null),
  /** 販售頁面 */
  links: z.array(z.object({ title: z.string(), url: z.string() })).default([]),
  /** 製作它的專案，投入時數由這些專案的專注紀錄計算 */
  projectIds: z.array(id).default([]),
  noteHtml: z.string().default(''),
});

/** 一筆收入或支出，金額是實際入帳或付出的台幣 */
export const moneySchema = baseEntity.extend({
  kind: z.enum(['income', 'expense']),
  date: dateKey,
  amount: z.number().positive(),
  productId: id.nullable().default(null),
  note: z.string().default(''),
});

/** 專案的作品集案例，每個專案一篇；null 代表使用自動整理的內容 */
export const caseStudySchema = baseEntity.extend({
  projectId: id,
  background: z.string().nullable().default(null),
  role: z.string().nullable().default(null),
  process: z.string().nullable().default(null),
  outcome: z.string().nullable().default(null),
  reflection: z.string().nullable().default(null),
});

export type BaseEntity = z.infer<typeof baseEntity>;
export type EntityType = z.infer<typeof entityType>;
export type Tag = z.infer<typeof tagSchema>;
export type Link = z.infer<typeof linkSchema>;
export type Attachment = z.infer<typeof attachmentSchema>;
export type Goal = z.infer<typeof goalSchema>;
export type Project = z.infer<typeof projectSchema>;
export type Task = z.infer<typeof taskSchema>;
export type FocusSession = z.infer<typeof focusSessionSchema>;
export type Habit = z.infer<typeof habitSchema>;
export type HabitLog = z.infer<typeof habitLogSchema>;
export type Idea = z.infer<typeof ideaSchema>;
export type Article = z.infer<typeof articleSchema>;
export type Book = z.infer<typeof bookSchema>;
export type Course = z.infer<typeof courseSchema>;
export type Qa = z.infer<typeof qaSchema>;
export type Quote = z.infer<typeof quoteSchema>;
export type Card = z.infer<typeof cardSchema>;
export type Table = z.infer<typeof tableSchema>;
export type TableRow = z.infer<typeof tableRowSchema>;
export type ReviewNote = z.infer<typeof reviewSchema>;
export type ProjectTemplate = z.infer<typeof projectTemplateSchema>;
export type DailyNote = z.infer<typeof dailyNoteSchema>;
export type Product = z.infer<typeof productSchema>;
export type Money = z.infer<typeof moneySchema>;
export type CaseStudy = z.infer<typeof caseStudySchema>;
