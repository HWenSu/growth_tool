import { useState } from 'react';
import { MONEY_KINDS } from '@/core/services/money';
import { useMoney } from '@/core/store';
import type { Money } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button } from '@/ui/Button';
import { DateField } from '@/ui/DateField';
import { NumberField } from '@/ui/NumberField';
import { Segmented } from '@/ui/Segmented';
import { showToast } from '@/ui/toast';
import { ProductSelect } from './ProductSelect';

export function MoneyDetail({ entry, onDone }: { entry: Money; onDone: () => void }) {
  const [error, setError] = useState('');
  const { update, remove, restore } = useMoney.getState();
  const report = (e: Error) => setError(e.message);

  const removeEntry = async () => {
    try {
      await remove(entry.id);
      onDone();
      showToast('已刪除收支紀錄', { label: '復原', run: () => restore(entry.id) });
    } catch (e) {
      report(e as Error);
    }
  };

  return (
    <div className="space-y-6">
      <Segmented label="種類" options={MONEY_KINDS} value={entry.kind} onChange={(kind) => update(entry.id, { kind }).catch(report)} />
      <div className="flex flex-wrap gap-3">
        <NumberField label="金額（台幣）" money value={entry.amount} check={(v) => (v ? '' : '請輸入金額。')} onSave={(v) => update(entry.id, { amount: v! })} />
        {/* 日期不能留空，清掉時維持原本的 */}
        <DateField label="日期" value={entry.date} onChange={(date) => date && update(entry.id, { date }).catch(report)} />
      </div>
      <ProductSelect value={entry.productId} onChange={(productId) => update(entry.id, { productId }).catch(report)} />
      <AutoSaveText label="說明" optional value={entry.note} onSave={(note) => update(entry.id, { note })} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button variant="danger" className="-ml-4" onClick={removeEntry}>刪除紀錄</Button>
    </div>
  );
}
