import { useState } from 'react';
import { inputClass } from './Button';

interface Props {
  label: string;
  value: string;
  onSave: (value: string) => Promise<void>;
  multiline?: boolean;
  /** 可以留空 */
  optional?: boolean;
  /** 多行欄位先只占一行，寫長了才長高 */
  compact?: boolean;
}

/**
 * 邊打邊存的文字欄位，不需要「儲存」按鈕。
 * 必填欄位清空時不會存檔，保留上一個有內容的版本並提示。
 */
export function AutoSaveText({ label, value, onSave, multiline, optional, compact }: Props) {
  const [text, setText] = useState(value);
  const [error, setError] = useState('');

  const change = (next: string) => {
    setText(next);
    if (!optional && !next.trim()) return setError(`${label}不能空白，目前保留原本的內容。`);
    setError('');
    onSave(next.trim()).catch((e: Error) => setError(e.message));
  };

  const props = {
    value: text,
    onChange: (e: { target: { value: string } }) => change(e.target.value),
    autoComplete: 'off',
  };
  return (
    <div>
      <label className="block text-sm">
        {label}
        {multiline ? (
          <textarea {...props} rows={compact ? 2 : 5} className={`mt-2 field-sizing-content ${compact ? 'min-h-11' : 'min-h-32'} py-2 ${inputClass}`} />
        ) : (
          <input {...props} className={`mt-2 ${inputClass}`} />
        )}
      </label>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
