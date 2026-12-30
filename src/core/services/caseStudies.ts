import { useCaseStudies } from '@/core/store';
import type { CaseStudy, FocusSession, Project, Task } from '@/core/types';
import { toDateKey } from '@/core/utils/date';
import { htmlToText } from '@/core/utils/text';
import { formatDuration, totalSeconds } from './focus';

export type CaseField = 'background' | 'role' | 'process' | 'outcome' | 'reflection';
/** 圖片可以放的位置：封面或任何一段 */
export type CaseSection = CaseField | 'cover';
export type CaseContent = Record<CaseField, string>;

/** auto：沒有改過時，內容會跟著專案更新 */
export const CASE_FIELDS: { field: CaseField; label: string; auto: boolean }[] = [
  { field: 'background', label: '背景與問題', auto: true },
  { field: 'role', label: '我的角色', auto: false },
  { field: 'process', label: '過程', auto: true },
  { field: 'outcome', label: '成果', auto: true },
  { field: 'reflection', label: '反思', auto: false },
];

const dayOf = (iso: string) => toDateKey(new Date(iso));
const slash = (date: string) => date.replaceAll('-', '/');
const TASK_LIMIT = 12;

/** 從專案的備註、里程碑、待辦與專注紀錄整理出草稿 */
export function draftCase(project: Project, allTasks: Task[], allSessions: FocusSession[]): CaseContent {
  const tasks = allTasks
    .filter((t) => t.projectId === project.id && t.status === 'done' && t.completedAt)
    .sort((a, b) => a.completedAt!.localeCompare(b.completedAt!));
  const sessions = allSessions.filter((s) => s.projectId === project.id);
  const milestones = project.milestones
    .filter((m) => m.done)
    .sort((a, b) => (a.doneOn ?? '9999').localeCompare(b.doneOn ?? '9999'));

  const steps = milestones.map((m) => `- ${m.doneOn ? `${slash(m.doneOn)} ` : ''}${m.title}`);
  const work = tasks.slice(0, TASK_LIMIT).map((t) => `- ${t.title}`);
  if (tasks.length > TASK_LIMIT) work.push(`- 其他 ${tasks.length - TASK_LIMIT} 項工作`);

  const dates = [
    ...tasks.map((t) => dayOf(t.completedAt!)), ...sessions.map((s) => dayOf(s.startedAt)),
    ...milestones.flatMap((m) => (m.doneOn ? [m.doneOn] : [])),
  ].sort();
  const seconds = totalSeconds(sessions);
  const facts = [
    dates.length > 0 && `- 期間：${slash(dates[0]!)} – ${slash(dates.at(-1)!)}`,
    seconds > 0 && `- 投入時間：${formatDuration(seconds)}`,
    milestones.length > 0 && `- 達成 ${milestones.length} 個里程碑`,
    tasks.length > 0 && `- 完成 ${tasks.length} 項工作`,
  ].filter(Boolean);

  return {
    background: htmlToText(project.noteHtml),
    role: '',
    process: [steps.join('\n'), work.length > 0 && `主要工作：\n${work.join('\n')}`].filter(Boolean).join('\n\n'),
    outcome: facts.join('\n'),
    reflection: '',
  };
}

export const findCase = (cases: CaseStudy[], projectId: string) => cases.find((c) => c.projectId === projectId);

export const mergeCase = (draft: CaseContent, saved: CaseStudy | undefined): CaseContent =>
  Object.fromEntries(CASE_FIELDS.map(({ field }) => [field, saved?.[field] ?? draft[field]])) as CaseContent;

/** null 代表改回自動整理的內容 */
export async function saveCase(projectId: string, field: CaseField, text: string | null): Promise<void> {
  const { items, add, update } = useCaseStudies.getState();
  const existing = findCase(items, projectId);
  if (existing) await update(existing.id, { [field]: text });
  else await add({ projectId, [field]: text }, `case_${projectId}`);
}

/** path 是圖片在壓縮檔裡的位置 */
export interface PlacedImage {
  section: CaseSection;
  caption: string;
  path: string;
}

const imageLine = ({ caption, path }: PlacedImage) => `![${caption.replace(/[\\[\]]/g, '\\$&')}](${path})`;

export const toMarkdown = (title: string, content: CaseContent, images: PlacedImage[] = []): string => {
  const linesOf = (section: CaseSection) => images.filter((i) => i.section === section).map(imageLine);
  return (
    [
      `# ${title}`,
      ...linesOf('cover'),
      ...CASE_FIELDS.flatMap(({ field, label }) => {
        const parts = [content[field].trim(), ...linesOf(field)].filter(Boolean);
        return parts.length > 0 ? [`## ${label}`, ...parts] : [];
      }),
    ].join('\n\n') + '\n'
  );
};
