import { useMemo } from 'react';
import { useStore } from 'zustand';
import { COLLECTIONS, useTags } from '@/core/store';
import type { Tag } from '@/core/types';

export const TAG_COLORS = [
  { value: 'gray', label: '灰' },
  { value: 'red', label: '紅' },
  { value: 'orange', label: '橘' },
  { value: 'yellow', label: '黃' },
  { value: 'green', label: '綠' },
  { value: 'teal', label: '青' },
  { value: 'blue', label: '藍' },
  { value: 'purple', label: '紫' },
];

/** 去掉前後空白與開頭的 #，使用者習慣打 #設計 也沒問題 */
export const cleanTagName = (name: string) => name.trim().replace(/^[#＃]+/, '').trim();

const sameName = (a: string, b: string) =>
  a.normalize('NFKC').toLowerCase() === b.normalize('NFKC').toLowerCase();

export const findTagByName = (tags: Tag[], name: string) =>
  tags.find((tag) => sameName(tag.name, cleanTagName(name)));

export const sortTags = (tags: Tag[]) =>
  [...tags].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));

/** 取得同名標籤；沒有就建立。大小寫與全半形視為相同，避免 UI 和 ui 變成兩個標籤 */
export async function ensureTag(name: string): Promise<Tag> {
  const clean = cleanTagName(name);
  if (!clean) throw new Error('請輸入標籤名稱。');
  return findTagByName(useTags.getState().items, clean) ?? useTags.getState().add({ name: clean });
}

export async function updateTag(id: string, input: { name: string; color: string }): Promise<void> {
  const name = cleanTagName(input.name);
  if (!name) throw new Error('請輸入標籤名稱。');
  const existing = findTagByName(useTags.getState().items, name);
  if (existing && existing.id !== id) throw new Error(`已經有「${existing.name}」這個標籤了。`);
  await useTags.getState().update(id, { name, color: input.color });
}

/** 每個標籤被幾筆資料使用（跨所有模組） */
export function useTagUsage(): Map<string, number> {
  // COLLECTIONS 在啟動後是固定不變的陣列，因此每次呼叫 hook 的順序與數量都相同
  const lists = COLLECTIONS.map(({ store }) => useStore(store, (s) => s.items));
  return useMemo(() => {
    const usage = new Map<string, number>();
    for (const item of lists.flat()) {
      for (const id of (item as { tagIds?: string[] }).tagIds ?? []) usage.set(id, (usage.get(id) ?? 0) + 1);
    }
    return usage;
    // lists 每次都是新陣列，因此展開比較內容
  }, lists);
}

/**
 * 合併同名標籤，用在兩台裝置各自建立過相同標籤的情況。
 * 固定保留 ID 較小的那個，所以每台裝置各自合併，結果也會相同。
 */
export async function mergeDuplicateTags(): Promise<void> {
  const kept: Tag[] = [];
  const replacement = new Map<string, string>();
  for (const tag of [...useTags.getState().items].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const same = findTagByName(kept, tag.name);
    if (same) replacement.set(tag.id, same.id);
    else kept.push(tag);
  }
  if (replacement.size === 0) return;

  for (const { store } of COLLECTIONS) {
    const { items, updateMany } = store.getState();
    const patches = items.flatMap((item) => {
      const { tagIds } = item as { tagIds?: string[] };
      if (!tagIds?.some((id) => replacement.has(id))) return [];
      return [{ id: item.id, patch: { tagIds: [...new Set(tagIds.map((id) => replacement.get(id) ?? id))] } }];
    });
    if (patches.length > 0) await updateMany(patches);
  }
  for (const id of replacement.keys()) await useTags.getState().remove(id);
}
