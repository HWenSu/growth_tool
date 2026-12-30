import { useState, type FormEvent } from 'react';
import { format, parseISO } from 'date-fns';
import { Flag } from 'lucide-react';
import { useNavigate } from 'react-router';
import { createFromTemplate, dateOf, sortItems } from '@/core/services/templates';
import type { ProjectTemplate } from '@/core/types';
import { isoWeekday, WEEKDAY_NAMES } from '@/core/utils/date';
import { Button, inputClass } from '@/ui/Button';
import { DateField } from '@/ui/DateField';
import { showToast } from '@/ui/toast';
import { useToday } from '@/ui/useToday';

const short = (date: string) => `${format(parseISO(date), 'M/d')} 週${WEEKDAY_NAMES[isoWeekday(date) - 1]}`;

/** 填名稱與開始日，先看到每一項會落在哪一天，再建立 */
export function UseTemplate({ template, onEdit }: { template: ProjectTemplate; onEdit: () => void }) {
  const today = useToday();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [start, setStart] = useState<string | null>(today);
  const [skipWeekend, setSkipWeekend] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const items = sortItems(template.items);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('請輸入專案名稱。');
    if (!start) return setError('請選擇開始日。');
    setBusy(true);
    try {
      const undo = await createFromTemplate(template, { title: title.trim(), start, skipWeekend });
      void navigate('/projects', { replace: true });
      showToast(`已建立「${title.trim()}」`, { label: '復原', run: undo });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold break-words">{template.title}</h3>
        <button type="button" onClick={onEdit} className="min-h-11 text-sm text-accent">編輯範本</button>
      </div>
      <label className="block text-sm">
        專案名稱
        <input value={title} onChange={(e) => setTitle(e.target.value)} autoComplete="off" className={`mt-2 ${inputClass}`} />
      </label>
      <DateField label="開始日" value={start} onChange={setStart} />
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input type="checkbox" checked={skipWeekend} onChange={(e) => setSkipWeekend(e.target.checked)} className="size-5 accent-accent" />
        遇到週末順延到週一
      </label>
      {items.length === 0 ? (
        <p className="text-muted">這個範本還沒有內容，先編輯範本加入里程碑或待辦。</p>
      ) : (
        <section>
          <h4 className="text-sm">會建立這些內容</h4>
          <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
            {items.map((i) => {
              const date = start && dateOf(i.day, start, skipWeekend);
              return (
                <li key={i.id} className="flex items-start gap-3 px-3 py-2.5">
                  <span className="w-20 shrink-0 text-sm leading-6 text-muted tabular-nums">{date ? short(date) : '沒有日期'}</span>
                  <span className={`min-w-0 flex-1 break-words ${i.kind === 'milestone' ? 'font-semibold' : ''}`}>{i.title}</span>
                  {i.kind === 'milestone' && <Flag size={16} role="img" aria-label="里程碑" className="mt-1 shrink-0 text-warning" />}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button type="submit" variant="primary" disabled={busy || items.length === 0}>建立專案</Button>
    </form>
  );
}
