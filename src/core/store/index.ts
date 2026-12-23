import type { z } from 'zod';
import { useStore, type StoreApi } from 'zustand';
import { LocalRepository } from '@/core/repository/local';
import * as t from '@/core/types';
import { createCollection } from './createCollection';

/** 更換後端時只改這裡：把 LocalRepository 換成其他 Repository 實作 */
function collection<T extends t.BaseEntity, Input>(
  name: string,
  idPrefix: string,
  schema: z.ZodType<T, Input>,
) {
  return createCollection(idPrefix, schema, new LocalRepository(name, schema));
}

export const useTags = collection('tags', 'tag', t.tagSchema);
export const useLinks = collection('links', 'link', t.linkSchema);
export const useAttachments = collection('attachments', 'att', t.attachmentSchema);
export const useGoals = collection('goals', 'goal', t.goalSchema);
export const useProjects = collection('projects', 'proj', t.projectSchema);
export const useTasks = collection('tasks', 'task', t.taskSchema);
export const useFocusSessions = collection('focusSessions', 'focus', t.focusSessionSchema);
export const useHabits = collection('habits', 'habit', t.habitSchema);
export const useHabitLogs = collection('habitLogs', 'hlog', t.habitLogSchema);
export const useIdeas = collection('ideas', 'idea', t.ideaSchema);

type LoadState = { load: () => Promise<void>; error: Error | null };
const ALL: Pick<StoreApi<LoadState>, 'getState' | 'getInitialState' | 'subscribe'>[] = [
  useTags, useLinks, useAttachments, useGoals, useProjects,
  useTasks, useFocusSessions, useHabits, useHabitLogs, useIdeas,
];

/** 啟動時載入全部資料。讀取失敗不會丟出錯誤，請用 useLoadErrors 取得 */
export async function loadAll(): Promise<void> {
  await Promise.all(ALL.map((store) => store.getState().load()));
}

/** 目前讀取失敗的資料 */
export function useLoadErrors(): Error[] {
  // ALL 是固定不變的陣列，因此每次呼叫 hook 的順序與數量都相同
  return ALL.map((store) => useStore(store, (s) => s.error)).filter((e) => e !== null);
}
