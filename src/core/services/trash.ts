import { useCallback, useEffect, useState } from 'react';
import { subDays } from 'date-fns';
import { IMAGE_KEEP_DAYS } from '@/core/images/purge';
import { COLLECTIONS, useTables, useTags } from '@/core/store';
import type * as t from '@/core/types';
import { toDateKey } from '@/core/utils/date';
import { formatDuration } from './focus';
import { formatMoney, moneyKindLabel } from './money';
import { SEARCH_TYPES, toSearchItems, useSearchItems, type SearchData, type SearchItem } from './search';
import { findTagByName } from './tags';

/*
 * 刪除的資料都還留著，只是標了刪除時間。這裡把它們列出來，還原就是把時間拿掉，
 * 所以標籤、所屬專案、圖片等關聯都會自動接回。
 */

export interface TrashItem {
  collection: string;
  id: string;
  kind: string;
  title: string;
  /** 狀態、所屬項目等補充 */
  info: string;
  body: string;
  /** 還原後在哪裡打開 */
  to: string;
  deletedAt: string;
}

const COLLECTION_OF: Record<SearchItem['type'], keyof SearchData> = {
  task: 'tasks', project: 'projects', product: 'products', goal: 'goals', habit: 'habits', idea: 'ideas', article: 'articles', book: 'books',
  course: 'courses', qa: 'qa', quote: 'quotes', card: 'cards', table: 'tables', review: 'reviews', daily: 'daily',
};

const NO_DATA: SearchData = {
  tasks: [], projects: [], products: [], goals: [], habits: [], ideas: [], articles: [], books: [], courses: [],
  qa: [], quotes: [], cards: [], tables: [], rows: [], reviews: [], daily: [],
};

/** 自動產生的紀錄（關聯、取消打卡、空白的每日一行等）不列出 */
export function buildTrash(
  deleted: Record<string, t.BaseEntity[]>,
  /** 目前還在的內容，用來判斷所屬項目 */
  alive: { items: SearchItem[]; tables: t.Table[]; tags: t.Tag[] },
  now = new Date(),
): TrashItem[] {
  const of = <T>(name: string) => (deleted[name] ?? []) as T[];
  const result: TrashItem[] = [];
  const add = (collection: string, list: t.BaseEntity[], describe: (item: SearchItem) => Pick<TrashItem, 'kind' | 'info'>, found: SearchItem[]) => {
    const deletedAt = new Map(list.map((x) => [x.id, x.deletedAt!]));
    for (const item of found) {
      if (deletedAt.has(item.id)) {
        result.push({ collection, id: item.id, title: item.title, body: item.body, to: item.to, deletedAt: deletedAt.get(item.id)!, ...describe(item) });
      }
    }
  };

  const main: SearchData = {
    ...NO_DATA,
    tasks: of('tasks'), projects: of('projects'), products: of('products'), goals: of('goals'), habits: of('habits'), ideas: of('ideas'), articles: of('articles'),
    books: of('books'), courses: of('courses'), qa: of('qa'), quotes: of('quotes'), cards: of('cards'), tables: of('tables'),
  };
  const found = toSearchItems(main);
  for (const { value, label } of SEARCH_TYPES) {
    const name = COLLECTION_OF[value];
    add(name, main[name], (item) => ({ kind: label, info: item.info }), found.filter((x) => x.type === value));
  }
  // 整張表格都刪除時，還原表格就會一起回來，所以只列出表格還在的列
  const rows = of<t.TableRow>('tableRows');
  add('tableRows', rows, (item) => ({ kind: '表格內容', info: item.info }), toSearchItems({ ...NO_DATA, tables: alive.tables, rows }));

  const push = (collection: string, item: t.BaseEntity, rest: Pick<TrashItem, 'kind' | 'title' | 'to'> & Partial<TrashItem>) =>
    result.push({ collection, id: item.id, deletedAt: item.deletedAt!, info: '', body: '', ...rest });
  for (const x of of<t.ProjectTemplate>('projectTemplates')) {
    push('projectTemplates', x, { kind: '專案範本', title: x.title, body: x.items.map((i) => i.title).join('、'), to: `/projects/templates?open=${x.id}` });
  }
  for (const x of of<t.Tag>('tags')) {
    // 同名標籤已經存在，多半是自動合併掉的
    if (!findTagByName(alive.tags, x.name)) push('tags', x, { kind: '標籤', title: x.name, to: '/tags' });
  }
  const byId = new Map(alive.items.map((x) => [x.id, x]));
  for (const x of of<t.FocusSession>('focusSessions')) {
    push('focusSessions', x, {
      kind: '專注紀錄', title: `${toDateKey(new Date(x.startedAt)).replaceAll('-', '/')} 專注 ${formatDuration(x.focusedSeconds)}`,
      info: byId.get(x.taskId ?? x.projectId ?? '')?.title ?? '', to: '/focus',
    });
  }
  for (const x of of<t.Money>('money')) {
    push('money', x, {
      kind: '收支紀錄', title: `${x.date.replaceAll('-', '/')} ${moneyKindLabel(x.kind)} ${formatMoney(x.amount)}`,
      info: byId.get(x.productId ?? '')?.title ?? '', body: x.note, to: `/products?view=money&period=${x.date.slice(0, 7)}&open=${x.id}`,
    });
  }
  const limit = subDays(now, IMAGE_KEEP_DAYS).toISOString();
  for (const x of of<t.Attachment>('attachments')) {
    const owner = byId.get(x.ownerId);
    if (owner && x.deletedAt! >= limit) push('attachments', x, { kind: '圖片', title: x.name, info: `附在「${owner.title}」`, to: owner.to });
  }
  return result.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

export async function restoreItems(items: TrashItem[]): Promise<void> {
  const byCollection = new Map<string, string[]>();
  for (const { collection, id } of items) byCollection.set(collection, [...(byCollection.get(collection) ?? []), id]);
  for (const [name, ids] of byCollection) {
    await COLLECTIONS.find((c) => c.name === name)!.store.getState().restoreMany(ids);
  }
}

/** 已刪除的內容，新的在前；讀取完成前是 null */
export function useTrash(): { items: TrashItem[] | null; error: string } {
  const [deleted, setDeleted] = useState<Record<string, t.BaseEntity[]> | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const lists = await Promise.all(
        COLLECTIONS.map(async (c) => [c.name, (await c.repository.list({ includeDeleted: true })).filter((x) => x.deletedAt)] as const),
      );
      setDeleted(Object.fromEntries(lists));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
    // 還原後，或其他裝置的變更同步進來時重新整理；稍等一下，讓這次的寫入先完成
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stops = COLLECTIONS.map(({ store }) =>
      store.subscribe(() => {
        clearTimeout(timer);
        timer = setTimeout(() => void load(), 50);
      }),
    );
    return () => {
      clearTimeout(timer);
      stops.forEach((stop) => stop());
    };
  }, [load]);

  const items = useSearchItems();
  const tables = useTables((s) => s.items);
  const tags = useTags((s) => s.items);
  return { items: deleted && buildTrash(deleted, { items, tables, tags }), error };
}
