import { useId, useState, type FormEvent } from 'react';
import { formatMoney, MONEY_KINDS, moneyKindLabel, parseAmount } from '@/core/services/money';
import { useMoney } from '@/core/store';
import type { Money } from '@/core/types';
import { Button, inputClass } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { ProductSelect } from './ProductSelect';

interface Props {
  /** 預設日期 */
  date: string;
  /** 在產品裡記帳時固定是這個產品，不用再選 */
  productId?: string;
}

/** 記一筆收入或支出。記完保留種類、日期與產品，方便連續記好幾筆 */
export function EntryForm({ date: initialDate, productId: fixed }: Props) {
  const id = useId();
  const [kind, setKind] = useState<Money['kind']>('income');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(initialDate);
  const [productId, setProductId] = useState<string | null>(fixed ?? null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = parseAmount(amount);
    setSaved('');
    if (value === null || value <= 0) return setError('請輸入金額，例如 1200。');
    if (!date) return setError('請選擇日期。');
    setError('');
    setAmount('');
    setNote('');
    try {
      await useMoney.getState().add({ kind, amount: value, date, productId, note: note.trim() });
      setSaved(`已記下 ${date.replaceAll('-', '/')} ${moneyKindLabel(kind)} ${formatMoney(value)}`);
    } catch (err) {
      setAmount((now) => now || amount);
      setNote((now) => now || note);
      setError((err as Error).message);
    }
  };

  return (
    <form onSubmit={submit}>
      <Segmented label="種類" options={MONEY_KINDS} value={kind} onChange={setKind} />
      <div className="mt-1 grid grid-cols-2 gap-3">
        <label className="block min-w-0 text-sm">
          金額（台幣）
          <input inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} aria-describedby={`${id}-hint`} className={`mt-2 tabular-nums ${inputClass}`} />
        </label>
        <label className="block min-w-0 text-sm">
          日期
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`mt-2 min-w-0 appearance-none ${inputClass}`} />
        </label>
        {fixed === undefined && <ProductSelect value={productId} onChange={setProductId} />}
        <label className={`block min-w-0 text-sm ${fixed === undefined ? '' : 'col-span-2'}`}>
          說明（選填）
          <input autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} className={`mt-2 ${inputClass}`} />
        </label>
      </div>
      <p id={`${id}-hint`} className="mt-2 text-sm text-muted">
        {kind === 'income' ? '填扣掉手續費後，實際入帳的金額。可以一筆記一個月的總額。' : '例如工具訂閱、素材或廣告。'}
      </p>
      <Button type="submit" variant="primary" className="mt-3">記下{moneyKindLabel(kind)}</Button>
      <p role="status" className="mt-2 text-sm text-muted empty:hidden">{saved}</p>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </form>
  );
}
