import { useEffect, useRef, useState } from 'react';
import { dueCards, nextInterval, reviewCard, ROUND_SIZE, type Rating } from '@/core/services/cards';
import { useCards } from '@/core/store';
import { Button } from '@/ui/Button';
import { useShortcut } from '@/ui/keyboard';
import { useToday } from '@/ui/useToday';

const RATINGS: { value: Rating; label: string }[] = [
  { value: 'forgot', label: '忘了' },
  { value: 'ok', label: '普通' },
  { value: 'easy', label: '簡單' },
];

interface Previous {
  queue: string[];
  done: number;
  undo: () => Promise<void>;
}

/** 複習：先看正面回想，翻開後選記得的程度。忘了的會在這一輪最後再出現 */
export function Review({ onExit }: { onExit: () => void }) {
  const cards = useCards((s) => s.items);
  const today = useToday();
  const newRound = () => dueCards(useCards.getState().items, today).slice(0, ROUND_SIZE).map((c) => c.id);
  const [queue, setQueue] = useState(newRound);
  const [done, setDone] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [previous, setPrevious] = useState<Previous | null>(null);
  const [error, setError] = useState('');
  const busy = useRef(false);

  // 複習途中在別台裝置刪掉的卡片直接略過
  const left = queue.filter((id) => cards.some((c) => c.id === id));
  const card = cards.find((c) => c.id === left[0]);

  const rate = async (rating: Rating) => {
    if (!card || !flipped || busy.current) return;
    busy.current = true; // 連點兩下不會算到下一張
    try {
      const undo = await reviewCard(card.id, rating);
      setPrevious({ queue: left, done, undo });
      setQueue(rating === 'forgot' ? [...left.slice(1), card.id] : left.slice(1));
      if (rating !== 'forgot') setDone(done + 1);
      setFlipped(false);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      busy.current = false;
    }
  };

  const goBack = async () => {
    if (!previous || busy.current) return;
    try {
      await previous.undo();
      setQueue(previous.queue);
      setDone(previous.done);
      setFlipped(true);
      setPrevious(null);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useShortcut('1', 'Digit1', () => void rate('forgot'));
  useShortcut('2', 'Digit2', () => void rate('ok'));
  useShortcut('3', 'Digit3', () => void rate('easy'));

  const remaining = dueCards(cards, today).length;
  return (
    <div className="max-w-2xl">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">複習</h1>
        <Button onClick={onExit}>結束</Button>
      </div>

      {card ? (
        <>
          <p className="mt-2 text-sm text-muted tabular-nums">還有 {left.length} 張</p>
          <div className="mt-4 rounded-xl border border-line bg-surface p-6 text-center">
            <div className="flex min-h-60 flex-col items-center justify-center gap-4">
              <p className="max-w-full text-2xl font-semibold break-words whitespace-pre-line">{card.front}</p>
              <div aria-live="polite" className="max-w-full space-y-3 empty:hidden">
                {flipped && (
                  <>
                    <p className="text-lg break-words whitespace-pre-line">
                      {card.back || <span className="text-muted">這張還沒寫解釋</span>}
                    </p>
                    {card.example && <p className="break-words whitespace-pre-line text-muted">{card.example}</p>}
                  </>
                )}
              </div>
            </div>
          </div>
          <Actions key={`${card.id}-${flipped}`} flipped={flipped} interval={card.intervalDays} onFlip={() => setFlipped(true)} onRate={rate} />
        </>
      ) : (
        <div className="mt-8">
          <p className="text-lg">{done > 0 ? `這一輪完成了，共 ${done} 張。` : '目前沒有要複習的卡片。'}</p>
          {remaining > 0 && (
            <Button
              variant="primary"
              className="mt-4"
              onClick={() => {
                setQueue(newRound());
                setDone(0);
                setPrevious(null);
              }}
            >
              繼續複習，還有 {remaining} 張
            </Button>
          )}
        </div>
      )}
      {previous && (
        <button type="button" onClick={() => void goBack()} className="mt-3 min-h-11 text-sm text-accent">
          回到上一張重選
        </button>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

interface ActionsProps {
  flipped: boolean;
  interval: number;
  onFlip: () => void;
  onRate: (rating: Rating) => void;
}

/** 每次換卡片或翻面都把焦點放到主要按鈕，用空白鍵就能一路複習 */
function Actions({ flipped, interval, onFlip, onRate }: ActionsProps) {
  const main = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    main.current?.focus({ preventScroll: true });
  }, []);

  if (!flipped) {
    return (
      <button ref={main} type="button" onClick={onFlip} className="mt-4 min-h-14 w-full rounded-lg bg-accent px-4 font-medium text-on-accent">
        翻開
      </button>
    );
  }
  return (
    <div role="group" aria-label="記得的程度" className="mt-4 grid grid-cols-3 gap-3">
      {RATINGS.map(({ value, label }) => {
        const days = nextInterval(interval, value);
        return (
          <button
            key={value}
            ref={value === 'ok' ? main : undefined}
            type="button"
            onClick={() => onRate(value)}
            className="min-h-14 rounded-lg border border-line-strong px-2 py-2 hover:bg-raised"
          >
            <span className="block">{label}</span>
            <span className="block text-sm text-muted">{days === 0 ? '稍後再看' : `${days} 天後`}</span>
          </button>
        );
      })}
    </div>
  );
}
