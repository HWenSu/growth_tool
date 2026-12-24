import { useState, type FormEvent } from 'react';
import { ensureTag, findTagByName, sortTags, TAG_COLORS, updateTag, useTagUsage } from '@/core/services/tags';
import { useTags } from '@/core/store';
import type { Tag } from '@/core/types';
import { Button, inputClass } from '@/ui/Button';
import { Drawer } from '@/ui/Drawer';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { TagDot } from '@/ui/Tag';
import { showToast } from '@/ui/toast';

export function TagsPage() {
  const tags = useTags((s) => s.items);
  const usage = useTagUsage();
  const { filtered, isFiltering, bar } = useListFilter(tags, [], (tag) => tag.name);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = tags.find((t) => t.id === editingId);

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">標籤</h1>
      <p className="mt-1 text-sm text-muted">所有模組共用同一組標籤</p>
      <NewTagForm />

      {tags.length === 0 ? (
        <p className="mt-8 text-muted">還沒有標籤。先建立一個，例如「設計」或「閱讀」。</p>
      ) : (
        <>
          <div className="mt-6">
            <FilterBar label="搜尋標籤" query={bar.query} onQueryChange={bar.onQueryChange} />
          </div>
          {isFiltering && filtered.length === 0 && <p className="mt-6 text-muted">沒有符合的標籤。</p>}
          {filtered.length > 0 && (
            <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
              {sortTags(filtered).map((tag) => (
                <li key={tag.id}>
                  <button
                    type="button"
                    onClick={() => setEditingId(tag.id)}
                    className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left"
                  >
                    <TagDot color={tag.color} className="size-3" />
                    <span className="min-w-0 flex-1 break-words">{tag.name}</span>
                    <span className="shrink-0 text-sm text-muted tabular-nums">{usage.get(tag.id) ?? 0} 筆</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {editing && (
        <Drawer title="編輯標籤" onClose={() => setEditingId(null)}>
          <EditTagForm tag={editing} usage={usage.get(editing.id) ?? 0} onDone={() => setEditingId(null)} />
        </Drawer>
      )}
    </div>
  );
}

function NewTagForm() {
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const existing = findTagByName(useTags.getState().items, name);
      if (existing) throw new Error(`已經有「${existing.name}」這個標籤了。`);
      await ensureTag(name);
      setName('');
      setError('');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6">
      <div className="flex gap-3">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="新標籤名稱"
          placeholder="新標籤名稱"
          autoComplete="off"
          className={`min-w-0 flex-1 ${inputClass}`}
        />
        <Button type="submit" variant="primary">
          新增
        </Button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </form>
  );
}

function EditTagForm({ tag, usage, onDone }: { tag: Tag; usage: number; onDone: () => void }) {
  const [name, setName] = useState(tag.name);
  const [color, setColor] = useState(tag.color);
  const [error, setError] = useState('');

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
      onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => updateTag(tag.id, { name, color }));
  };
  const remove = () =>
    run(async () => {
      await useTags.getState().remove(tag.id);
      // 資料上仍保留標籤 ID，所以復原後原本的歸類也會一起回來
      showToast(`已刪除「${tag.name}」`, { label: '復原', run: () => useTags.getState().restore(tag.id) });
    });

  return (
    <form onSubmit={submit}>
      <label className="block text-sm">
        名稱
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" className={`mt-2 ${inputClass}`} />
      </label>
      <fieldset className="mt-6">
        <legend className="text-sm">顏色</legend>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {TAG_COLORS.map((c) => (
            <label
              key={c.value}
              className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line text-sm has-checked:border-accent has-checked:bg-raised has-focus-visible:outline-2 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="color"
                checked={color === c.value}
                onChange={() => setColor(c.value)}
                className="sr-only"
              />
              <TagDot color={c.value} className="size-3" />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
      <div className="mt-8 flex justify-between gap-3">
        <Button type="submit" variant="primary">
          儲存
        </Button>
        <Button variant="danger" onClick={remove}>
          刪除標籤
        </Button>
      </div>
      {usage > 0 && <p className="mt-3 text-sm text-muted">有 {usage} 筆資料使用這個標籤，刪除標籤不會刪除那些資料。</p>}
    </form>
  );
}
