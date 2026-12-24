import { useMemo, useState } from 'react';
import {
  countUnreadable, guessHeader, guessTargets, importRows, parseSheet, toSources, type Target,
} from '@/core/services/tablePaste';
import { COLUMN_TYPES, type ColumnType } from '@/core/services/tables';
import type { Table } from '@/core/types';
import { Button, inputClass } from '@/ui/Button';
import { showToast } from '@/ui/toast';

interface Props {
  table: Table;
  isEmpty: boolean;
  initialText: string;
  onDone: () => void;
}

/** 從試算表整批貼上：先看每一欄會放到哪裡，確認後才加入 */
export function PasteImport({ table, isEmpty, initialText, onDone }: Props) {
  const [text, setText] = useState(initialText);
  const [headerChoice, setHeaderChoice] = useState<boolean | null>(null);
  const [choices, setChoices] = useState<Record<number, Target>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => parseSheet(text), [text]);
  const header = headerChoice ?? guessHeader(rows, table, isEmpty);
  const sources = useMemo(() => toSources(rows, header), [rows, header]);
  const targets = guessTargets(sources, table, header).map((guess, i) => choices[i] ?? guess);
  const count = sources[0]?.values.length ?? 0;

  const changeText = (next: string) => {
    // 內容不同，之前的選擇就不適用了
    setText(next);
    setHeaderChoice(null);
    setChoices({});
    setError('');
  };

  const submit = async () => {
    setBusy(true);
    try {
      const undo = await importRows(table.id, sources, targets);
      onDone();
      showToast(`已加入 ${count} 列`, { label: '復原', run: undo });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <label className="block text-sm">
        貼上內容
        <span className="mt-1 block text-muted">在 Google 試算表或 Excel 選取要的範圍並複製，再貼到這裡。</span>
        <textarea
          value={text}
          onChange={(e) => changeText(e.target.value)}
          // 瀏覽器把上千列貼進輸入框會卡住好幾秒，自己寫入就不會
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text/plain');
            if (!pasted) return;
            e.preventDefault();
            const { value, selectionStart, selectionEnd } = e.currentTarget;
            changeText(value.slice(0, selectionStart) + pasted + value.slice(selectionEnd));
          }}
          rows={5}
          wrap="off"
          className={`mt-2 min-h-32 py-2 ${inputClass}`}
        />
      </label>

      {rows.length > 0 && (
        <>
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={header}
              onChange={(e) => {
                setHeaderChoice(e.target.checked);
                setChoices({});
              }}
              className="size-5 accent-accent"
            />
            第一列是欄位名稱
          </label>
          <section>
            <h3 className="text-sm">每一欄要放到哪裡</h3>
            <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
              {sources.map((source, i) => {
                const unreadable = countUnreadable(source, targets[i]!, table);
                const samples = source.values.filter(Boolean).slice(0, 3).join('、');
                return (
                  <li key={i} className="p-3">
                    <p className="break-words">{source.name}</p>
                    <p className="mt-1 truncate text-sm text-muted">{samples || '沒有內容'}</p>
                    <TargetSelect
                      label={`${source.name} 放到哪裡`}
                      table={table}
                      value={targets[i]!}
                      onChange={(target) => setChoices({ ...choices, [i]: target })}
                    />
                    {unreadable > 0 && (
                      <p className="mt-2 text-sm text-warning">有 {unreadable} 格不符合這個種類，會顯示空白。改用文字可以完整保留。</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button variant="primary" disabled={busy || count === 0} onClick={() => void submit()}>
        {count > 0 ? `加入 ${count} 列` : '加入'}
      </Button>
    </div>
  );
}

const encode = (t: Target) => (t.to === 'column' ? `column:${t.id}` : t.to === 'new' ? `new:${t.type}` : 'skip');

function decode(text: string): Target {
  if (text.startsWith('column:')) return { to: 'column', id: text.slice(7) };
  if (text.startsWith('new:')) return { to: 'new', type: text.slice(4) as ColumnType };
  return { to: 'skip' };
}

function TargetSelect({ label, table, value, onChange }: { label: string; table: Table; value: Target; onChange: (target: Target) => void }) {
  return (
    <select aria-label={label} value={encode(value)} onChange={(e) => onChange(decode(e.target.value))} className={`mt-2 ${inputClass}`}>
      <optgroup label="現有欄位">
        {table.columns.map((c) => <option key={c.id} value={`column:${c.id}`}>放到「{c.name}」</option>)}
      </optgroup>
      <optgroup label="建立新欄位">
        {COLUMN_TYPES.map((t) => <option key={t.value} value={`new:${t.value}`}>新欄位：{t.label}</option>)}
      </optgroup>
      <option value="skip">不加入</option>
    </select>
  );
}
