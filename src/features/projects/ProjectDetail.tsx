import { lazy, Suspense, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useConvertedFrom } from '@/core/services/links';
import { PROJECT_STATUSES } from '@/core/services/projects';
import { saveAsTemplate } from '@/core/services/templates';
import { useProducts, useProjects, useTasks } from '@/core/store';
import type { Project } from '@/core/types';
import { AutoSaveText } from '@/ui/AutoSaveText';
import { Button, inputClass } from '@/ui/Button';
import { LinkedItems } from '@/ui/LinkedItems';
import { StartFocusButton } from '@/ui/StartFocusButton';
import { RelatedItems } from '@/ui/RelatedItems';
import { TagField } from '@/ui/TagPicker';
import { SubTasks } from '@/ui/task/SubTasks';
import { showToast } from '@/ui/toast';
import { CaseStudy } from './CaseStudy';
import { Milestones } from './Milestones';
import { ProjectTime } from './ProjectTime';

// 編輯器檔案較大，打開專案時才載入
const RichText = lazy(() => import('@/ui/RichText').then((m) => ({ default: m.RichText })));

export function ProjectDetail({ project, onDone }: { project: Project; onDone: () => void }) {
  const [error, setError] = useState('');
  const [showCase, setShowCase] = useState(false);
  const tasks = useTasks((s) => s.items).filter((t) => t.projectId === project.id);
  const product = useProducts((s) => s.items).find((p) => p.projectIds.includes(project.id));
  const source = useConvertedFrom('project', project.id);
  const { update, remove, restore } = useProjects.getState();
  const report = (e: Error) => setError(e.message);

  const navigate = useNavigate();
  const saveTemplate = async () => {
    try {
      const template = await saveAsTemplate(project);
      onDone();
      showToast(`已存成範本「${template.title}」`, {
        label: '查看',
        run: async () => void (await navigate(`/projects/templates?open=${template.id}`)),
      });
    } catch (e) {
      report(e as Error);
    }
  };

  const removeProject = async () => {
    try {
      await remove(project.id);
      onDone();
      // 待辦仍記得原本的專案，所以復原後會自動歸位
      showToast(`已刪除「${project.title}」`, { label: '復原', run: () => restore(project.id) });
    } catch (e) {
      report(e as Error);
    }
  };

  if (showCase) return <CaseStudy project={project} onBack={() => setShowCase(false)} />;

  return (
    <div className="space-y-6">
      <AutoSaveText label="名稱" value={project.title} onSave={(title) => update(project.id, { title })} />
      <label className="block text-sm">
        狀態
        <select
          value={project.status}
          onChange={(e) => update(project.id, { status: e.target.value as Project['status'] }).catch(report)}
          className={`mt-2 ${inputClass}`}
        >
          {PROJECT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      </label>
      {project.status !== 'done' && <StartFocusButton target={{ taskId: null, projectId: project.id }} />}
      <Milestones items={project.milestones} onSave={(milestones) => update(project.id, { milestones })} />
      <SubTasks tasks={tasks} defaults={{ projectId: project.id }} />
      <ProjectTime projectId={project.id} tasks={tasks} />
      <Suspense fallback={<div className="h-48 text-sm text-muted">備註載入中…</div>}>
        <RichText label="備註" value={project.noteHtml} onSave={(noteHtml) => update(project.id, { noteHtml })} />
      </Suspense>
      <TagField value={project.tagIds} onChange={(tagIds) => update(project.id, { tagIds }).catch(report)} />
      {product && (
        <section>
          <h3 className="text-sm">所屬產品</h3>
          <Link to={`/products?open=${product.id}`} state={{ canGoBack: true }} className="flex min-h-11 items-center break-words text-accent">{product.title}</Link>
        </section>
      )}
      <LinkedItems title="來自" items={source} />
      <section>
        <h3 className="text-sm">作品集</h3>
        <p className="mt-1 text-sm text-muted">用這個專案的紀錄，整理出背景、過程與成果的案例草稿。</p>
        <Button className="mt-2" onClick={() => setShowCase(true)}>整理成案例</Button>
      </section>
      <section>
        <h3 className="text-sm">範本</h3>
        <p className="mt-1 text-sm text-muted">把里程碑、待辦和時程存起來，下次開類似的專案直接帶入。</p>
        <Button className="mt-2" onClick={saveTemplate}>存成範本</Button>
      </section>
      <RelatedItems item={project} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div>
        <Button variant="danger" className="-ml-4" onClick={removeProject}>
          刪除專案
        </Button>
        <p className="text-sm text-muted">刪除專案不會刪除裡面的待辦。</p>
      </div>
    </div>
  );
}
