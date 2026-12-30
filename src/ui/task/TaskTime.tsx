import { useState } from 'react';
import { compareDone, logTime, spentByTask, suggestActual } from '@/core/services/estimates';
import { formatDuration } from '@/core/services/focus';
import { useFocusSessions, useTasks } from '@/core/store';
import type { FocusSession, Task } from '@/core/types';
import { Button } from '@/ui/Button';
import { DurationSelect } from '@/ui/DurationSelect';
import { InlineUndo } from '@/ui/InlineUndo';
import { TimeBar } from '@/ui/TimeBar';

/** 待辦的預估與實際時間。實際時間來自計時器，忘記計時可以補記 */
export function TaskTime({ task }: { task: Task }) {
  const spent = spentByTask(useFocusSessions((s) => s.items));
  const past = compareDone(useTasks((s) => s.items), spent).filter((c) => c.task.id !== task.id);
  const { update } = useTasks.getState();
  const [logging, setLogging] = useState(false);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [logged, setLogged] = useState<FocusSession | null>(null);
  const [error, setError] = useState('');
  const report = (e: Error) => setError(e.message);

  const seconds = spent.get(task.id) ?? 0;
  const estimate = task.estimateMinutes;
  const hint = estimate && task.status !== 'done' ? suggestActual(estimate, past) : null;

  const log = async () => {
    if (!minutes) return setError('請選擇花了多久。');
    setMinutes(null); // 連按兩次也只記一筆
    setError('');
    try {
      setLogged(await logTime(task, minutes));
      setLogging(false);
    } catch (e) {
      setMinutes(minutes);
      report(e as Error);
    }
  };

  return (
    <section>
      <DurationSelect
        label="預估時間"
        empty="還沒預估"
        value={estimate}
        onChange={(estimateMinutes) => void update(task.id, { estimateMinutes }).then(() => setError(''), report)}
      />
      {estimate ? <TimeBar spent={seconds} estimate={estimate * 60} /> : seconds > 0 && <p className="mt-2 text-sm text-muted">已花 {formatDuration(seconds)}</p>}
      {hint && (
        <p className="mt-2 text-sm text-muted">
          過去 {hint.count} 件的實際時間是預估的 {hint.ratio.toFixed(1)} 倍，這件可能要約 {formatDuration(hint.seconds)}。
        </p>
      )}
      {logging ? (
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <DurationSelect label="今天花了多久" empty="請選擇" value={minutes} onChange={setMinutes} />
          <Button onClick={() => void log()}>記錄</Button>
        </div>
      ) : (
        <button type="button" onClick={() => setLogging(true)} className="min-h-11 text-sm text-accent">補記時間</button>
      )}
      {logged && (
        <InlineUndo
          text={`已補記 ${formatDuration(logged.focusedSeconds)}`}
          onUndo={() => useFocusSessions.getState().remove(logged.id).then(() => setLogged(null), report)}
        />
      )}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </section>
  );
}
