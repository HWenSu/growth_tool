import { useState } from 'react';
import { formatDuration } from '@/core/services/focus';
import { setTaskDone } from '@/core/services/tasks';
import { useFocusSessions, useProjects, useTasks } from '@/core/store';
import { useTimerError } from '@/core/timer/errors';
import { useTimerSettings } from '@/core/timer/settings';
import {
  dismissTimer, formatClock, pauseTimer, remainingMs, resumeTimer, startTimer, stopTimer, tick, useTimer,
  type Target, type Timer,
} from '@/core/timer/timer';
import { Button, inputClass } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { showToast } from '@/ui/toast';
import { TargetSelect } from './TargetSelect';

const PRESETS = [15, 25, 50];

export function TimerPanel() {
  const { timer, now } = useTimer();
  return (
    <section aria-label="計時器" className="mt-6 rounded-xl border border-line bg-surface p-4 md:p-6">
      {timer.phase === 'idle' && <Setup />}
      {(timer.phase === 'running' || timer.phase === 'paused') && <Running timer={timer} now={now} />}
      {timer.phase === 'finished' && <Finished timer={timer} />}
    </section>
  );
}

function Setup() {
  const [target, setTarget] = useState<Target>({ taskId: null, projectId: null });
  const { focusMinutes, sound } = useTimerSettings();
  const [custom, setCustom] = useState(!PRESETS.includes(focusMinutes));
  const [text, setText] = useState(String(focusMinutes));
  const minutes = Number(text);
  const valid = Number.isInteger(minutes) && minutes >= 1 && minutes <= 180;

  const choose = (value: string) => {
    setCustom(value === 'custom');
    if (value === 'custom') return;
    setText(value);
    useTimerSettings.setState({ focusMinutes: Number(value) });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) startTimer('focus', minutes, target);
      }}
    >
      <TargetSelect value={target} onChange={setTarget} />
      <p className="mt-4 text-sm">時間</p>
      <div className="mt-1">
        <Segmented
          label="專注時間"
          options={[...PRESETS.map((m) => ({ value: String(m), label: `${m} 分鐘` })), { value: 'custom', label: '自訂' }]}
          value={custom ? 'custom' : text}
          onChange={choose}
        />
      </div>
      {custom && (
        <label className="mt-2 block text-sm">
          自訂分鐘數
          <input
            inputMode="numeric"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              const next = Number(e.target.value);
              if (Number.isInteger(next) && next >= 1 && next <= 180) useTimerSettings.setState({ focusMinutes: next });
            }}
            className={`mt-2 ${inputClass}`}
          />
          {!valid && <span className="mt-2 block text-danger">請輸入 1 到 180 的整數。</span>}
        </label>
      )}
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button type="submit" variant="primary" disabled={!valid} className="px-8">
          開始專注
        </Button>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={sound}
            onChange={(e) => useTimerSettings.setState({ sound: e.target.checked })}
            className="size-5 accent-accent"
          />
          結束時播放提示音
        </label>
        <NotificationButton />
      </div>
    </form>
  );
}

/** 只有還沒決定是否允許通知時才顯示 */
function NotificationButton() {
  const [permission, setPermission] = useState(() => ('Notification' in window ? Notification.permission : 'denied'));
  if (permission !== 'default') return null;
  return (
    <button
      type="button"
      onClick={() => void Notification.requestPermission().then(setPermission, () => setPermission('denied'))}
      className="min-h-11 text-sm text-accent"
    >
      允許桌面通知
    </button>
  );
}

/** 目前專注的對象；已刪除時不顯示 */
function TargetName({ target }: { target: Target }) {
  const task = useTasks((s) => s.items.find((t) => t.id === target.taskId));
  const project = useProjects((s) => s.items.find((p) => p.id === target.projectId));
  if (!task && !project) return null;
  return (
    <p className="break-words">
      {task?.title ?? project!.title}
      {task && project && <span className="block text-sm text-muted">{project.title}</span>}
    </p>
  );
}

function Running({ timer, now }: { timer: Extract<Timer, { phase: 'running' | 'paused' }>; now: number }) {
  const error = useTimerError((s) => s.message);
  const remaining = remainingMs(timer, now);
  const paused = timer.phase === 'paused';
  const { remove } = useFocusSessions.getState();

  const stop = async () => {
    try {
      const saved = await stopTimer();
      if (timer.kind === 'break') return;
      if (saved) {
        showToast(`已記錄 ${formatDuration(saved.focusedMs / 1000)}`, { label: '不要記錄', run: () => remove(saved.id) });
      } else {
        showToast('不到一分鐘，沒有留下紀錄');
      }
    } catch (e) {
      showToast((e as Error).message);
    }
  };

  return (
    <div className="text-center">
      <p className="text-sm text-muted">{paused ? '已暫停' : timer.kind === 'focus' ? '專注中' : '休息中'}</p>
      <p role="timer" className={`mt-2 text-7xl font-semibold tabular-nums ${paused ? 'text-muted' : ''}`}>
        {formatClock(remaining)}
      </p>
      <div aria-hidden className="mx-auto mt-4 h-1.5 max-w-xs overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-accent" style={{ width: `${100 - (remaining / timer.durationMs) * 100}%` }} />
      </div>
      <div className="mt-4">
        <TargetName target={timer} />
      </div>
      {error && (
        <div role="alert" className="mt-4 text-sm text-danger">
          <p>時間到了，但紀錄沒有存成功：{error}</p>
          <Button className="mt-2" onClick={() => void tick()}>再試一次</Button>
        </div>
      )}
      <div className="mt-6 flex justify-center gap-3">
        <Button variant="primary" className="min-w-28" onClick={paused ? resumeTimer : pauseTimer}>
          {paused ? '繼續' : '暫停'}
        </Button>
        <Button onClick={stop}>{timer.kind === 'focus' ? '提早結束' : '略過休息'}</Button>
      </div>
    </div>
  );
}

function Finished({ timer }: { timer: Extract<Timer, { phase: 'finished' }> }) {
  const task = useTasks((s) => s.items.find((t) => t.id === timer.taskId));
  const { focusMinutes, breakMinutes } = useTimerSettings();
  const target = { taskId: timer.taskId, projectId: timer.projectId };
  const isFocus = timer.kind === 'focus';
  return (
    <div className="text-center" role="status">
      <h2 className="text-xl font-semibold">
        {isFocus ? `完成 ${formatDuration(timer.durationMs / 1000)}專注` : '休息結束'}
      </h2>
      <div className="mt-2">
        <TargetName target={target} />
      </div>
      {task && (
        <label className="mx-auto mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={task.status === 'done'}
            onChange={(e) => setTaskDone(task.id, e.target.checked).catch((err: Error) => showToast(err.message))}
            className="size-5 accent-accent"
          />
          這件待辦做完了
        </label>
      )}
      <div className="mt-4 flex flex-wrap justify-center gap-3">
        {isFocus && (
          <Button variant="primary" onClick={() => startTimer('break', breakMinutes, target)}>
            休息 {breakMinutes} 分鐘
          </Button>
        )}
        <Button variant={isFocus ? 'secondary' : 'primary'} onClick={() => startTimer('focus', focusMinutes, target)}>
          再專注 {focusMinutes} 分鐘
        </Button>
        <Button onClick={dismissTimer}>結束</Button>
      </div>
    </div>
  );
}
