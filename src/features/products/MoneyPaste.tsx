import { useMemo, useState } from 'react';
import {
  formatMoney, guessMapping, importMoney, planPaste, readSheet, ROLES, type Mapping, type Role,
} from '@/core/services/money';
import { sumMoney } from '@/core/services/products';
import { useMoney, useProducts } from '@/core/store';
import { Button, inputClass } from '@/ui/Button';
import { showToast } from '@/ui/toast';
import { ProductSelect } from './ProductSelect';
import { Stats } from './Stats';

const LABELS: Record<Role, string> = { date: '日期', amount: '入帳金額', product: '產品', note: '說明' };

/** 從販售平台的報表整批貼上：先看會加入什麼，確認後才存 */
export function MoneyPaste({ onDone }: { onDone: () => void }) {
  const products = useProducts((s) => s.items);
  const money = useMoney((s) => s.items);
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<Partial<Mapping>>({});
  const [rateText, setRateText] = useState('');
  const [productId, setProductId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const sheet = useMemo(() => readSheet(text), [text]);
  const mapping: Mapping = { ...useMemo(() => guessMapping(sheet, products), [sheet, products]), ...chosen };
  const rate = rateText.trim() ? parseRate(rateText) : 1;
  const plan = planPaste(sheet, mapping, products, money, { rate: rate ?? 1, productId });
  const total = sumMoney(plan.drafts);
  const newProducts = [...new Set(plan.drafts.map((d) => d.newProduct).filter(Boolean))];
  const ready = rate !== null && plan.drafts.length > 0;

  const changeText = (next: string) => {
    setText(next);
    setChosen({});
    setError('');
  };

  const submit = async () => {
    setBusy(true);
    try {
      const undo = await importMoney(plan.drafts);
      onDone();
      showToast(`已加入 ${plan.drafts.length} 筆紀錄`, { label: '復原', run: undo });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <label className="block text-sm">
        貼上內容
        <span className="mt-1 block text-muted">從 Gumroad 等平台匯出報表，用試算表打開後，選取要的範圍並複製，再貼到這裡。</span>
        <textarea
          value={text}
          onChange={(e) => changeText(e.target.value)}
          // 瀏覽器把上千列貼進輸入框會卡住好幾秒，自己寫入就不會
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text/plain');
            if (!pasted) return;
            e.preventDefault();
            const { value, selectionStart, selectionEnd } = e.currentTarget;
            changeText(value.slice(0, selectionStart) + pasted + value.slice(selectionEnd));
          }}
          rows={5}
          wrap="off"
          className={`mt-2 min-h-32 py-2 ${inputClass}`}
        />
      </label>

      {sheet.rows.length > 0 && (
        <>
          <section>
            <h3 className="text-sm">每種內容在哪一欄</h3>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {ROLES.map((role) => (
                <label key={role} className="block min-w-0 text-sm text-muted">
                  {LABELS[role]}
                  <select
                    value={mapping[role] ?? ''}
                    onChange={(e) => setChosen({ ...chosen, [role]: e.target.value === '' ? null : Number(e.target.value) })}
                    className={`mt-1 text-text ${inputClass}`}
                  >
                    <option value="">沒有這一欄</option>
                    {sheet.header.map((name, i) => <option key={i} value={i}>{name || `第 ${i + 1} 欄`}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </section>
          {mapping.product === null && <ProductSelect label="全部記在哪個產品" value={productId} onChange={setProductId} />}
          <label className="block text-sm">
            匯率（金額已經是台幣就留空）
            <input inputMode="decimal" autoComplete="off" value={rateText} onChange={(e) => setRateText(e.target.value)} placeholder="例如 31.5" className={`mt-2 max-w-48 tabular-nums ${inputClass}`} />
            {rate === null && <span role="alert" className="mt-2 block text-danger">請輸入大於 0 的數字。</span>}
          </label>

          <section aria-label="確認內容" aria-live="polite">
            <h3 className="mb-2 text-sm">會加入 {plan.drafts.length} 筆</h3>
            {plan.drafts.length > 0 && <Stats items={[{ label: '收入', value: formatMoney(total.income) }, { label: '支出', value: formatMoney(total.expense) }]} />}
            <ul className="mt-3 space-y-2 text-sm text-muted empty:hidden">
              {newProducts.length > 0 && <li>會一起建立 {newProducts.length} 個產品：{newProducts.slice(0, 5).join('、')}{newProducts.length > 5 && '…'}</li>}
              {plan.duplicates > 0 && <li>{plan.duplicates} 筆和已有的紀錄相同，不會重複加入。</li>}
              {plan.unreadable.length > 0 && (
                <li className="text-warning">
                  有 {plan.unreadable.length} 列看不懂日期或金額，不會加入：第 {plan.unreadable.slice(0, 5).join('、')}{plan.unreadable.length > 5 && '…'} 列。日期請用 2026-12-30 這種年份在前的格式。
                </li>
              )}
            </ul>
          </section>
        </>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button variant="primary" disabled={busy || !ready} onClick={() => void submit()}>
        {plan.drafts.length > 0 ? `加入 ${plan.drafts.length} 筆` : '加入'}
      </Button>
    </div>
  );
}

/** 匯率的小數位數較多，不能像金額一樣四捨五入 */
function parseRate(text: string): number | null {
  const value = Number(text.normalize('NFKC').trim());
  return value > 0 ? value : null;
}
