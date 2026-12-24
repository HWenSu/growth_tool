import { useState } from 'react';
import { Link } from 'react-router';
import { childGoals, describeGoalPeriod, GOAL_STATUSES, goalPath, moveGoalToNextWeek, parentOptions } from '@/core/services/plan';
import { addTask } from '@/core/services/tasks';
import { useGoals, useTasks } from '@/core/store';
import type { Goal } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button, inputClass } from '@/ui/Button';
import { TagField } from '@/ui/TagPicker';
import { SubTasks } from '@/ui/task/SubTasks';
import { showToast } from '@/ui/toast';
import { KeyResults } from './KeyResults';

export function GoalDetail({ goal, onDone }: { goal: Goal; onDone: () => void }) {
  const [error, setError] = useState('');
  const tasks = useTasks((s) => s.items).filter((t) => t.goalId === goal.id);
  const goals = useGoals((s) => s.items);
  const parents = parentOptions(goal, goals);
  const children = childGoals(goals, goal.id);
  const { update, remove, restore } = useGoals.getState();
  const report = (e: Error) => setError(e.message);

  const act = async (message: string, action: () => Promise<() => Promise<void>>) => {
    try {
      const undo = await action();
      onDone();
      showToast(message, { label: '復原', run: undo });
    } catch (e) {
      report(e as Error);
    }
  };

  return (
    <div className="space-y-6">
      <AutoSaveText label="目標" value={goal.title} onSave={(title) => update(goal.id, { title })} />
      <label className="block text-sm">
        狀態
        <select
          value={goal.status}
          onChange={(e) => update(goal.id, { status: e.target.value as Goal['status'] }).catch(report)}
          className={`mt-2 ${inputClass}`}
        >
          {GOAL_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </label>
      {goal.period !== 'year' && (parents.length > 0 || goal.parentId) && (
        <label className="block text-sm">
          屬於哪個{goal.period === 'week' ? '月' : '年'}目標
          <select
            value={parents.some((g) => g.id === goal.parentId) ? goal.parentId! : ''}
            onChange={(e) => update(goal.id, { parentId: e.target.value || null }).catch(report)}
            className={`mt-2 ${inputClass}`}
          >
            <option value="">不指定</option>
            {parents.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        </label>
      )}
      <KeyResults items={goal.keyResults} onSave={(keyResults) => update(goal.id, { keyResults })} />
      {children.length > 0 && (
        <section>
          <h3 className="text-sm">底下的{goal.period === 'year' ? '月' : '週'}目標</h3>
          <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
            {children.map((g) => (
              <li key={g.id}>
                <Link to={goalPath(g)} state={{ canGoBack: true }} className="flex min-h-11 items-center gap-3 px-3 py-2">
                  <span className={`min-w-0 flex-1 break-words ${g.status === 'active' ? 'text-accent' : 'text-muted line-through'}`}>{g.title}</span>
                  <span className="shrink-0 text-sm text-muted">{describeGoalPeriod(g)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <SubTasks
        tasks={tasks}
        onAdd={(title) => addTask({ title, goalId: goal.id, plannedWeek: goal.period === 'week' ? goal.periodKey : null })}
      />
      <TagField value={goal.tagIds} onChange={(tagIds) => update(goal.id, { tagIds }).catch(report)} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div>
        {goal.status === 'active' && goal.period === 'week' && (
          <>
            <Button onClick={() => act('已移到下一週', () => moveGoalToNextWeek(goal))}>延到下一週</Button>
            <p className="mt-2 text-sm text-muted">底下未完成的待辦會一起移動。</p>
          </>
        )}
        <Button
          variant="danger"
          className="mt-4 -ml-4 block"
          onClick={() =>
            act(`已刪除「${goal.title}」`, async () => {
              await remove(goal.id);
              return () => restore(goal.id);
            })
          }
        >
          刪除目標
        </Button>
        <p className="text-sm text-muted">刪除目標不會刪除底下的待辦或目標。</p>
      </div>
    </div>
  );
}
