import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { addDesignTemplate, addTemplate, describeTemplate } from '@/core/services/templates';
import { useTemplates } from '@/core/store';
import { Button } from '@/ui/Button';
import { Drawer } from '@/ui/Drawer';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { TagLabels } from '@/ui/TagLabels';
import { showToast } from '@/ui/toast';
import { useOpenItem } from '@/ui/useOpenItem';
import { TemplateEditor } from './TemplateEditor';
import { UseTemplate } from './UseTemplate';

/** 專案範本：常用流程存起來，開新專案時一次帶入里程碑與待辦 */
export function TemplatesPage() {
  const templates = useTemplates((s) => s.items);
  const { openId, open, close } = useOpenItem();
  /** 剛建立的空白範本直接進入編輯 */
  const [editing, setEditing] = useState(false);
  const opened = templates.find((t) => t.id === openId);
  const show = (id: string, edit: boolean) => {
    setEditing(edit);
    open(id);
  };
  const newestFirst = [...templates].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="max-w-2xl">
      <Link to="/projects" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm text-accent">
        <ArrowLeft size={16} aria-hidden />
        全部專案
      </Link>
      <h1 className="text-2xl font-semibold">專案範本</h1>
      <p className="mt-1 text-sm text-muted">做過的專案也能存成範本：打開專案，選「存成範本」。</p>
      <div className="mt-6">
        <QuickAddForm label="新範本名稱" onAdd={async (title) => show((await addTemplate(title)).id, true)} />
      </div>
      {newestFirst.length === 0 ? (
        <div className="mt-8">
          <p className="text-muted">還沒有範本。可以從設計案流程開始，再改成自己的做法。</p>
          <Button
            className="mt-3"
            onClick={() => addDesignTemplate().then((t) => show(t.id, false), (e: Error) => showToast(e.message))}
          >
            加入設計案範本
          </Button>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
          {newestFirst.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => show(t.id, false)} className="block min-h-12 w-full px-4 py-3 text-left">
                <span className="block break-words">{t.title}</span>
                <span className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted">
                  <span>{describeTemplate(t)}</span>
                  <TagLabels tagIds={t.tagIds} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {opened && (
        <Drawer title={editing ? '編輯範本' : '從範本建立專案'} onClose={close}>
          {editing ? (
            <TemplateEditor key={opened.id} template={opened} onBack={() => setEditing(false)} onDone={close} />
          ) : (
            <UseTemplate key={opened.id} template={opened} onEdit={() => setEditing(true)} />
          )}
        </Drawer>
      )}
    </div>
  );
}
