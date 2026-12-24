import { useEffect } from 'react';
import { formatClock, isActive, remainingMs, startTicking, useTimer } from '@/core/timer/timer';

/** 計時中的剩餘時間文字；沒有計時時為 null */
export const useClock = () =>
  useTimer(({ timer, now }) => (isActive(timer) ? formatClock(remainingMs(timer, now)) : null));

/** 讓計時在所有頁面持續運作，並把剩餘時間顯示在瀏覽器分頁標題 */
export function TimerStatus({ title }: { title: string }) {
  const clock = useClock();
  const suffix = useTimer(({ timer }) =>
    timer.phase === 'paused' ? '已暫停'
    : timer.phase === 'running' ? (timer.kind === 'focus' ? '專注中' : '休息中')
    : '',
  );
  useEffect(startTicking, []);
  useEffect(() => {
    document.title = clock ? `${clock} ${suffix}` : title;
  }, [clock, suffix, title]);
  return null;
}

/** 導覽列上的「專注」標籤，計時中改為顯示剩餘時間 */
export function FocusLabel({ label }: { label: string }) {
  const clock = useClock();
  return clock ? (
    <span className="text-accent tabular-nums">
      <span className="sr-only">{label} </span>
      {clock}
    </span>
  ) : (
    label
  );
}
