import { useState } from 'react';
import { CARD_KINDS, describeReview } from '@/core/services/cards';
import { useCards } from '@/core/store';
import type { Card } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { TagField } from '@/ui/TagPicker';
import { showToast } from '@/ui/toast';
import { useToday } from '@/ui/useToday';

export function CardDetail({ card, onDone }: { card: Card; onDone: () => void }) {
  const [error, setError] = useState('');
  const today = useToday();
  const { update, remove, restore } = useCards.getState();
  const report = (e: Error) => setError(e.message);

  const removeCard = async () => {
    try {
      await remove(card.id);
      onDone();
      showToast(`已刪除「${card.front}」`, { label: '復原', run: () => restore(card.id) });
    } catch (e) {
      report(e as Error);
    }
  };

  return (
    <div className="space-y-6">
      <AutoSaveText label="正面" value={card.front} onSave={(front) => update(card.id, { front })} />
      <AutoSaveText label="解釋" optional multiline value={card.back} onSave={(back) => update(card.id, { back })} />
      <AutoSaveText label="例句" optional multiline value={card.example} onSave={(example) => update(card.id, { example })} />
      <section>
        <h3 className="text-sm">種類</h3>
        <Segmented
          label="種類"
          options={CARD_KINDS}
          value={card.kind}
          onChange={(kind) => void update(card.id, { kind }).catch(report)}
        />
      </section>
      <TagField value={card.tagIds} onChange={(tagIds) => update(card.id, { tagIds }).catch(report)} />
      <p className="text-sm text-muted">
        {describeReview(card, today)}
        {card.reviewCount > 0 && `，已複習 ${card.reviewCount} 次`}
      </p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button variant="danger" className="-ml-4" onClick={removeCard}>刪除卡片</Button>
    </div>
  );
}
