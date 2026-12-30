import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { CASE_FIELDS, draftCase, findCase, mergeCase, saveCase, toMarkdown, type CaseField } from '@/core/services/caseStudies';
import { useCaseStudies, useFocusSessions, useTasks } from '@/core/store';
import type { Project } from '@/core/types';
import { downloadText } from '@/core/utils/download';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button } from '@/ui/Button';

/** 把專案整理成作品集案例。沒有改過的段落會跟著專案更新 */
export function CaseStudy({ project, onBack }: { project: Project; onBack: () => void }) {
  const saved = findCase(useCaseStudies((s) => s.items), project.id);
  const draft = draftCase(project, useTasks((s) => s.items), useFocusSessions((s) => s.items));
  const content = mergeCase(draft, saved);
  const [resets, setResets] = useState(0);
  const [message, setMessage] = useState('');
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => top.current?.scrollIntoView?.({ block: 'start' }), []);

  const markdown = () => toMarkdown(project.title, content);
  const copy = () =>
    navigator.clipboard.writeText(markdown()).then(
      () => setMessage('已複製，可以貼到 Notion 或其他編輯器'),
      () => setMessage('瀏覽器不允許複製，請改用下載。'),
    );
  const reset = (field: CaseField) =>
    saveCase(project.id, field, null).then(() => setResets(resets + 1), (e: Error) => setMessage(e.message));

  return (
    <div ref={top} className="space-y-6">
      <div>
        <button type="button" onClick={onBack} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm text-accent">
          <ArrowLeft size={16} aria-hidden />
          回到專案
        </button>
        <h3 className="text-xl font-semibold break-words">{project.title}</h3>
        <p className="mt-1 text-sm text-muted">已先帶入專案的備註、里程碑和時數，直接修改即可，不會影響專案本身。</p>
      </div>
      {CASE_FIELDS.map(({ field, label, auto }) => {
        const edited = auto && (saved?.[field] ?? null) !== null;
        return (
          <div key={field}>
            <AutoSaveText
              key={`${field}-${resets}`}
              label={label}
              multiline
              optional
              value={content[field]}
              onSave={(text) => saveCase(project.id, field, text)}
            />
            {edited && draft[field] !== content[field] && (
              <button type="button" onClick={() => void reset(field)} className="min-h-11 text-sm text-accent">
                重新帶入專案內容
              </button>
            )}
          </div>
        );
      })}
      <div>
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" onClick={() => void copy()}>複製 Markdown</Button>
          <Button onClick={() => downloadText(markdown(), `${project.title.replace(/[\\/:*?"<>|]/g, ' ').trim()}.md`)}>下載檔案</Button>
        </div>
        <p role="status" className="mt-2 text-sm text-muted">{message}</p>
      </div>
    </div>
  );
}
