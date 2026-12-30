import { useState } from 'react';
import { inputClass } from './Button';

interface Props {
  label: string;
  value: number | null;
  /** 回傳錯誤訊息；空字串代表可以存 */
  check?: (value: number | null) => string;
  onSave: (value: number | null) => Promise<unknown>;
  /** 金額：可以有逗號與兩位小數 */
  money?: boolean;
}

/** 邊打邊存的數字欄位，可以留空。打到一半不報錯，離開欄位才提示 */
export function NumberField({ label, value, check, onSave, money }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(false);

  const change = (text: string) => {
    setDraft(text);
    const clean = money ? text.trim().replaceAll(',', '') : text.trim();
    if (!(money ? /^(\d{1,9}(\.\d{0,2})?)?$/ : /^\d{0,6}$/).test(clean)) return setError('請輸入數字。');
    const next = clean === '' ? null : Number(clean);
    const problem = check?.(next) ?? '';
    setError(problem);
    if (!problem) onSave(next).catch((e: Error) => setError(e.message));
  };

  return (
    <label className="block min-w-0 flex-1 text-sm">
      {label}
      <input
        inputMode={money ? 'decimal' : 'numeric'}
        autoComplete="off"
        value={draft ?? value ?? ''}
        onFocus={() => setFocused(true)}
        onChange={(e) => change(e.target.value)}
        onBlur={() => {
          setFocused(false);
          if (!error) setDraft(null);
        }}
        className={`mt-2 tabular-nums ${inputClass}`}
      />
      {error && !focused && <span role="alert" className="mt-2 block text-danger">{error}</span>}
    </label>
  );
}
