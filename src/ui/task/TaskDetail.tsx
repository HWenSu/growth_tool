import { lazy, Suspense, useState, type ClipboardEvent } from 'react';
import { attachImage } from '@/core/images';
import { useConvertedFrom } from '@/core/services/links';
import { PRIORITIES, setDueDate, setRepeat, setTaskStatus, TASK_STATUSES } from '@/core/services/tasks';
import { findRepeat, nextDue, REPEATS } from '@/core/services/repeat';
import { useGoals, useProjects, useTasks } from '@/core/store';
import type { Task } from '@/core/types';
import { describeDue, describeWeek, shiftWeek, toDateKey, toWeekKey } from '@/core/utils/date';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button, inputClass } from '@/ui/Button';
import { LinkList } from '@/ui/LinkList';
import { ImageAttachments } from '@/ui/ImageAttachments';
import { imageFilesOf } from '@/ui/imageFiles';
import { LinkedItems } from '@/ui/LinkedItems';
import { StartFocusButton } from '@/ui/StartFocusButton';
import { TagField } from '@/ui/TagPicker';
import { showToast } from '@/ui/toast';
import { TaskTime } from './TaskTime';

// 編輯器檔案較大，打開待辦時才載入
const RichText = lazy(() => import('@/ui/RichText').then((m) => ({ default: m.RichText })));

export function TaskDetail({ task, onDone }: { task: Task; onDone: () => void }) {
  const [error, setError] = useState('');
  const source = useConvertedFrom('task', task.id);
  // 已完成的專案不列出，除非這個待辦本來就屬於它
  const projects = useProjects((s) => s.items).filter((p) => p.status !== 'done' || p.id === task.projectId);
  const thisWeek = toWeekKey();
  const weeks = [...new Set([thisWeek, shiftWeek(thisWeek, 1), ...(task.plannedWeek ? [task.plannedWeek] : [])])].sort();
  // 只列出所在那一週（未安排時是本週）仍在進行的目標，加上目前已選的
  const goals = useGoals((s) => s.items).filter(
    (g) => g.id === task.goalId || (g.status === 'active' && g.periodKey === (task.plannedWeek ?? thisWeek)),
  );
  const { update, remove, restore } = useTasks.getState();
  const save = async (patch: Parameters<typeof update>[1]) => {
    try {
      await update(task.id, patch);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const report = (action: Promise<unknown>) => void action.then(() => setError(''), (e: Error) => setError(e.message));

  /** 在抽屜任何地方貼上截圖，都會加到圖片附件 */
  const onPaste = async (e: ClipboardEvent) => {
    const images = imageFilesOf(e.clipboardData);
    if (images.length === 0) return;
    e.preventDefault();
    try {
      for (const image of images) await attachImage('task', task.id, image);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const removeTask = async () => {
    try {
      await remove(task.id);
      onDone();
      showToast(`已刪除「${task.title}」`, { label: '復原', run: () => restore(task.id) });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="space-y-6" onPaste={onPaste}>
      <AutoSaveText label="標題" value={task.title} onSave={(title) => update(task.id, { title })} />

      {task.status !== 'done' && <StartFocusButton target={{ taskId: task.id, projectId: task.projectId }} />}

      <div className="grid grid-cols-2 gap-4">
        <label className="block min-w-0 text-sm">
          狀態
          <select
            value={task.status}
            onChange={(e) =>
              setTaskStatus(task.id, e.target.value as Task['status']).catch((err: Error) => setError(err.message))
            }
            className={`mt-2 ${inputClass}`}
          >
            {TASK_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <label className="block min-w-0 text-sm">
          優先級
          <select
            value={task.priority}
            onChange={(e) => save({ priority: e.target.value as Task['priority'] })}
            className={`mt-2 ${inputClass}`}
          >
            {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
        <div className="min-w-0">
          <label className="block text-sm">
            截止日
            <input
              type="date"
              value={task.dueDate ?? ''}
              onChange={(e) => report(setDueDate(task, e.target.value || null))}
              className={`mt-2 min-w-0 appearance-none ${inputClass}`}
            />
          </label>
          {task.dueDate && (
            <button type="button" onClick={() => report(setDueDate(task, null))} className="min-h-9 text-sm text-accent">
              清除截止日
            </button>
          )}
        </div>
        <div className="min-w-0 text-sm">
          <label className="block">
            重複
            <select
              value={task.repeat ? (findRepeat(task.repeat)?.value ?? '') : ''}
              onChange={(e) => report(setRepeat(task, REPEATS.find((r) => r.value === e.target.value)?.repeat ?? null))}
              className={`mt-2 ${inputClass}`}
            >
              <option value="">不重複</option>
              {REPEATS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          {task.repeat && task.dueDate && task.status !== 'done' && (
            <span className="mt-2 block text-muted">完成後會建立下一次：{describeDue(nextDue(task.repeat, task.dueDate, toDateKey())).label}</span>
          )}
        </div>
        <label className="block min-w-0 text-sm">
          專案
          <select
            value={projects.some((p) => p.id === task.projectId) ? task.projectId! : ''}
            onChange={(e) => save({ projectId: e.target.value || null })}
            className={`mt-2 ${inputClass}`}
          >
            <option value="">無</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </label>
        <label className="block min-w-0 text-sm">
          安排在
          <select
            value={task.plannedWeek ?? ''}
            onChange={(e) => save({ plannedWeek: e.target.value || null })}
            className={`mt-2 ${inputClass}`}
          >
            <option value="">尚未安排</option>
            {weeks.map((w) => <option key={w} value={w}>{describeWeek(w)}</option>)}
          </select>
        </label>
        <label className="block min-w-0 text-sm">
          週目標
          <select
            value={goals.some((g) => g.id === task.goalId) ? task.goalId! : ''}
            onChange={(e) => save({ goalId: e.target.value || null })}
            className={`mt-2 ${inputClass}`}
          >
            <option value="">無</option>
            {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        </label>
      </div>

      <TaskTime task={task} />
      <Suspense fallback={<div className="h-48 text-sm text-muted">備註載入中…</div>}>
        <RichText label="備註" value={task.noteHtml} onSave={(noteHtml) => update(task.id, { noteHtml })} />
      </Suspense>
      <LinkList title="參考連結" links={task.links} onSave={(links) => update(task.id, { links })} read={() => useTasks.getState().items.find((x) => x.id === task.id)?.links} />
      <ImageAttachments ownerId={task.id} onAttach={(file) => attachImage('task', task.id, file)} />
      <TagField value={task.tagIds} onChange={(tagIds) => save({ tagIds })} />
      <LinkedItems title="來自" items={source} />

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button variant="danger" className="-ml-4" onClick={removeTask}>
        刪除待辦
      </Button>
    </div>
  );
}
