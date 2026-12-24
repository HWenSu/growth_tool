import { FocusStats } from './FocusStats';
import { TimerPanel } from './TimerPanel';

export function FocusPage() {
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">專注</h1>
      <TimerPanel />
      <FocusStats />
    </div>
  );
}
