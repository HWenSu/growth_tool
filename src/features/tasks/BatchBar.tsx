import { useState } from 'react';
import { changeTasks, removeTasks, setTasksDone, type BatchPatch } from '@/core/services/taskBatch';
import { DURATIONS } from '@/core/services/estimates';
import { formatDuration } from '@/core/services/focus';
import { PRIORITIES } from '@/core/services/tasks';
import { sortTags } from '@/core/services/tags';
import { useProjects, useTags } from '@/core/store';
import type { Task } from '@/core/types';
import { describeDue, isoWeekday, shiftDay, shiftWeek, weekOf } from '@/core/utils/date';
import { Button, inputClass } from '@/ui/Button';
import { DateField } from '@/ui/DateField';
import { Drawer } from '@/ui/Drawer';
import { TagToggle } from '@/ui/Tag';
import { TagField } from '@/ui/TagPicker';
import { showToast } from '@/ui/toast';

interface Props {
  /** 已選取的待辦 */
  tasks: Task[];
  today: string;
  onDone: () => void;
}

/** 選取待辦後，固定在畫面下方的動作列 */
export function BatchBar({ tasks, today, onDone }: Props) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const count = tasks.length;
  const allDone = count > 0 && tasks.every((t) => t.status === 'done');

  const run = async (message: string, action: () => Promise<() => Promise<void>>) => {
    setBusy(true);
    try {
      const undo = await action();
      showToast(message, { label: '復原', run: undo });
      onDone();
    } catch (e) {
      showToast((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <>
      <div
        role="group"
        aria-label="批次操作"
        className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-line-strong bg-raised p-2 shadow-lg md:bottom-6"
      >
        <span role="status" className="min-w-0 flex-1 px-2 text-sm whitespace-nowrap">{count === 0 ? '點選要處理的待辦' : `已選 ${count} 件`}</span>
        {count > 0 && (
          <div className="flex gap-2">
            <Button disabled={busy} className="max-[22rem]:px-3" onClick={() => setEditing(true)}>更改</Button>
            <Button
              disabled={busy}
              className="max-[22rem]:px-3"
              onClick={() => run(allDone ? `已把 ${count} 件改回未完成` : `已完成 ${count} 件`, () => setTasksDone(tasks, !allDone))}
            >
              {allDone ? '改回未完成' : '完成'}
            </Button>
            <Button disabled={busy} variant="danger" className="max-[22rem]:px-3" onClick={() => run(`已刪除 ${count} 件`, () => removeTasks(tasks))}>刪除</Button>
          </div>
        )}
      </div>
      {editing && (
        <Drawer title={`更改 ${count} 件待辦`} onClose={() => setEditing(false)}>
          <BatchForm tasks={tasks} today={today} busy={busy} onApply={(patch) => run(`已更改 ${count} 件`, () => changeTasks(tasks, patch))} />
        </Drawer>
      )}
    </>
  );
}

const KEEP = 'keep';

function BatchForm({ tasks, today, busy, onApply }: { tasks: Task[]; today: string; busy: boolean; onApply: (patch: BatchPatch) => void }) {
  const projects = useProjects((s) => s.items).filter((p) => p.status !== 'done');
  const allTags = useTags((s) => s.items);
  const [due, setDue] = useState(KEEP);
  const [date, setDate] = useState<string | null>(today);
  const [week, setWeek] = useState(KEEP);
  const [project, setProject] = useState(KEEP);
  const [priority, setPriority] = useState(KEEP);
  const [estimate, setEstimate] = useState(KEEP);
  const [addTags, setAddTags] = useState<string[]>([]);
  const [removeTags, setRemoveTags] = useState<string[]>([]);

  const thisWeek = weekOf(today);
  const nextMonday = shiftDay(today, 8 - isoWeekday(today));
  const used = sortTags(allTags.filter((tag) => tasks.some((t) => t.tagIds.includes(tag.id))));
  const patch: BatchPatch = {
    ...(due !== KEEP && { dueDate: due === 'pick' ? date : due || null }),
    ...(week !== KEEP && { plannedWeek: week || null }),
    ...(project !== KEEP && { projectId: project || null }),
    ...(priority !== KEEP && { priority: priority as Task['priority'] }),
    ...(estimate !== KEEP && { estimateMinutes: Number(estimate) || null }),
    ...(addTags.length > 0 && { addTags }),
    ...(removeTags.length > 0 && { removeTags }),
  };
  const ready = Object.keys(patch).length > 0 && !(due === 'pick' && !date);
  const losesRepeat = due === '' && tasks.some((t) => t.repeat);

  const field = (label: string, value: string, onChange: (value: string) => void, options: { value: string; label: string }[]) => (
    <label className="block min-w-0 text-sm">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`mt-2 ${inputClass}`}>
        <option value={KEEP}>不變</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">只會更改有選擇的項目，套用後可以復原。</p>
      <div className="grid grid-cols-2 gap-4">
        {field('截止日', due, setDue, [
          { value: today, label: '今天' },
          { value: shiftDay(today, 1), label: '明天' },
          // 週日時明天就是下週一，不重複列出
          ...(isoWeekday(today) === 7 ? [] : [{ value: nextMonday, label: `下週一（${describeDue(nextMonday).label}）` }]),
          { value: 'pick', label: '指定日期' },
          { value: '', label: '清除' },
        ])}
        {due === 'pick' ? <DateField label="日期" value={date} onChange={setDate} /> : <span />}
        {field('安排在', week, setWeek, [
          { value: thisWeek, label: '本週' }, { value: shiftWeek(thisWeek, 1), label: '下週' }, { value: '', label: '取消安排' },
        ])}
        {field('優先級', priority, setPriority, PRIORITIES)}
        {field('預估時間', estimate, setEstimate, [
          ...DURATIONS.map((m) => ({ value: String(m), label: formatDuration(m * 60) })), { value: '', label: '清除' },
        ])}
      </div>
      {losesRepeat && <p className="text-sm text-warning">清除截止日後，選取的重複待辦會停止重複。</p>}
      {field('專案', project, setProject, [{ value: '', label: '無' }, ...projects.map((p) => ({ value: p.id, label: p.title }))])}
      <TagField label="加上標籤" value={addTags} onChange={setAddTags} />
      {used.length > 0 && (
        <div role="group" aria-label="移除標籤">
          <p className="text-sm">移除標籤</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {used.map((tag) => {
              const pressed = removeTags.includes(tag.id);
              return (
                <TagToggle
                  key={tag.id}
                  tag={tag}
                  pressed={pressed}
                  onClick={() => setRemoveTags(pressed ? removeTags.filter((id) => id !== tag.id) : [...removeTags, tag.id])}
                />
              );
            })}
          </div>
        </div>
      )}
      <Button variant="primary" disabled={!ready || busy} onClick={() => onApply(patch)}>套用到 {tasks.length} 件</Button>
    </div>
  );
}
