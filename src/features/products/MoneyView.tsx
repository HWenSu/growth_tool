import { useState } from 'react';
import { ClipboardPaste } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { formatDuration } from '@/core/services/focus';
import { formatMoney, sortMoney } from '@/core/services/money';
import { sumMoney, useProductTotals } from '@/core/services/products';
import { describePeriod, inPeriod, shiftPeriod, slotsOf } from '@/core/services/review';
import { useMoney, useProducts } from '@/core/store';
import { shiftDay } from '@/core/utils/date';
import { BarChart } from '@/ui/BarChart';
import { Button } from '@/ui/Button';
import { Drawer } from '@/ui/Drawer';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { PeriodNav } from '@/ui/PeriodNav';
import { Segmented } from '@/ui/Segmented';
import { useShowMore } from '@/ui/useShowMore';
import { EntryForm } from './EntryForm';
import { EntryList } from './EntryList';
import { MoneyPaste } from './MoneyPaste';
import { Stats } from './Stats';

interface Props {
  /** 2026-12 或 2026 */
  periodKey: string;
  today: string;
  onOpen: (id: string) => void;
}

export function MoneyView({ periodKey, today, onOpen }: Props) {
  const [, setParams] = useSearchParams();
  const [pasting, setPasting] = useState(false);
  const all = useMoney((s) => s.items);
  const products = useProducts((s) => s.items);
  const isYear = periodKey.length === 4;
  const goTo = (period: string) => setParams({ view: 'money', period }, { replace: true });
  const titleOf = (id: string | null) => products.find((p) => p.id === id)?.title ?? '未指定產品';

  const entries = all.filter((m) => inPeriod(m.date, periodKey));
  const now = sumMoney(entries);
  const byProduct = useProductTotals(periodKey);
  const seconds = byProduct.reduce((sum, p) => sum + p.seconds, 0);
  const previous = shiftPeriod(periodKey, -1);
  const before = all.filter((m) => inPeriod(m.date, previous));
  const beforeNet = before.length > 0 ? `${isYear ? '前一年' : '前一個月'} ${formatMoney(sumMoney(before).net)}` : undefined;
  const ranked = byProduct
    .filter((p) => p.income > 0 || p.expense > 0 || p.seconds > 0)
    .sort((a, b) => b.net - a.net || b.seconds - a.seconds);

  const { filtered, filterKey, bar } = useListFilter(entries, [], (m) => [m.note, titleOf(m.productId), String(m.amount), formatMoney(m.amount)].join('\n'));
  const { visible, more } = useShowMore(sortMoney(filtered), `${periodKey} ${filterKey}`);

  const month = today.slice(0, 7);
  // 補記過去的月份時，預設用那個月的最後一天
  const defaultDate = isYear || periodKey === month ? today : shiftDay(`${shiftPeriod(periodKey, 1)}-01`, -1);

  return (
    <>
      <div className="mt-2">
        <Segmented
          label="期間"
          options={[{ value: 'month', label: '月' }, { value: 'year', label: '年' }]}
          value={isYear ? 'year' : 'month'}
          onChange={(next) => {
            if (next === 'year') goTo(periodKey.slice(0, 4));
            else if (isYear) goTo(month.startsWith(periodKey) ? month : `${periodKey}-01`);
          }}
        />
      </div>
      <PeriodNav
        title={describePeriod(periodKey)}
        subtitle={periodKey === month ? '本月' : periodKey === today.slice(0, 4) ? '今年' : ''}
        unit={isYear ? '年' : '月'}
        isCurrent={today.startsWith(periodKey)}
        onShift={(step) => goTo(shiftPeriod(periodKey, step))}
        onReset={() => goTo(today.slice(0, periodKey.length))}
      />

      <div className="mt-6">
        <Stats
          items={[
            { label: '淨利', value: formatMoney(now.net), note: beforeNet },
            { label: '投入時間', value: formatDuration(seconds) },
            { label: '收入', value: formatMoney(now.income) },
            { label: '支出', value: formatMoney(now.expense) },
          ]}
        />
      </div>

      {isYear && entries.length > 0 && <Monthly year={periodKey} current={month} onOpenMonth={goTo} />}

      {ranked.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">各產品淨利</h2>
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
            {ranked.map((p) => {
              const content = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words">{titleOf(p.productId)}</span>
                    {p.seconds > 0 && <span className="mt-0.5 block text-sm text-muted">投入 {formatDuration(p.seconds)}</span>}
                  </span>
                  <span className="shrink-0 tabular-nums">{formatMoney(p.net)}</span>
                </>
              );
              const className = 'flex min-h-12 w-full gap-3 px-4 py-3 text-left';
              return (
                <li key={p.productId}>
                  {p.productId ? <button type="button" onClick={() => onOpen(p.productId!)} className={className}>{content}</button> : <div className={className}>{content}</div>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h2 className="text-lg font-semibold">記一筆</h2>
        <div className="mt-2">
          <EntryForm key={defaultDate} date={defaultDate} />
        </div>
        <Button className="mt-3 inline-flex items-center gap-2" onClick={() => setPasting(true)}>
          <ClipboardPaste size={18} aria-hidden />
          從平台報表貼上
        </Button>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">紀錄</h2>
        {entries.length === 0 ? (
          <p className="mt-2 text-muted">這段期間還沒有紀錄。</p>
        ) : (
          <>
            <div className="mt-3">
              <FilterBar label="搜尋收支" {...bar} />
            </div>
            {visible.length > 0 ? <EntryList entries={visible} onOpen={onOpen} /> : <p className="mt-4 text-muted">沒有符合的紀錄。</p>}
            {more}
          </>
        )}
      </section>

      {pasting && (
        <Drawer title="從平台報表貼上" onClose={() => setPasting(false)}>
          <MoneyPaste onDone={() => setPasting(false)} />
        </Drawer>
      )}
    </>
  );
}

/** 圖只畫收入；淨利可能是負的，放在下方的表格 */
function Monthly({ year, current, onOpenMonth }: { year: string; current: string; onOpenMonth: (month: string) => void }) {
  const all = useMoney((s) => s.items);
  const rows = slotsOf(year).map((slot) => {
    const entries = all.filter((m) => inPeriod(m.date, slot.key));
    return { ...slot, count: entries.length, ...sumMoney(entries) };
  });
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">每月收入</h2>
      {rows.some((r) => r.income > 0) && <BarChart label="每月收入" bars={rows.map((r) => ({ ...r, value: r.income }))} format={formatMoney} current={current} />}
      <table className="mt-2 w-full text-sm tabular-nums">
        <caption className="pb-1 text-right text-muted">單位：台幣</caption>
        <thead>
          <tr className="border-b border-line text-muted">
            <th scope="col" className="py-2 text-left font-normal">月份</th>
            <th scope="col" className="py-2 text-right font-normal">收入</th>
            <th scope="col" className="py-2 text-right font-normal">支出</th>
            <th scope="col" className="py-2 text-right font-normal">淨利</th>
          </tr>
        </thead>
        <tbody>
          {rows.filter((r) => r.count > 0).map((r) => (
            <tr key={r.key} className="border-b border-line">
              <th scope="row" className="text-left font-normal">
                <button type="button" onClick={() => onOpenMonth(r.key)} className="min-h-11 pr-3 whitespace-nowrap text-accent">{r.name}</button>
              </th>
              {[r.income, r.expense, r.net].map((v, i) => <td key={i} className="py-2 pl-2 text-right">{v.toLocaleString('en-US')}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
