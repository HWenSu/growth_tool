import { useProducts } from '@/core/store';
import { inputClass } from '@/ui/Button';

interface Props {
  label?: string;
  value: string | null;
  onChange: (productId: string | null) => void;
}

export function ProductSelect({ label = '產品', value, onChange }: Props) {
  const products = useProducts((s) => s.items);
  const known = products.some((p) => p.id === value);
  return (
    <label className="block min-w-0 text-sm">
      {label}
      <select value={known ? value! : ''} onChange={(e) => onChange(e.target.value || null)} className={`mt-2 ${inputClass}`}>
        <option value="">不指定</option>
        {products.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
      </select>
    </label>
  );
}
