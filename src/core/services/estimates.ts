import { useFocusSessions } from '@/core/store';
import type { FocusSession, Task } from '@/core/types';

/** 預估時間的選項（分鐘） */
export const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480, 720, 960, 1440, 2400];

/** 每件待辦實際花的秒數，由專注紀錄加總 */
export function spentByTask(sessions: FocusSession[]): Map<string, number> {
  const spent = new Map<string, number>();
  for (const { taskId, focusedSeconds } of sessions) {
    if (taskId) spent.set(taskId, (spent.get(taskId) ?? 0) + focusedSeconds);
  }
  return spent;
}

export interface Compared {
  task: Task;
  /** 秒 */
  estimate: number;
  spent: number;
}

/** 已完成，而且預估與實際都有紀錄的待辦，才能拿來比較 */
export const compareDone = (tasks: Task[], spent: Map<string, number>): Compared[] =>
  tasks.flatMap((task) => {
    const actual = spent.get(task.id) ?? 0;
    return task.status === 'done' && task.estimateMinutes && actual > 0
      ? [{ task, estimate: task.estimateMinutes * 60, spent: actual }]
      : [];
  });

export function summarize(list: Compared[]) {
  const estimate = list.reduce((sum, c) => sum + c.estimate, 0);
  const spent = list.reduce((sum, c) => sum + c.spent, 0);
  return { count: list.length, estimate, spent, ratio: estimate > 0 ? spent / estimate : 1 };
}

/** 例：1.4 倍。接近一倍時說「差不多」 */
export const describeRatio = (ratio: number) => (Math.abs(ratio - 1) < 0.1 ? '和預估差不多' : `是預估的 ${ratio.toFixed(1)} 倍`);

const MIN_SAMPLES = 3;
const QUARTER = 15 * 60;

/** 依過去的經驗，這個預估實際上可能要多久。紀錄太少或本來就估得準時不提示 */
export function suggestActual(estimateMinutes: number, past: Compared[]): { seconds: number; count: number; ratio: number } | null {
  const { count, ratio } = summarize(past);
  if (count < MIN_SAMPLES || Math.abs(ratio - 1) < 0.15) return null;
  const seconds = Math.max(QUARTER, Math.round((estimateMinutes * 60 * ratio) / QUARTER) * QUARTER);
  return seconds === estimateMinutes * 60 ? null : { seconds, count, ratio };
}

/** 未完成待辦還需要的秒數，以及還沒有預估的件數。已經超過預估的以 0 計算 */
export function remainingTime(tasks: Task[], spent: Map<string, number>) {
  const open = tasks.filter((t) => t.status !== 'done');
  return {
    seconds: open.reduce((sum, t) => sum + Math.max(0, (t.estimateMinutes ?? 0) * 60 - (spent.get(t.id) ?? 0)), 0),
    missing: open.filter((t) => !t.estimateMinutes).length,
    estimated: open.filter((t) => t.estimateMinutes).length,
  };
}

/** 沒有開計時器時，事後補記花了多久 */
export function logTime(task: Pick<Task, 'id' | 'projectId'>, minutes: number): Promise<FocusSession> {
  const now = new Date().toISOString();
  return useFocusSessions.getState().add({
    taskId: task.id, projectId: task.projectId, startedAt: now, endedAt: now,
    focusedSeconds: minutes * 60, result: 'completed', manual: true,
  });
}
