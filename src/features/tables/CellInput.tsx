import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { addOption, parseNumber, readCell, type CellValue, type Column } from '@/core/services/tables';
import { toHttpUrl } from '@/core/utils/text';
import { inputClass } from '@/ui/Button';
import { isComposing } from '@/ui/keyboard';

interface Props {
  tableId: string;
  column: Column;
  raw: CellValue | undefined;
  onSave: (value: CellValue) => Promise<unknown>;
  onError: (message: string) => void;
  /** 表格內的儲存格沒有外框；詳情裡用一般輸入框 */
  inline?: boolean;
  id?: string;
  /** 讀屏用的名稱；詳情裡有可見的標籤時不需要 */
  name?: string;
}

const inlineClass =
  'block h-11 w-full bg-transparent px-3 text-base focus:bg-raised focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent';

export function CellInput({ tableId, column, raw, onSave, onError, inline, id, name }: Props) {
  const value = readCell(column, raw);
  const className = inline ? inlineClass : inputClass;
  const save = (next: CellValue) => void onSave(next).then(() => onError(''), (e: Error) => onError(e.message));
  const shared = { id, 'aria-label': name, className };

  switch (column.type) {
    case 'checkbox':
      return (
        <label className={`flex h-11 cursor-pointer items-center ${inline ? 'justify-center' : 'w-11'}`}>
          <input
            id={id}
            type="checkbox"
            aria-label={name}
            checked={value === true}
            onChange={(e) => save(e.target.checked)}
            className="size-5 accent-accent"
          />
        </label>
      );
    case 'date':
      return (
        <input
          {...shared}
          type="date"
          value={(value as string | null) ?? ''}
          onChange={(e) => save(e.target.value || null)}
          className={`${className} min-w-0 appearance-none`}
        />
      );
    case 'select':
      return (
        <SelectCell
          {...shared}
          column={column}
          value={value as string | null}
          onSave={save}
          onAdd={(label) => addOption(tableId, column.id, label).then(save, (e: Error) => onError(e.message))}
        />
      );
    default:
      return <TextCell {...shared} type={column.type} value={value === null ? '' : String(value)} onSave={save} inline={inline} />;
  }
}

interface FieldProps {
  id?: string;
  'aria-label'?: string;
  className: string;
}

interface TextProps extends FieldProps {
  type: 'text' | 'number' | 'link';
  value: string;
  onSave: (value: CellValue) => void;
  inline?: boolean;
}

/** 邊打邊存。打字途中顯示正在輸入的內容，離開後才換成實際存到的 */
function TextCell({ type, value, onSave, inline, ...field }: TextProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = type === 'number' && draft !== null && draft.trim() !== '' && parseNumber(draft) === null;
  const href = type === 'link' ? toHttpUrl(value) : null;

  const change = (text: string) => {
    setDraft(text);
    if (text.trim() === '') onSave(null);
    else if (type !== 'number') onSave(text.trim());
    else if (parseNumber(text) !== null) onSave(parseNumber(text));
  };
  const props = {
    ...field,
    value: draft ?? value,
    autoComplete: 'off',
    onChange: (e: { target: { value: string } }) => change(e.target.value),
    onBlur: () => setDraft(null),
  };

  if (type === 'text' && !inline) {
    return <textarea {...props} rows={1} className={`${field.className} field-sizing-content py-2`} />;
  }
  return (
    <div className="flex items-center">
      <input
        {...props}
        inputMode={type === 'number' ? 'decimal' : type === 'link' ? 'url' : undefined}
        autoCapitalize={type === 'link' ? 'off' : undefined}
        aria-invalid={invalid || undefined}
        className={`${field.className} min-w-0 flex-1 ${type === 'number' && inline ? 'text-right tabular-nums' : ''} ${invalid ? 'text-danger' : ''}`}
      />
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          aria-label={`開啟 ${value}`}
          className="flex size-11 shrink-0 items-center justify-center text-accent"
        >
          <ExternalLink size={16} aria-hidden />
        </a>
      )}
    </div>
  );
}

const NEW = '__new';

interface SelectProps extends FieldProps {
  column: Column;
  value: string | null;
  onSave: (value: CellValue) => void;
  onAdd: (label: string) => Promise<void>;
}

/** 單選；選「新增選項」可以直接輸入，不用先去設定欄位 */
function SelectCell({ column, value, onSave, onAdd, ...field }: SelectProps) {
  const [adding, setAdding] = useState<string | null>(null);
  if (adding !== null) {
    const finish = () => {
      setAdding(null);
      if (adding.trim()) void onAdd(adding);
    };
    return (
      <input
        {...field}
        autoFocus
        aria-label="新選項名稱"
        placeholder="新選項名稱"
        value={adding}
        onChange={(e) => setAdding(e.target.value)}
        onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !isComposing(e)) {
            e.preventDefault();
            finish();
          }
        }}
      />
    );
  }
  return (
    <select
      {...field}
      value={value ?? ''}
      onChange={(e) => (e.target.value === NEW ? setAdding('') : onSave(e.target.value || null))}
    >
      <option value="">未選擇</option>
      {column.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      <option value={NEW}>新增選項…</option>
    </select>
  );
}
