import { useState } from 'react';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import {
  addColumn, addOption, changeColumnType, COLUMN_TYPES, editColumn, editColumns, type Column, type ColumnType,
} from '@/core/services/tables';
import { useTables } from '@/core/store';
import type { Table } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button, inputClass } from '@/ui/Button';
import { InlineUndo } from '@/ui/InlineUndo';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { TagField } from '@/ui/TagPicker';

const iconButton = 'flex size-11 shrink-0 items-center justify-center text-muted hover:text-text disabled:opacity-30';

export function TableSettings({ table, onDelete }: { table: Table; onDelete: () => Promise<void> }) {
  const [error, setError] = useState('');
  const [removed, setRemoved] = useState<{ item: Column; index: number } | null>(null);
  const { update } = useTables.getState();
  const run = (action: Promise<unknown>) => void action.then(() => setError(''), (e: Error) => setError(e.message));

  const move = (index: number, step: 1 | -1) =>
    run(editColumns(table.id, (list) => list.toSpliced(index, 1).toSpliced(index + step, 0, list[index]!)));

  return (
    <div className="space-y-6">
      <AutoSaveText label="表格名稱" value={table.title} onSave={(title) => update(table.id, { title })} />
      <section>
        <h3 className="text-sm">欄位</h3>
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
          {table.columns.map((column, index) => (
            <li key={column.id} className="p-3">
              <div className="flex items-center">
                <InlineName label="欄位名稱" value={column.name} onSave={(name) => run(editColumn(table.id, column.id, { name }))} />
                <button type="button" className={iconButton} disabled={index === 0} aria-label={`把 ${column.name} 往前移`} onClick={() => move(index, -1)}>
                  <ArrowUp size={16} aria-hidden />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  disabled={index === table.columns.length - 1}
                  aria-label={`把 ${column.name} 往後移`}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown size={16} aria-hidden />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  disabled={table.columns.length === 1}
                  aria-label={`移除欄位 ${column.name}`}
                  onClick={() => {
                    setRemoved({ item: column, index });
                    run(editColumns(table.id, (list) => list.filter((c) => c.id !== column.id)));
                  }}
                >
                  <X size={16} aria-hidden />
                </button>
              </div>
              <select
                aria-label={`${column.name} 的種類`}
                value={column.type}
                onChange={(e) => run(changeColumnType(table.id, column.id, e.target.value as ColumnType))}
                className={`mt-2 ${inputClass}`}
              >
                {COLUMN_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
              {column.type === 'select' && <Options tableId={table.id} column={column} run={run} />}
            </li>
          ))}
        </ul>
        {removed && (
          <InlineUndo
            text={`已移除 ${removed.item.name}`}
            onUndo={() => {
              run(editColumns(table.id, (list) => list.toSpliced(removed.index, 0, removed.item)));
              setRemoved(null);
            }}
          />
        )}
        <div className="mt-2">
          <QuickAddForm label="新欄位" variant="secondary" onAdd={(name) => addColumn(table.id, name)} />
        </div>
      </section>
      <TagField value={table.tagIds} onChange={(tagIds) => run(update(table.id, { tagIds }))} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button variant="danger" className="-ml-4" onClick={() => run(onDelete())}>刪除整個表格</Button>
    </div>
  );
}

function Options({ tableId, column, run }: { tableId: string; column: Column; run: (action: Promise<unknown>) => void }) {
  const [removed, setRemoved] = useState<{ item: Column['options'][number]; index: number } | null>(null);
  return (
    <div className="mt-3">
      <h4 className="text-sm text-muted">選項</h4>
      <ul>
        {column.options.map((option, index) => (
          <li key={option.id} className="flex items-center">
            <InlineName
              label="選項名稱"
              value={option.label}
              onSave={(label) =>
                run(editColumn(tableId, column.id, { options: column.options.map((o) => (o.id === option.id ? { ...o, label } : o)) }))
              }
            />
            <button
              type="button"
              className={iconButton}
              aria-label={`移除選項 ${option.label}`}
              onClick={() => {
                setRemoved({ item: option, index });
                run(editColumn(tableId, column.id, { options: column.options.filter((o) => o.id !== option.id) }));
              }}
            >
              <X size={16} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {removed && (
        <InlineUndo
          text={`已移除 ${removed.item.label}`}
          onUndo={() => {
            run(editColumn(tableId, column.id, { options: column.options.toSpliced(removed.index, 0, removed.item) }));
            setRemoved(null);
          }}
        />
      )}
      <QuickAddForm label="新選項" variant="secondary" onAdd={(label) => addOption(tableId, column.id, label)} />
    </div>
  );
}

/** 沒有外框的名稱欄位；清空後離開會回到原本的名稱 */
function InlineName({ label, value, onSave }: { label: string; value: string; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      value={draft ?? value}
      aria-label={label}
      autoComplete="off"
      onChange={(e) => {
        setDraft(e.target.value);
        if (e.target.value.trim()) onSave(e.target.value.trim());
      }}
      onBlur={() => setDraft(null)}
      className="min-h-11 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-base"
    />
  );
}
