import { useState, type FormEvent } from 'react';
import { Button, inputClass } from './Button';

interface Props {
  label: string;
  /** 丟出錯誤時會顯示訊息，並保留輸入的文字 */
  onAdd: (text: string) => Promise<unknown>;
  variant?: 'primary' | 'secondary';
}

/** 一個輸入框加「新增」。先填名稱就能建立，其他欄位之後再補 */
export function QuickAddForm({ label, onAdd, variant = 'primary' }: Props) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return setError(`請輸入${label}。`);
    try {
      await onAdd(text.trim());
      setText('');
      setError('');
    } catch (err) {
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
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </form>
  );
}
