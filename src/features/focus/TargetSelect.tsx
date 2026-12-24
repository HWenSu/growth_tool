import { sortTasks } from '@/core/services/tasks';
import { useProjects, useTasks } from '@/core/store';
import type { Target } from '@/core/timer/timer';
import { toWeekKey } from '@/core/utils/date';
import { inputClass } from '@/ui/Button';

/** 選擇要專注的待辦或專案；本週安排的待辦排在最前面 */
export function TargetSelect({ value, onChange }: { value: Target; onChange: (target: Target) => void }) {
  const tasks = sortTasks(useTasks((s) => s.items).filter((t) => t.status !== 'done'), 'manual');
  const projects = useProjects((s) => s.items).filter((p) => p.status !== 'done');
  const week = toWeekKey();
  const groups = [
    { label: '本週待辦', items: tasks.filter((t) => t.plannedWeek === week) },
    { label: '其他待辦', items: tasks.filter((t) => t.plannedWeek !== week) },
    { label: '專案', items: projects },
  ].filter((g) => g.items.length > 0);

  const choose = (id: string) => {
    const task = tasks.find((t) => t.id === id);
    onChange(task ? { taskId: id, projectId: task.projectId } : { taskId: null, projectId: id || null });
  };

  return (
    <label className="block text-sm">
      要專注在什麼？
      <select value={value.taskId ?? value.projectId ?? ''} onChange={(e) => choose(e.target.value)} className={`mt-2 ${inputClass}`}>
        <option value="">不指定</option>
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.items.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
