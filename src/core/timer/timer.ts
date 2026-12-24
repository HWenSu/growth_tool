import { create } from 'zustand';
import { useFocusSessions } from '@/core/store';
import { newId } from '@/core/utils/id';
import { ring, unlockSound } from './alarm';
import { showError } from './errors';

/*
 * 蕃茄鐘。
 * 記錄的是「結束的時間點」而不是逐秒倒數，所以換頁、重新整理、手機鎖屏都不影響準確度。
 * 計時狀態只存在這台裝置，不進備份；完成後才寫入正式的專注紀錄。
 */

export interface Target {
  taskId: string | null;
  projectId: string | null;
}

interface Run extends Target {
  runId: string;
  kind: 'focus' | 'break';
  startedAt: string;
  durationMs: number;
}

export type Timer =
  | { phase: 'idle' }
  | (Run & { phase: 'running'; endsAt: number })
  | (Run & { phase: 'paused'; remainingMs: number })
  /** 剛完成一輪，等使用者決定休息或繼續 */
  | (Target & { phase: 'finished'; kind: 'focus' | 'break'; durationMs: number });

const KEY = 'growth-os:timer';
const IDLE: Timer = { phase: 'idle' };
/** 提早結束且不足一分鐘時不留紀錄 */
const MIN_RECORD_MS = 60_000;

function read(): Timer {
  try {
    const timer = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Timer | null;
    return timer && ['running', 'paused', 'finished'].includes(timer.phase) ? timer : IDLE;
  } catch {
    return IDLE;
  }
}

export const useTimer = create<{ timer: Timer; now: number }>(() => ({ timer: read(), now: Date.now() }));

function set(timer: Timer) {
  useTimer.setState({ timer, now: Date.now() });
  try {
    if (timer.phase === 'idle') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(timer));
  } catch {
    // 存不了時，這個分頁仍可繼續計時
  }
}

export const remainingMs = (timer: Timer, now: number): number =>
  timer.phase === 'running' ? Math.max(0, timer.endsAt - now) : timer.phase === 'paused' ? timer.remainingMs : 0;

export const isActive = (timer: Timer) => timer.phase === 'running' || timer.phase === 'paused';

/** 剩餘時間文字，例：24:59。用無條件進位，開始時顯示完整的 25:00 */
export function formatClock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

/** 必須由點擊觸發，瀏覽器才允許之後播放提示音 */
export function startTimer(kind: 'focus' | 'break', minutes: number, target: Target) {
  unlockSound();
  const now = Date.now();
  const durationMs = minutes * 60_000;
  set({
    phase: 'running', kind, ...target, durationMs,
    runId: newId('focus'), startedAt: new Date(now).toISOString(), endsAt: now + durationMs,
  });
}

export function pauseTimer() {
  const { timer } = useTimer.getState();
  if (timer.phase !== 'running') return;
  const { endsAt, ...run } = timer;
  set({ ...run, phase: 'paused', remainingMs: Math.max(0, endsAt - Date.now()) });
}

export function resumeTimer() {
  const { timer } = useTimer.getState();
  if (timer.phase !== 'paused') return;
  unlockSound();
  const { remainingMs, ...run } = timer;
  set({ ...run, phase: 'running', endsAt: Date.now() + remainingMs });
}

export const dismissTimer = () => set(IDLE);

/**
 * 寫入專注紀錄。直接用這一輪的 ID 當紀錄 ID，
 * 所以多個分頁同時結束、或寫到一半重新整理，都只會有一筆。
 */
const record = (run: Run, endedAt: number, focusedMs: number, result: 'completed' | 'interrupted') =>
  useFocusSessions.getState().add(
    {
      taskId: run.taskId, projectId: run.projectId, startedAt: run.startedAt,
      endedAt: new Date(endedAt).toISOString(), focusedSeconds: Math.round(focusedMs / 1000), result,
    },
    run.runId,
  );

/** 提早結束。回傳記錄了幾毫秒與紀錄 ID；沒有留下紀錄時回傳 null */
export async function stopTimer(): Promise<{ id: string; focusedMs: number } | null> {
  const now = Date.now();
  const { timer } = useTimer.getState();
  if (timer.phase !== 'running' && timer.phase !== 'paused') return null;
  const focusedMs = timer.durationMs - remainingMs(timer, now);
  const keep = timer.kind === 'focus' && focusedMs >= MIN_RECORD_MS;
  if (keep) await record(timer, now, focusedMs, 'interrupted');
  set(IDLE);
  return keep ? { id: timer.runId, focusedMs } : null;
}

let completing = false;

/** 檢查時間是否到了。先寫入紀錄再改變狀態，寫入失敗就維持原狀，稍後重試 */
export async function tick() {
  const { timer } = useTimer.getState();
  const now = Date.now();
  useTimer.setState({ now });
  if (timer.phase !== 'running' || now < timer.endsAt || completing) return;

  completing = true;
  try {
    // 紀錄的結束時間是預定時間；手機鎖屏後才打開，也不會多算
    if (timer.kind === 'focus') await record(timer, timer.endsAt, timer.durationMs, 'completed');
    const { kind, taskId, projectId, durationMs } = timer;
    set({ phase: 'finished', kind, taskId, projectId, durationMs });
    showError(null);
    ring(kind === 'focus' ? '專注完成，休息一下吧' : '休息結束，準備好就開始下一輪');
  } catch (error) {
    showError((error as Error).message);
  } finally {
    completing = false;
  }
}

/** 啟動時呼叫一次，回傳停止函式 */
export function startTicking(): () => void {
  // 背景分頁的計時器會被瀏覽器大幅放慢，放在 Worker 裡才能準時提醒
  let stopClock: () => void;
  try {
    const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 500)'], { type: 'text/javascript' }));
    const worker = new Worker(url);
    worker.onmessage = onTick;
    stopClock = () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    };
    worker.onerror = () => {
      stopClock();
      const id = setInterval(onTick, 500);
      stopClock = () => clearInterval(id);
    };
  } catch {
    const id = setInterval(onTick, 500);
    stopClock = () => clearInterval(id);
  }
  function onTick() {
    if (useTimer.getState().timer.phase === 'running') void tick();
  }

  // 其他分頁暫停或結束時，這裡跟著更新
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) useTimer.setState({ timer: read(), now: Date.now() });
  };
  document.addEventListener('visibilitychange', onTick);
  window.addEventListener('storage', onStorage);
  onTick();
  return () => {
    stopClock();
    document.removeEventListener('visibilitychange', onTick);
    window.removeEventListener('storage', onStorage);
  };
}
