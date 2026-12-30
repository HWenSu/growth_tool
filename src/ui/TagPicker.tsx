import { useId, useState, type KeyboardEvent } from 'react';
import { Plus } from 'lucide-react';
import { cleanTagName, ensureTag, findTagByName, sortTags } from '@/core/services/tags';
import { useTags } from '@/core/store';
import type { Tag } from '@/core/types';
import { matchesQuery } from '@/core/utils/search';
import { inputClass } from './Button';
import { isComposing } from './keyboard';
import { TagRemovable, TagToggle } from './Tag';

const MAX_SUGGESTIONS = 8;

interface Props {
  tags: Tag[];
  value: string[];
  onChange: (tagIds: string[]) => void;
  /** 建立新標籤並回傳它 */
  onCreate: (name: string) => Promise<Tag>;
  label?: string;
}

/** 標籤選擇器：輸入文字搜尋，找不到就直接建立 */
export function TagPicker({ tags, value, onChange, onCreate, label = '標籤' }: Props) {
  const id = useId();
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const name = cleanTagName(text);
  const selected = value.flatMap((tagId) => tags.find((t) => t.id === tagId) ?? []);
  const suggestions = sortTags(tags)
    .filter((t) => !value.includes(t.id) && matchesQuery(t.name, name))
    .slice(0, MAX_SUGGESTIONS);
  const exact = name ? findTagByName(tags, name) : undefined;

  const select = (tag: Tag) => {
    if (!value.includes(tag.id)) onChange([...value, tag.id]);
    setText('');
    setError('');
  };
  const create = async () => {
    try {
      select(await onCreate(name));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || isComposing(e)) return;
    e.preventDefault(); // 不要送出外層表單
    if (exact) select(exact);
    else if (name) void create();
  };

  return (
    <div>
      <label htmlFor={id} className="text-sm">
        {label}
      </label>
      {selected.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {selected.map((tag) => (
            <TagRemovable key={tag.id} tag={tag} onRemove={() => onChange(value.filter((x) => x !== tag.id))} />
          ))}
        </div>
      )}
      <input
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="搜尋或建立標籤"
        autoComplete="off"
        className={`mt-2 ${inputClass}`}
      />
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {suggestions.map((tag) => (
          <TagToggle key={tag.id} tag={tag} pressed={false} onClick={() => select(tag)} />
        ))}
        {name && !exact && (
          <button
            type="button"
            onClick={create}
            className="inline-flex min-h-9 max-w-full items-center gap-1 rounded-full border border-line-strong px-3 text-sm text-accent hover:bg-raised"
          >
            <Plus size={14} aria-hidden className="shrink-0" />
            <span className="truncate">建立「{name}」</span>
          </button>
        )}
      </div>
    </div>
  );
}

/** 已接上標籤資料的版本，各模組的詳情抽屜直接使用這個 */
export function TagField({ value, onChange, label }: Pick<Props, 'value' | 'onChange' | 'label'>) {
  const tags = useTags((s) => s.items);
  return <TagPicker label={label} tags={tags} value={value} onChange={onChange} onCreate={ensureTag} />;
}
