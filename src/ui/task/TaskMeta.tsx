import { Image, Link2, NotebookText, Repeat } from 'lucide-react';
import { formatDuration } from '@/core/services/focus';
import { findRepeat } from '@/core/services/repeat';
import { useAttachments, useProjects } from '@/core/store';
import type { Task } from '@/core/types';
import { describeDue } from '@/core/utils/date';
import { TagLabels } from '@/ui/TagLabels';

const DUE_COLORS = { overdue: 'text-danger', today: 'text-warning', later: '' };
const PRIORITY = {
  high: { label: '高優先', className: 'text-danger' },
  medium: { label: '中優先', className: 'text-warning' },
  low: { label: '低優先', className: '' },
};

/** 待辦標題下方的一行資訊，只顯示有填的項目 */
export function TaskMeta({ task }: { task: Task }) {
  const projectTitle = useProjects((s) => s.items.find((p) => p.id === task.projectId)?.title);
  const imageCount = useAttachments((s) => s.items.filter((a) => a.ownerId === task.id).length);
  // 完成後就不再用顏色催促
  const due = task.dueDate ? describeDue(task.dueDate) : null;
  const open = task.status !== 'done';
  const priority = task.priority === 'none' ? null : PRIORITY[task.priority];
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted empty:hidden">
      {task.status === 'doing' && <span className="text-accent">進行中</span>}
      {due && open && <span className={DUE_COLORS[due.state]}>{due.label}</span>}
      {task.repeat && open && (
        <span className="inline-flex items-center gap-1"><Repeat size={14} aria-hidden />{findRepeat(task.repeat)?.label ?? '重複'}</span>
      )}
      {priority && open && <span className={priority.className}>{priority.label}</span>}
      {task.estimateMinutes && open && <span>預估 {formatDuration(task.estimateMinutes * 60)}</span>}
      {projectTitle && <span className="min-w-0 truncate">{projectTitle}</span>}
      <TagLabels tagIds={task.tagIds} />
      {task.noteHtml && <NotebookText size={14} role="img" aria-label="有備註" />}
      {task.links.length > 0 && <Link2 size={14} role="img" aria-label={`${task.links.length} 個連結`} />}
      {imageCount > 0 && <Image size={14} role="img" aria-label={`${imageCount} 張圖片`} />}
    </span>
  );
}
