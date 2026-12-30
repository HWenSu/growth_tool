import { useState, type FormEvent, type ReactNode } from 'react';
import { Button, inputClass } from './Button';

interface Props {
  label: string;
  /** 丟出錯誤時會顯示訊息，並保留輸入的文字 */
  onAdd: (text: string) => Promise<unknown>;
  variant?: 'primary' | 'secondary';
  /** 依目前輸入的文字，在下方顯示說明 */
  hint?: (text: string) => ReactNode;
}

/** 一個輸入框加「新增」。先填名稱就能建立，其他欄位之後再補 */
export function QuickAddForm({ label, onAdd, variant = 'primary', hint }: Props) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return setError(`請輸入${label}。`);
    // 送出就清空，存檔期間才能接著打下一筆，連按兩次也不會重複；存不進去再放回來
    setText('');
    setError('');
    try {
      await onAdd(text.trim());
    } catch (err) {
      setText((now) => now || text);
      setError((err as Error).message);
    }
  };

  return (
    <form onSubmit={submit}>
      <div className="flex gap-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label={label}
          placeholder={label}
          autoComplete="off"
          className={`min-w-0 flex-1 ${inputClass}`}
        />
        <Button type="submit" variant={variant}>
          新增
        </Button>
      </div>
      {hint?.(text)}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </form>
  );
}
