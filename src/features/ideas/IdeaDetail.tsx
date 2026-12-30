import { useState } from 'react';
import { parseArticle } from '@/core/services/articles';
import { convertIdea } from '@/core/services/ideas';
import { useConvertedTo, useInspiredBy } from '@/core/services/links';
import { useIdeas } from '@/core/store';
import type { Idea } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button } from '@/ui/Button';
import { LinkedItems } from '@/ui/LinkedItems';
import { RelatedItems } from '@/ui/RelatedItems';
import { TagField } from '@/ui/TagPicker';
import { showToast } from '@/ui/toast';

export function IdeaDetail({ idea, onDone }: { idea: Idea; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const hasUrl = idea.content.split('\n').some((line) => parseArticle(line));
  const inspiredBy = useInspiredBy('idea', idea.id);
  const converted = useConvertedTo('idea', idea.id);
  const { update, remove, restore } = useIdeas.getState();

  /** 執行動作後關閉抽屜，並提供復原 */
  const act = async (message: string, action: () => Promise<() => Promise<void>>) => {
    setBusy(true);
    try {
      const undo = await action();
      onDone();
      showToast(message, { label: '復原', run: undo });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  const setStatus = (status: Idea['status'], message: string) =>
    act(message, async () => {
      await update(idea.id, { status });
      return () => update(idea.id, { status: idea.status });
    });

  return (
    <div className="space-y-6">
      <AutoSaveText label="內容" multiline value={idea.content} onSave={(content) => update(idea.id, { content })} />
      <TagField
        value={idea.tagIds}
        onChange={(tagIds) => update(idea.id, { tagIds }).catch((e: Error) => setError(e.message))}
      />
      <LinkedItems title="靈感來源" items={inspiredBy} />
      <LinkedItems title="已轉成" items={converted} />

      <section>
        <h3 className="text-sm">{idea.status === 'inbox' ? '整理這則靈感' : '其他動作'}</h3>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {converted.length === 0 && (
            <>
              <Button disabled={busy} onClick={() => act('已轉成待辦', () => convertIdea(idea.id, 'task'))}>
                轉成待辦
              </Button>
              <Button disabled={busy} onClick={() => act('已轉成專案', () => convertIdea(idea.id, 'project'))}>
                轉成專案
              </Button>
              <Button disabled={busy} onClick={() => act('已存成問答', () => convertIdea(idea.id, 'qa'))}>
                存成問答
              </Button>
              <Button disabled={busy} onClick={() => act('已收進金句', () => convertIdea(idea.id, 'quote'))}>
                收進金句
              </Button>
              {hasUrl && (
                <Button disabled={busy} onClick={() => act('已收藏為文章', () => convertIdea(idea.id, 'article'))}>
                  收藏為文章
                </Button>
              )}
            </>
          )}
          {idea.status !== 'kept' && converted.length === 0 && (
            <Button disabled={busy} onClick={() => setStatus('kept', '已保留為靈感')}>
              保留為靈感
            </Button>
          )}
          {idea.status !== 'archived' && (
            <Button disabled={busy} onClick={() => setStatus('archived', '已封存')}>
              封存
            </Button>
          )}
        </div>
      </section>

      <RelatedItems item={idea} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button
        variant="danger"
        disabled={busy}
        className="-ml-4"
        onClick={() =>
          act('已刪除靈感', async () => {
            await remove(idea.id);
            return () => restore(idea.id);
          })
        }
      >
        刪除靈感
      </Button>
    </div>
  );
}
