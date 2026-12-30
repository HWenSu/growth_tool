import { useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { addItem, changeItems, sortItems, type TemplateItem } from '@/core/services/templates';
import { useTemplates } from '@/core/store';
import type { ProjectTemplate } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button } from '@/ui/Button';
import { InlineUndo } from '@/ui/InlineUndo';
import { NumberField } from '@/ui/NumberField';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { TagField } from '@/ui/TagPicker';
import { showToast } from '@/ui/toast';

const KINDS = [
  { kind: 'milestone' as const, label: '里程碑', hint: '重要的節點，例如「線框定稿」' },
  { kind: 'task' as const, label: '待辦', hint: '每次都要做的事' },
];
const checkDay = (day: number | null) => (day !== null && (day < 1 || day > 3650) ? '請輸入 1 到 3650。' : '');

export function TemplateEditor({ template, onBack, onDone }: { template: ProjectTemplate; onBack: () => void; onDone: () => void }) {
  const [error, setError] = useState('');
  const [removed, setRemoved] = useState<TemplateItem | null>(null);
  // 順序在打開時決定，改天數時那一列才不會跳走；新增的排在最後
  const [order] = useState(() => sortItems(template.items).map((i) => i.id));
  const rank = (i: TemplateItem) => (order.includes(i.id) ? order.indexOf(i.id) : order.length);
  const items = [...template.items].sort((a, b) => rank(a) - rank(b));
  const { update, remove, restore } = useTemplates.getState();
  const report = (e: Error) => setError(e.message);

  const patch = async (id: string, change: Partial<TemplateItem>) =>
    changeItems(template.id, (all) => all.map((i) => (i.id === id ? { ...i, ...change } : i)));

  const removeTemplate = async () => {
    try {
      await remove(template.id);
      onDone();
      showToast(`已刪除範本「${template.title}」`, { label: '復原', run: () => restore(template.id) });
    } catch (e) {
      report(e as Error);
    }
  };

  return (
    <div className="space-y-6">
      <button type="button" onClick={onBack} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm text-accent">
        <ArrowLeft size={16} aria-hidden />
        用這個範本建立專案
      </button>
      <AutoSaveText label="範本名稱" value={template.title} onSave={(title) => update(template.id, { title })} />
      <p className="text-sm text-muted">「第幾天」從專案開始日算起，開始日是第 1 天。留空就不設日期。</p>
      {KINDS.map(({ kind, label, hint }) => {
        const shown = items.filter((i) => i.kind === kind);
        return (
          <section key={kind}>
            <h3 className="font-semibold">{label}</h3>
            {shown.length === 0 && <p className="mt-1 text-sm text-muted">{hint}</p>}
            <ul className="mt-2 space-y-3">
              {shown.map((i) => (
                <li key={i.id} className="flex items-start gap-2">
                  <div className="min-w-0 flex-1"><AutoSaveText label="名稱" value={i.title} onSave={(title) => patch(i.id, { title })} /></div>
                  <div className="w-16 shrink-0"><NumberField label="第幾天" value={i.day} check={checkDay} onSave={(day) => patch(i.id, { day })} /></div>
                  <button
                    type="button"
                    aria-label={`移除「${i.title}」`}
                    onClick={() => {
                      setRemoved(i);
                      changeItems(template.id, (all) => all.filter((x) => x.id !== i.id)).catch(report);
                    }}
                    className="mt-7 flex size-11 shrink-0 items-center justify-center text-muted hover:text-text"
                  >
                    <X size={16} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            {removed?.kind === kind && (
              <InlineUndo
                text={`已移除 ${removed.title}`}
                onUndo={() => {
                  changeItems(template.id, (all) => [...all, removed]).catch(report);
                  setRemoved(null);
                }}
              />
            )}
            <div className="mt-3">
              <QuickAddForm label={`新${label}`} variant="secondary" onAdd={(title) => addItem(template.id, kind, title)} />
            </div>
          </section>
        );
      })}
      <TagField value={template.tagIds} onChange={(tagIds) => update(template.id, { tagIds }).catch(report)} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div>
        <Button variant="danger" className="-ml-4" onClick={removeTemplate}>刪除範本</Button>
        <p className="text-sm text-muted">已經用它建立的專案不受影響。</p>
      </div>
    </div>
  );
}
