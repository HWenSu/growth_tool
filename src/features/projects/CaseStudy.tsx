import { useEffect, useRef, useState, type ClipboardEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { imagesOf, packCase } from '@/core/services/caseImages';
import { CASE_FIELDS, draftCase, findCase, mergeCase, saveCase, toMarkdown, type CaseField } from '@/core/services/caseStudies';
import { useAttachments, useCaseStudies, useFocusSessions, useTasks } from '@/core/store';
import type { Project } from '@/core/types';
import { downloadBlob, downloadText } from '@/core/utils/download';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button } from '@/ui/Button';
import { addFiles, CaseImages } from './CaseImages';

/** 把專案整理成作品集案例。沒有改過的段落會跟著專案更新 */
export function CaseStudy({ project, onBack }: { project: Project; onBack: () => void }) {
  const saved = findCase(useCaseStudies((s) => s.items), project.id);
  const draft = draftCase(project, useTasks((s) => s.items), useFocusSessions((s) => s.items));
  const content = mergeCase(draft, saved);
  const images = imagesOf(useAttachments((s) => s.items), project.id);
  const [resets, setResets] = useState(0);
  const [message, setMessage] = useState('');
  const top = useRef<HTMLDivElement>(null);
  // 要用大括號：新版瀏覽器的捲動會回傳 Promise，不能當成 effect 的清理函式
  useEffect(() => {
    top.current?.scrollIntoView?.({ block: 'start' });
  }, []);

  const markdown = () => toMarkdown(project.title, content);
  const copy = () =>
    navigator.clipboard.writeText(markdown()).then(
      () => setMessage(images.length > 0 ? '已複製文字。圖片請用「下載檔案」' : '已複製，可以貼到 Notion 或其他編輯器'),
      () => setMessage('瀏覽器不允許複製，請改用下載。'),
    );
  const download = async () => {
    const name = project.title.replace(/[\\/:*?"<>|]/g, ' ').trim() || '案例';
    if (images.length === 0) return downloadText(markdown(), `${name}.md`);
    try {
      const { zip, missing } = await packCase(project.title, content, images, name);
      downloadBlob(zip, `${name}.zip`);
      setMessage(missing > 0 ? `已下載。有 ${missing} 張圖片在這台裝置讀不到，沒有放進去。` : '已下載壓縮檔，裡面有文件和圖片');
    } catch (e) {
      setMessage((e as Error).message);
    }
  };
  /** 在案例任何地方貼上截圖，都會加到圖片 */
  const onPaste = async (e: ClipboardEvent) => {
    const files = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
    if (files.length === 0 || e.clipboardData.getData('text/plain')) return;
    e.preventDefault();
    setMessage((await addFiles(project.id, files)) || '已加入圖片');
  };
  const reset = (field: CaseField) =>
    saveCase(project.id, field, null).then(() => setResets(resets + 1), (e: Error) => setMessage(e.message));

  return (
    <div ref={top} className="space-y-6" onPaste={onPaste}>
      <div>
        <button type="button" onClick={onBack} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm text-accent">
          <ArrowLeft size={16} aria-hidden />
          回到專案
        </button>
        <h3 className="text-xl font-semibold break-words">{project.title}</h3>
        <p className="mt-1 text-sm text-muted">已先帶入專案的備註、里程碑和時數，直接修改即可，不會影響專案本身。</p>
      </div>
      <CaseImages projectId={project.id} />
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
          <Button onClick={() => void download()}>下載檔案</Button>
        </div>
        <p role="status" className="mt-2 text-sm text-muted">{message}</p>
      </div>
    </div>
  );
}
