import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { Goal } from '@/core/types';
import { newId } from '@/core/utils/id';
import { Button, inputClass } from '@/ui/Button';
import { InlineUndo } from '@/ui/InlineUndo';

type KeyResult = Goal['keyResults'][number];

/** 接受 0 以上的數字，其他內容回傳 null */
function parseAmount(text: string): number | null {
  const value = Number(text);
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 ? value : null;
}

/** 關鍵成果：用數字衡量目標，例如「讀完 3 章」 */
export function KeyResults({ items, onSave }: { items: KeyResult[]; onSave: (items: KeyResult[]) => Promise<void> }) {
  const [error, setError] = useState('');
  const [removed, setRemoved] = useState<{ item: KeyResult; index: number } | null>(null);
  const save = (next: KeyResult[]) => onSave(next).then(() => setError(''), (e: Error) => setError(e.message));
  const change = (id: string, patch: Partial<KeyResult>) =>
    save(items.map((kr) => (kr.id === id ? { ...kr, ...patch } : kr)));

  return (
    <section>
      <h3 className="text-sm">關鍵成果</h3>
      <p className="mt-1 text-sm text-muted">選填，用數字衡量進度，例如「閱讀 3 章」</p>
      {items.length > 0 && (
        <ul className="mt-2 space-y-2">
          {items.map((kr, index) => (
            <li key={kr.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 break-words">{kr.title}</span>
              <Amount label={`${kr.title} 目前`} value={kr.current} onChange={(current) => change(kr.id, { current })} />
              <span className="shrink-0 text-sm text-muted tabular-nums">
                / {kr.target} {kr.unit}
              </span>
              <button
                type="button"
                aria-label={`移除 ${kr.title}`}
                onClick={() => {
                  setRemoved({ item: kr, index });
                  void save(items.filter((x) => x.id !== kr.id));
                }}
                className="flex h-11 w-8 shrink-0 items-center justify-center text-muted hover:text-text"
              >
                <X size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {removed && (
        <InlineUndo
          text={`已移除 ${removed.item.title}`}
          onUndo={() => {
            void save(items.toSpliced(removed.index, 0, removed.item));
            setRemoved(null);
          }}
        />
      )}
      <AddKeyResult onAdd={(kr) => onSave([...items, kr])} />
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </section>
  );
}

/** 數字輸入框；打到一半的無效內容不會存 */
function Amount({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const [text, setText] = useState(String(value));
  return (
    <input
      inputMode="decimal"
      aria-label={label}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const next = parseAmount(e.target.value);
        if (next !== null) onChange(next);
      }}
      onBlur={() => setText(String(value))}
      className="min-h-11 w-16 shrink-0 rounded-lg border border-line-strong bg-raised px-2 text-right text-base tabular-nums"
    />
  );
}

function AddKeyResult({ onAdd }: { onAdd: (kr: KeyResult) => Promise<void> }) {
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [unit, setUnit] = useState('');
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const amount = parseAmount(target);
    if (!title.trim()) return setError('請輸入成果名稱。');
    if (!amount) return setError('目標數字要大於 0。');
    setTitle('');
    setTarget('');
    setUnit('');
    setError('');
    try {
      await onAdd({ id: newId('kr'), title: title.trim(), current: 0, target: amount, unit: unit.trim() });
    } catch (err) {
      setTitle((now) => now || title);
      setTarget((now) => now || target);
      setUnit((now) => now || unit);
      setError((err as Error).message);
    }
  };

  return (
    <form onSubmit={submit} className="mt-2">
      <div className="grid grid-cols-[minmax(0,1fr)_4rem_4rem_auto] gap-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="成果名稱" placeholder="名稱" autoComplete="off" className={inputClass} />
        <input value={target} onChange={(e) => setTarget(e.target.value)} aria-label="目標數字" placeholder="數字" inputMode="decimal" autoComplete="off" className={inputClass} />
        <input value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="單位" placeholder="單位" autoComplete="off" className={inputClass} />
        <Button type="submit">新增</Button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </form>
  );
}
