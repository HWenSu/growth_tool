import { useMemo } from 'react';
import { useArticles, useBooks, useCards, useCourses, useDailyNotes, useGoals, useHabits, useIdeas, useProducts, useProjects, useQa, useQuotes, useReviews, useTableRows, useTables, useTags, useTasks } from '@/core/store';
import type * as t from '@/core/types';
import { matchesNormalized, matchesTags, normalize } from '@/core/utils/search';
import { htmlToText, siteName, urlName } from '@/core/utils/text';
import { articleStatusLabel } from './articles';
import { bookStatusLabel } from './books';
import { cardKindLabel } from './cards';
import { courseStatusLabel } from './courses';
import { dayPath } from './dailyNotes';
import { isAnswered } from './qa';
import { describeFrequency } from './habits';
import { firstLine } from './links';
import { describeGoalPeriod, goalPath } from './plan';
import { productStatusLabel } from './products';
import { projectStatusLabel } from './projects';
import { describeReview, isWritten, reviewPath } from './reviewNotes';
import { rowText, rowTitle } from './tables';

export type SearchType = 'task' | 'project' | 'product' | 'goal' | 'habit' | 'idea' | 'article' | 'book' | 'course' | 'qa' | 'quote' | 'card' | 'table' | 'review' | 'daily';

export const SEARCH_TYPES: { value: SearchType; label: string }[] = [
  { value: 'task', label: '待辦' },
  { value: 'project', label: '專案' },
  { value: 'product', label: '產品' },
  { value: 'goal', label: '目標' },
  { value: 'habit', label: '習慣' },
  { value: 'idea', label: '靈感' },
  { value: 'article', label: '文章' },
  { value: 'book', label: '閱讀' },
  { value: 'course', label: '課程' },
  { value: 'qa', label: '問答' },
  { value: 'quote', label: '金句' },
  { value: 'card', label: '語言卡片' },
  { value: 'table', label: '表格' },
  { value: 'review', label: '回顧' },
  { value: 'daily', label: '每日一行' },
];

export interface SearchItem {
  type: SearchType;
  id: string;
  title: string;
  /** 標題以外也能搜尋的內容 */
  body: string;
  /** 顯示在標題下方的補充，例如狀態 */
  info: string;
  tagIds: string[];
  updatedAt: string;
  /** 打開這一筆的網址 */
  to: string;
}

const IDEA_INFO = { inbox: '收件匣', kept: '', converted: '已轉換', archived: '已封存' };

export interface SearchData {
  tasks: t.Task[];
  projects: t.Project[];
  products: t.Product[];
  goals: t.Goal[];
  habits: t.Habit[];
  ideas: t.Idea[];
  articles: t.Article[];
  books: t.Book[];
  courses: t.Course[];
  qa: t.Qa[];
  quotes: t.Quote[];
  cards: t.Card[];
  tables: t.Table[];
  rows: t.TableRow[];
  reviews: t.ReviewNote[];
  daily: t.DailyNote[];
}

/** 把各模組的資料整理成相同的格式，最近更新的在前。之後新增模組時，在這裡加一段即可 */
export function toSearchItems({ tasks, projects, products, goals, habits, ideas, articles, books, courses, qa, quotes, cards, tables, rows, reviews, daily }: SearchData): SearchItem[] {
  const base = ({ id, tagIds, updatedAt }: { id: string; tagIds: string[]; updatedAt: string }) => ({ id, tagIds, updatedAt });
  const items: SearchItem[] = [
    ...tasks.map((t): SearchItem => ({
      ...base(t), type: 'task', title: t.title, to: `/tasks?open=${t.id}`,
      body: [htmlToText(t.noteHtml), ...t.links.map((l) => `${l.title} ${l.url}`)].join('\n').trim(),
      info: t.status === 'done' ? '已完成' : '',
    })),
    ...projects.map((p): SearchItem => ({
      ...base(p), type: 'project', title: p.title, to: `/projects?open=${p.id}`,
      body: [...p.milestones.map((m) => m.title), htmlToText(p.noteHtml)].join('\n').trim(), info: projectStatusLabel(p.status),
    })),
    ...products.map((p): SearchItem => ({
      ...base(p), type: 'product', title: p.title, to: `/products?open=${p.id}`,
      body: [p.pitch, htmlToText(p.noteHtml), ...p.links.map((l) => `${l.title} ${urlName(l.url)}`.trim())].filter(Boolean).join('\n'),
      info: productStatusLabel(p.status),
    })),
    ...goals.map((g): SearchItem => ({
      ...base(g), type: 'goal', title: g.title, to: goalPath(g),
      body: g.keyResults.map((k) => k.title).join('\n'), info: describeGoalPeriod(g),
    })),
    ...habits.map((h): SearchItem => ({
      ...base(h), type: 'habit', title: h.title, to: `/habits?open=${h.id}`,
      body: '', info: h.archived ? '已封存' : describeFrequency(h.frequency),
    })),
    ...ideas.map((i): SearchItem => {
      const title = firstLine(i.content);
      return {
        ...base(i), type: 'idea', title, to: `${i.status === 'inbox' ? '/inbox' : '/ideas'}?open=${i.id}`,
        body: i.content.trim().slice(title.length).trim(), info: IDEA_INFO[i.status],
      };
    }),
    ...articles.map((a): SearchItem => ({
      ...base(a), type: 'article', title: a.title, to: `/articles?open=${a.id}`,
      body: [htmlToText(a.noteHtml), urlName(a.url)].filter(Boolean).join('\n'),
      info: [articleStatusLabel(a.status), siteName(a.url)].filter(Boolean).join('・'),
    })),
    ...books.map((b): SearchItem => ({
      ...base(b), type: 'book', title: b.title, to: `/books?open=${b.id}`,
      body: [...b.excerpts.map((x) => x.text), htmlToText(b.noteHtml), b.author].filter(Boolean).join('\n'),
      info: [bookStatusLabel(b.status), b.author].filter(Boolean).join('・'),
    })),
    ...courses.map((c): SearchItem => ({
      ...base(c), type: 'course', title: c.title, to: `/courses?open=${c.id}`,
      body: [htmlToText(c.noteHtml), ...c.chapters.map((x) => x.title), ...c.links.map((l) => l.title || urlName(l.url)), urlName(c.url)]
        .filter(Boolean).join('\n'),
      info: [courseStatusLabel(c.status), siteName(c.url)].filter(Boolean).join('・'),
    })),
    ...qa.map((q): SearchItem => ({
      ...base(q), type: 'qa', title: q.question, to: `/qa?open=${q.id}`,
      body: [htmlToText(q.answerHtml), ...q.links.map((l) => `${l.title} ${urlName(l.url)}`.trim())].filter(Boolean).join('\n'),
      info: isAnswered(q) ? '已解答' : '待解答',
    })),
    ...quotes.map((q): SearchItem => ({
      ...base(q), type: 'quote', title: q.text, to: `/quotes?open=${q.id}`,
      body: [htmlToText(q.noteHtml), q.source].filter(Boolean).join('\n'),
      info: q.source,
    })),
    ...cards.map((c): SearchItem => ({
      ...base(c), type: 'card', title: c.front, to: `/cards?open=${c.id}`,
      body: [c.back, c.example].filter(Boolean).join('\n'), info: cardKindLabel(c.kind),
    })),
    ...tables.map((t): SearchItem => ({
      ...base(t), type: 'table', title: t.title, to: `/tables?table=${t.id}`,
      body: t.columns.map((c) => c.name).join('、'), info: '',
    })),
    // 每一列都能單獨找到，標籤沿用所屬的表格；表格已刪除的不列出
    ...rows.flatMap((r): SearchItem[] => {
      const table = tables.find((t) => t.id === r.tableId);
      if (!table) return [];
      return [{
        ...base({ ...r, tagIds: table.tagIds }), type: 'table', title: rowTitle(table, r),
        to: `/tables?table=${table.id}&open=${r.id}`, body: rowText(table, r).replace(/\n+/g, '\n').trim(), info: table.title,
      }];
    }),
    ...reviews.filter(isWritten).map((r): SearchItem => ({
      ...base(r), type: 'review', title: `${describeReview(r)}回顧`, to: reviewPath(r),
      body: [r.good, r.learned, r.next].filter(Boolean).join('\n'), info: '',
    })),
    ...daily.filter((d) => d.text.trim()).map((d): SearchItem => ({
      ...base({ ...d, tagIds: [] }), type: 'daily', title: d.text, to: dayPath(d.date), body: '', info: d.date.replaceAll('-', '/'),
    })),
  ];
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** 所有模組的可搜尋內容 */
export function useSearchItems(): SearchItem[] {
  const tasks = useTasks((s) => s.items);
  const projects = useProjects((s) => s.items);
  const products = useProducts((s) => s.items);
  const goals = useGoals((s) => s.items);
  const habits = useHabits((s) => s.items);
  const ideas = useIdeas((s) => s.items);
  const articles = useArticles((s) => s.items);
  const books = useBooks((s) => s.items);
  const courses = useCourses((s) => s.items);
  const qa = useQa((s) => s.items);
  const quotes = useQuotes((s) => s.items);
  const cards = useCards((s) => s.items);
  const tables = useTables((s) => s.items);
  const rows = useTableRows((s) => s.items);
  const reviews = useReviews((s) => s.items);
  const daily = useDailyNotes((s) => s.items);

  return useMemo(
    () => toSearchItems({ tasks, projects, products, goals, habits, ideas, articles, books, courses, qa, quotes, cards, tables, rows, reviews, daily }),
    [tasks, projects, products, goals, habits, ideas, articles, books, courses, qa, quotes, cards, tables, rows, reviews, daily],
  );
}

/** 標籤名稱也算符合；標題符合的排在前面，其餘依最近更新 */
export function useSearch(items: SearchItem[], query: string, tagIds: string[]): SearchItem[] {
  const tags = useTags((s) => s.items);
  // 內容只整理一次，每打一個字不用重來
  const targets = useMemo(() => {
    const names = new Map(tags.map((t) => [t.id, t.name]));
    return items.map((item) => ({
      item,
      title: normalize(item.title),
      all: normalize([item.title, item.body, ...item.tagIds.map((id) => names.get(id) ?? '')].join('\n')),
    }));
  }, [items, tags]);
  return useMemo(() => {
    const found = targets.filter((t) => matchesTags(t.item.tagIds, tagIds) && matchesNormalized(t.all, query));
    if (!query.trim()) return found.map((t) => t.item);
    const inTitle = found.filter((t) => matchesNormalized(t.title, query));
    const first = new Set(inTitle);
    return [...inTitle, ...found.filter((t) => !first.has(t))].map((t) => t.item);
  }, [targets, query, tagIds]);
}
