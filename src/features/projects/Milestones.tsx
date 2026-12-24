import { useState } from 'react';
import { X } from 'lucide-react';
import { sortMilestones, type Milestone } from '@/core/services/milestones';
import { describeDue, toDateKey } from '@/core/utils/date';
import { newId } from '@/core/utils/id';
import { inputClass } from '@/ui/Button';
import { DueLabel } from '@/ui/DueLabel';
import { InlineUndo } from '@/ui/InlineUndo';
import { QuickAddForm } from '@/ui/QuickAddForm';

/** 里程碑：專案的重要節點。先打名稱就能新增，日期之後再補 */
export function Milestones({ items, onSave }: { items: Milestone[]; onSave: (items: Milestone[]) => Promise<void> }) {
  const [error, setError] = useState('');
  const [removed, setRemoved] = useState<Milestone | null>(null);
  const save = (next: Milestone[]) => onSave(next).then(() => setError(''), (e: Error) => setError(e.message));
  const change = (id: string, patch: Partial<Milestone>) =>
    save(items.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  return (
    <section>
      <h3 className="text-sm">
        里程碑
        {items.length > 0 && (
          <span className="ml-2 text-muted tabular-nums">{items.filter((m) => m.done).length}/{items.length}</span>
        )}
      </h3>
      {items.length === 0 && <p className="mt-1 text-sm text-muted">標出重要的節點，例如「完成初稿」「正式上線」</p>}
      {items.length > 0 && (
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
          {sortMilestones(items).map((m) => (
            <MilestoneRow
              key={m.id}
              milestone={m}
              onChange={(patch) => change(m.id, patch)}
              onRemove={() => {
                setRemoved(m);
                void save(items.filter((x) => x.id !== m.id));
              }}
            />
          ))}
        </ul>
      )}
      {removed && (
        <InlineUndo
          text={`已移除 ${removed.title}`}
          onUndo={() => {
            void save([...items, removed]);
            setRemoved(null);
          }}
        />
      )}
      <div className="mt-2">
        <QuickAddForm
          label="新里程碑"
          variant="secondary"
          onAdd={(title) => onSave([...items, { id: newId('ms'), title, dueDate: null, done: false, doneOn: null }])}
        />
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </section>
  );
}

interface RowProps {
  milestone: Milestone;
  onChange: (patch: Partial<Milestone>) => void;
  onRemove: () => void;
}

function MilestoneRow({ milestone: m, onChange, onRemove }: RowProps) {
  const [title, setTitle] = useState(m.title);
  return (
    <li className="py-1 pl-2">
      <div className="flex items-center">
        <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            checked={m.done}
            onChange={(e) => onChange({ done: e.target.checked, doneOn: e.target.checked ? toDateKey() : null })}
            aria-label={`達成「${m.title}」`}
            className="size-5 accent-accent"
          />
        </label>
        <input
          value={title}
          aria-label="里程碑名稱"
          onChange={(e) => {
            setTitle(e.target.value);
            if (e.target.value.trim()) onChange({ title: e.target.value.trim() });
          }}
          onBlur={() => setTitle(m.title)} // 清空後離開會回到原本的名稱
          className={`min-h-11 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-base ${m.done ? 'text-muted line-through' : ''}`}
        />
        <button
          type="button"
          aria-label={`移除里程碑 ${m.title}`}
          onClick={onRemove}
          className="flex size-11 shrink-0 items-center justify-center text-muted hover:text-text"
        >
          <X size={16} aria-hidden />
        </button>
      </div>
      <div className="flex items-center gap-3 pb-2 pl-13">
        <input
          type="date"
          aria-label={`${m.title} 的日期`}
          value={m.dueDate ?? ''}
          onChange={(e) => onChange({ dueDate: e.target.value || null })}
          className={`max-w-40 min-w-0 appearance-none ${inputClass}`}
        />
        {/* 還沒到的日期旁邊已經寫了，只提醒今天與逾期 */}
        {m.dueDate && !m.done && describeDue(m.dueDate).state !== 'later' && <DueLabel dueDate={m.dueDate} />}
      </div>
    </li>
  );
}
