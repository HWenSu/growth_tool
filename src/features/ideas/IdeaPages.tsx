import { useState } from 'react';
import { imagesByOwner } from '@/core/services/imageIdeas';
import { useAttachments, useIdeas, useTags } from '@/core/store';
import type { Idea } from '@/core/types';
import { formatWhen } from '@/core/utils/date';
import { Drawer } from '@/ui/Drawer';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { Segmented } from '@/ui/Segmented';
import { StoredImage } from '@/ui/StoredImage';
import { TagLabels } from '@/ui/TagLabels';
import { useOpenItem } from '@/ui/useOpenItem';
import { useShowMore } from '@/ui/useShowMore';
import { Gallery } from './Gallery';
import { IdeaDetail } from './IdeaDetail';
import { useIdeaView } from './viewSetting';

/** 收件匣：還沒整理的靈感 */
export function InboxPage() {
  const ideas = useIdeas((s) => s.items).filter((i) => i.status === 'inbox');
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">收件匣</h1>
      <p className="mt-1 text-sm text-muted">點開一則，決定它要變成什麼</p>
      <IdeaList ideas={ideas} empty="收件匣是空的。隨時用「快速記錄」寫下想法。" />
    </div>
  );
}

type Filter = 'all' | 'kept' | 'converted' | 'archived';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'kept', label: '保留' },
  { value: 'converted', label: '已轉換' },
  { value: 'archived', label: '已封存' },
];

/** 靈感庫：已經整理過的靈感，可以用清單或圖庫看 */
export function IdeasPage() {
  const { view } = useIdeaView();
  const { openId, open, close } = useOpenItem();
  const gallery = view === 'gallery';
  return (
    <div className={gallery ? 'max-w-6xl' : 'max-w-2xl'}>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">靈感</h1>
        <Segmented
          label="檢視方式"
          options={[{ value: 'list' as const, label: '清單' }, { value: 'gallery' as const, label: '圖庫' }]}
          value={view}
          onChange={(next) => useIdeaView.setState({ view: next })}
        />
      </div>
      {gallery ? <Gallery onOpen={open} /> : <Library />}
      {gallery && <OpenedIdea openId={openId} onClose={close} />}
    </div>
  );
}

function Library() {
  const sorted = useIdeas((s) => s.items).filter((i) => i.status !== 'inbox');
  const [filter, setFilter] = useState<Filter>('all');
  const by = (f: Filter) => (f === 'all' ? sorted : sorted.filter((i) => i.status === f));
  return (
    <>
      <p className="mt-1 text-sm text-muted">從收件匣整理過的想法</p>
      <div className="mt-4">
        <Segmented
          label="靈感狀態"
          options={FILTERS.map((f) => ({ ...f, count: by(f.value).length }))}
          value={filter}
          onChange={setFilter}
        />
      </div>
      <IdeaList ideas={by(filter)} empty="這裡還沒有靈感。在收件匣選「保留為靈感」，就會出現在這裡。" />
    </>
  );
}

function IdeaList({ ideas, empty }: { ideas: Idea[]; empty: string }) {
  const images = imagesByOwner(useAttachments((s) => s.items));
  const tags = useTags((s) => s.items);
  const { filtered, filterKey, bar } = useListFilter(ideas, tags, (i) => i.content);
  const { openId, open, close } = useOpenItem();
  const newestFirst = [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const { visible, more } = useShowMore(newestFirst, filterKey);

  return (
    <>
      {ideas.length === 0 ? (
        <p className="mt-8 text-muted">{empty}</p>
      ) : (
        <>
          <div className="mt-4">
            <FilterBar label="搜尋靈感" {...bar} />
          </div>
          {newestFirst.length === 0 ? (
            <p className="mt-6 text-muted">沒有符合的靈感。</p>
          ) : (
            <>
              <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
                {visible.map((idea) => (
                  <li key={idea.id}>
                    <button type="button" onClick={() => open(idea.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-3 break-words whitespace-pre-line">{idea.content}</span>
                        <span className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted">
                          <time dateTime={idea.createdAt}>{formatWhen(idea.createdAt)}</time>
                          <TagLabels tagIds={idea.tagIds} />
                        </span>
                      </span>
                      {images.has(idea.id) && (
                        <span className="size-14 shrink-0 overflow-hidden rounded-lg border border-line bg-raised">
                          <StoredImage thumb image={images.get(idea.id)![0]!} alt="" className="size-full object-cover object-top" />
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
              {more}
            </>
          )}
        </>
      )}
      <OpenedIdea openId={openId} onClose={close} />
    </>
  );
}

function OpenedIdea({ openId, onClose }: { openId: string | null; onClose: () => void }) {
  // 從全部靈感裡找，這樣其他模組連過來時不受目前篩選影響
  const opened = useIdeas((s) => s.items).find((i) => i.id === openId);
  return opened ? (
    <Drawer title="靈感" onClose={onClose}>
      <IdeaDetail key={opened.id} idea={opened} onDone={onClose} />
    </Drawer>
  ) : null;
}
