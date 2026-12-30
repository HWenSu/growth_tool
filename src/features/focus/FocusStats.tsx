import { format } from 'date-fns';
import { X } from 'lucide-react';
import { byProject, formatDuration, sessionsIn, sessionsOn, totalSeconds, weekByDay } from '@/core/services/focus';
import { useFocusSessions, useProjects, useTasks } from '@/core/store';
import { weekOf } from '@/core/utils/date';
import { showToast } from '@/ui/toast';
import { useToday } from '@/ui/useToday';
import { WeekChart } from './WeekChart';

export function FocusStats() {
  const sessions = useFocusSessions((s) => s.items);
  const projects = useProjects((s) => s.items);
  const tasks = useTasks((s) => s.items);
  const { remove, restore } = useFocusSessions.getState();
  const today = useToday();

  if (sessions.length === 0) {
    return <p className="mt-8 text-muted">完成第一輪專注後，這裡會開始累計時數。</p>;
  }

  const days = weekByDay(sessions, weekOf(today));
  const weekSessions = sessionsIn(sessions, days.map((d) => d.date));
  const todaySessions = sessionsOn(sessions, today).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const projectTotals = byProject(weekSessions);
  const projectName = (id: string | null) => projects.find((p) => p.id === id)?.title;

  const removeSession = (id: string) =>
    remove(id).then(
      () => showToast('已刪除專注紀錄', { label: '復原', run: () => restore(id) }),
      (e: Error) => showToast(e.message),
    );

  return (
    <>
      <section className="mt-10">
        <h2 className="text-lg font-semibold">今天</h2>
        {todaySessions.length === 0 ? (
          <p className="mt-2 text-muted">今天還沒有專注紀錄。</p>
        ) : (
          <>
            <p className="mt-1 text-muted">
              {formatDuration(totalSeconds(todaySessions))}，完成 {todaySessions.filter((s) => s.result === 'completed' && !s.manual).length} 輪
            </p>
            <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
              {todaySessions.map((s) => {
                const time = format(new Date(s.startedAt), 'HH:mm');
                return (
                  <li key={s.id} className="flex min-h-12 items-center gap-3 pl-4">
                    <span className="shrink-0 text-sm text-muted tabular-nums">{time}</span>
                    <span className="min-w-0 flex-1 py-2 break-words">
                      {tasks.find((t) => t.id === s.taskId)?.title ?? projectName(s.projectId) ?? '未指定'}
                    </span>
                    <span className="shrink-0 text-sm text-muted">
                      {formatDuration(s.focusedSeconds)}
                      {s.manual && '，補記'}
                      {s.result === 'interrupted' && '，提早結束'}
                    </span>
                    <button
                      type="button"
                      aria-label={`刪除 ${time} 的專注紀錄`}
                      onClick={() => removeSession(s.id)}
                      className="flex size-11 shrink-0 items-center justify-center text-muted hover:text-text"
                    >
                      <X size={16} aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">本週</h2>
        <p className="mt-1 text-muted">共 {formatDuration(totalSeconds(weekSessions))}</p>
        <WeekChart days={days} today={today} />
        {projectTotals.some((p) => projectName(p.projectId)) && (
          <>
            <h3 className="mt-6 text-sm">各專案時數</h3>
            <ul className="mt-2 divide-y divide-line">
              {projectTotals.map((p) => (
                <li key={p.projectId ?? 'none'} className="flex justify-between gap-3 py-2">
                  <span className="min-w-0 break-words">{projectName(p.projectId) ?? '沒有專案'}</span>
                  <span className="shrink-0 text-muted tabular-nums">{formatDuration(p.seconds)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
