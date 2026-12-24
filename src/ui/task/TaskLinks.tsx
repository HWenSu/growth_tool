import { useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { Task } from '@/core/types';
import { toHttpUrl } from '@/core/utils/text';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { InlineUndo } from '@/ui/InlineUndo';

type TaskLink = Task['links'][number];

/** 沒有取名時，用網域加路徑代替完整網址，比較好讀 */
const displayName = ({ title, url }: TaskLink) =>
  title || url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

export function TaskLinks({ links, onSave }: { links: TaskLink[]; onSave: (links: TaskLink[]) => Promise<void> }) {
  const [removed, setRemoved] = useState<{ link: TaskLink; index: number } | null>(null);
  const [error, setError] = useState('');
  const save = (next: TaskLink[]) => onSave(next).then(() => setError(''), (e: Error) => setError(e.message));

  const add = async (text: string) => {
    // 支援「名稱 網址」一起貼上
    const match = /^(.*?)\s*(\S+)$/s.exec(text)!;
    const url = toHttpUrl(match[2]!);
    if (!url) throw new Error('這看起來不是網址，例如 figma.com/file/…');
    if (links.some((l) => l.url === url)) throw new Error('已經加過這個連結了。');
    await onSave([...links, { title: match[1]!.trim(), url }]);
  };

  return (
    <section>
      <h3 className="text-sm">參考連結</h3>
      {links.length > 0 && (
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
          {links.map((link, index) => {
            const href = toHttpUrl(link.url); // 匯入的資料也再檢查一次，避免開啟危險網址
            const name = displayName(link);
            return (
              <li key={link.url} className="flex items-center">
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-2 pl-3 text-accent"
                  >
                    <ExternalLink size={16} aria-hidden className="shrink-0" />
                    <span className="truncate">{name}</span>
                  </a>
                ) : (
                  <span className="min-w-0 flex-1 truncate pl-3 text-muted">{name}</span>
                )}
                <button
                  type="button"
                  aria-label={`移除連結 ${name}`}
                  onClick={() => {
                    setRemoved({ link, index });
                    void save(links.filter((l) => l !== link));
                  }}
                  className="flex size-11 shrink-0 items-center justify-center text-muted hover:text-text"
                >
                  <X size={16} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {removed && (
        <InlineUndo
          text={`已移除 ${displayName(removed.link)}`}
          onUndo={() => {
            void save(links.toSpliced(removed.index, 0, removed.link));
            setRemoved(null);
          }}
        />
      )}
      <div className="mt-2">
        <QuickAddForm label="貼上網址" variant="secondary" onAdd={add} />
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </section>
  );
}
