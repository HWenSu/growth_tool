import { useNavigate, useSearchParams } from 'react-router';
import { isPeriodKey } from '@/core/services/review';
import { useMoney, useProducts } from '@/core/store';
import { Drawer } from '@/ui/Drawer';
import { Segmented } from '@/ui/Segmented';
import { useOpenItem } from '@/ui/useOpenItem';
import { useToday } from '@/ui/useToday';
import { MoneyDetail } from './MoneyDetail';
import { MoneyView } from './MoneyView';
import { ProductDetail } from './ProductDetail';
import { ProductList } from './ProductList';

const VIEWS = [{ value: 'products' as const, label: '產品' }, { value: 'money' as const, label: '收支' }];

/** 收支看哪一段期間記在網址：?view=money&period=2026-12 或 period=2026 */
export function ProductsPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const today = useToday();
  const { openId, open, close } = useOpenItem();
  const product = useProducts((s) => s.items).find((p) => p.id === openId);
  const entry = useMoney((s) => s.items).find((m) => m.id === openId);
  const view = params.get('view') === 'money' ? 'money' : 'products';
  const period = params.get('period') ?? '';
  const periodKey = isPeriodKey('month', period) || isPeriodKey('year', period) ? period : today.slice(0, 7);

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">產品與收入</h1>
      <div className="mt-4">
        <Segmented
          label="檢視"
          options={VIEWS}
          value={view}
          onChange={(next) => void navigate(next === 'money' ? '/products?view=money' : '/products', { replace: true })}
        />
      </div>
      {view === 'money' ? <MoneyView periodKey={periodKey} today={today} onOpen={open} /> : <ProductList onOpen={open} />}
      {product && (
        <Drawer title="產品" onClose={close}>
          <ProductDetail key={product.id} product={product} onDone={close} />
        </Drawer>
      )}
      {entry && (
        <Drawer title="收支紀錄" onClose={close}>
          <MoneyDetail key={entry.id} entry={entry} onDone={close} />
        </Drawer>
      )}
    </div>
  );
}
