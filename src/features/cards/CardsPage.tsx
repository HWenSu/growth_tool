import { useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { addCard, CARD_KINDS, cardKindLabel, describeReview, dueCards, isDue } from '@/core/services/cards';
import { useCards, useTags } from '@/core/store';
import type { Card } from '@/core/types';
import { Button, inputClass } from '@/ui/Button';
import { Drawer } from '@/ui/Drawer';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { Segmented } from '@/ui/Segmented';
import { TagLabels } from '@/ui/TagLabels';
import { useOpenItem } from '@/ui/useOpenItem';
import { useShowMore } from '@/ui/useShowMore';
import { useToday } from '@/ui/useToday';
import { CardDetail } from './CardDetail';
import { Review } from './Review';

/** 複習狀態放在網址（?review=1），今日頁可以直接連過來，手機按返回也能離開 */
export function CardsPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  if (params.has('review')) return <Review onExit={() => navigate('/cards', { replace: true })} />;
  return <CardList />;
}

type View = Card['kind'] | 'all';

function CardList() {
  const cards = useCards((s) => s.items);
  const tags = useTags((s) => s.items);
  const today = useToday();
  const navigate = useNavigate();
  const [view, setView] = useState<View>('all');
  const { openId, open, close } = useOpenItem();
  const opened = cards.find((c) => c.id === openId);
  const by = (v: View) => (v === 'all' ? cards : cards.filter((c) => c.kind === v));
  const { filtered, filterKey, isFiltering, bar } = useListFilter(by(view), tags, (c) => [c.front, c.back, c.example].join('\n'));
  const newestFirst = [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const { visible, more } = useShowMore(newestFirst, `${view} ${filterKey}`);
  const due = dueCards(cards, today).length;

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">語言卡片</h1>
      {cards.length > 0 && (
        <div className="mt-6 flex min-h-11 flex-wrap items-center justify-between gap-3">
          <p className={due > 0 ? 'text-lg' : 'text-muted'}>{due > 0 ? `有 ${due} 張要複習` : '今天的卡片都複習完了。'}</p>
          {due > 0 && <Button variant="primary" onClick={() => navigate('/cards?review=1')}>開始複習</Button>}
        </div>
      )}
      <NewCard onAdded={(kind) => view !== 'all' && setView(kind)} />
      {cards.length === 0 ? (
        <p className="mt-8 text-muted">還沒有卡片。加入想記住的單字或句型，系統會在快忘記的時候提醒你複習。</p>
      ) : (
        <>
          <div className="mt-6">
            <Segmented
              label="卡片種類"
              options={[{ value: 'all' as const, label: '全部' }, ...CARD_KINDS].map((k) => ({ ...k, count: by(k.value).length }))}
              value={view}
              onChange={setView}
            />
          </div>
          <div className="mt-2">
            <FilterBar label="搜尋卡片" {...bar} />
          </div>
          {newestFirst.length === 0 ? (
            <p className="mt-6 text-muted">{isFiltering || view === 'all' ? '沒有符合的卡片。' : `還沒有${cardKindLabel(view)}卡片。`}</p>
          ) : (
            <>
              <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
                {visible.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => open(c.id)} className="block min-h-12 w-full px-4 py-3 text-left">
                      <span className="block break-words">{c.front}</span>
                      {c.back && <span className="mt-1 line-clamp-2 text-sm break-words text-muted">{c.back}</span>}
                      <span className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted">
                        <span className={isDue(c, today) && c.dueOn !== null ? 'text-warning' : ''}>{describeReview(c, today)}</span>
                        <TagLabels tagIds={c.tagIds} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {more}
            </>
          )}
        </>
      )}
      {opened && (
        <Drawer title="語言卡片" onClose={close}>
          <CardDetail key={opened.id} card={opened} onDone={close} />
        </Drawer>
      )}
    </div>
  );
}

function NewCard({ onAdded }: { onAdded: (kind: Card['kind']) => void }) {
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [kind, setKind] = useState<Card['kind']>('word');
  const [error, setError] = useState('');
  const first = useRef<HTMLInputElement>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!front.trim()) return setError(`請輸入${cardKindLabel(kind)}。`);
    setFront('');
    setBack('');
    setError('');
    first.current?.focus(); // 方便連續輸入
    try {
      await addCard({ front, back, kind });
      onAdded(kind);
    } catch (err) {
      setFront((now) => now || front);
      setBack((now) => now || back);
      setError((err as Error).message);
    }
  };

  return (
    <form onSubmit={submit} className="mt-4">
      <Segmented label="新卡片的種類" options={CARD_KINDS} value={kind} onChange={setKind} />
      <div className="mt-2 flex flex-col gap-3 sm:flex-row">
        <input
          ref={first}
          value={front}
          onChange={(e) => setFront(e.target.value)}
          aria-label="新卡片正面"
          placeholder={kind === 'word' ? '單字' : '句型'}
          autoComplete="off"
          autoCapitalize="off"
          className={`min-w-0 sm:flex-1 ${inputClass}`}
        />
        <div className="flex min-w-0 gap-3 sm:flex-1">
          <input
            value={back}
            onChange={(e) => setBack(e.target.value)}
            aria-label="新卡片解釋"
            placeholder="解釋"
            autoComplete="off"
            className={`min-w-0 flex-1 ${inputClass}`}
          />
          <Button type="submit">新增</Button>
        </div>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </form>
  );
}
