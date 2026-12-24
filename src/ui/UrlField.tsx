import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { toHttpUrl } from '@/core/utils/text';
import { inputClass } from './Button';

interface Props {
  value: string;
  openLabel: string;
  /** 回傳錯誤訊息；空字串代表可以存 */
  check?: (url: string) => string;
  onSave: (url: string) => Promise<void>;
}

/** 可以留空的網址欄位，附上開啟按鈕；打到一半的無效內容不會存 */
export function UrlField({ value, openLabel, check, onSave }: Props) {
  const [text, setText] = useState(value);
  const [error, setError] = useState('');
  const href = toHttpUrl(value);

  const change = (next: string) => {
    setText(next);
    const url = next.trim() ? toHttpUrl(next) : '';
    if (url === null) return setError('這不是完整的網址，目前保留原本的內容。');
    const problem = url ? (check?.(url) ?? '') : '';
    setError(problem);
    if (!problem) onSave(url).catch((e: Error) => setError(e.message));
  };

  return (
    <div>
      <label className="block text-sm">
        網址
        <input
          type="url"
          inputMode="url"
          value={text}
          onChange={(e) => change(e.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          className={`mt-2 ${inputClass}`}
        />
        {error && <span role="alert" className="mt-2 block text-danger">{error}</span>}
      </label>
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-strong px-4 hover:bg-raised"
        >
          <ExternalLink size={18} aria-hidden />
          {openLabel}
        </a>
      )}
    </div>
  );
}
