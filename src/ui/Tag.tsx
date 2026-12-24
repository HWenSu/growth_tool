import { X } from 'lucide-react';
import type { Tag } from '@/core/types';

// class 必須寫成完整字串，Tailwind 才掃描得到
const DOTS: Record<string, string> = {
  gray: 'bg-tag-gray', red: 'bg-tag-red', orange: 'bg-tag-orange', yellow: 'bg-tag-yellow',
  green: 'bg-tag-green', teal: 'bg-tag-teal', blue: 'bg-tag-blue', purple: 'bg-tag-purple',
};

export function TagDot({ color, className = 'size-2' }: { color: string; className?: string }) {
  return <span aria-hidden className={`inline-block shrink-0 rounded-full ${DOTS[color] ?? DOTS.gray} ${className}`} />;
}

/** 列表中唯讀的標籤 */
export function TagLabel({ tag }: { tag: Tag }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted">
      <TagDot color={tag.color} />
      <span className="truncate">{tag.name}</span>
    </span>
  );
}

const chip = 'inline-flex min-h-9 max-w-full items-center gap-2 rounded-full border px-3 text-sm';

/** 可以開關的標籤，用於篩選與選取 */
export function TagToggle({ tag, pressed, onClick }: { tag: Tag; pressed: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`${chip} ${pressed ? 'border-accent bg-raised' : 'border-line text-muted hover:border-line-strong hover:text-text'}`}
    >
      <TagDot color={tag.color} />
      <span className="truncate">{tag.name}</span>
    </button>
  );
}

/** 已選取、可以移除的標籤 */
export function TagRemovable({ tag, onRemove }: { tag: Tag; onRemove: () => void }) {
  return (
    <button type="button" onClick={onRemove} aria-label={`移除標籤 ${tag.name}`} className={`${chip} border-line-strong bg-raised`}>
      <TagDot color={tag.color} />
      <span className="truncate">{tag.name}</span>
      <X size={14} aria-hidden className="shrink-0 text-muted" />
    </button>
  );
}
