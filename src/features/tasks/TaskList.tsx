import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors,
  type Announcements, type DragEndEvent, type Modifier,
} from '@dnd-kit/core';
import {
  arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { reorderTasks, setTaskDone, setTaskStatus } from '@/core/services/tasks';
import { useAttachments, useProjects } from '@/core/store';
import type { Task } from '@/core/types';
import { showToast } from '@/ui/toast';
import { TaskMeta } from './TaskMeta';

const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

interface Props {
  tasks: Task[];
  /** 只有自訂順序時可以拖曳 */
  sortable: boolean;
  onOpen: (id: string) => void;
}

export function TaskList({ tasks, sortable, onOpen }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = tasks.map((t) => t.id);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const next = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
    reorderTasks(next).catch((e: Error) => showToast(e.message));
  };

  // 螢幕閱讀器的操作提示
  const title = (id: string | number) => tasks.find((t) => t.id === id)?.title ?? '';
  const position = (id: string | number) => `第 ${ids.indexOf(String(id)) + 1} 項，共 ${ids.length} 項`;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `已拿起「${title(active.id)}」，${position(active.id)}。`,
    onDragOver: ({ over }) => (over ? `移到${position(over.id)}。` : undefined),
    onDragEnd: ({ active, over }) => `「${title(active.id)}」已放在${position((over ?? active).id)}。`,
    onDragCancel: ({ active }) => `已取消，「${title(active.id)}」回到原位。`,
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[verticalOnly]}
      onDragEnd={onDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: '按空白鍵拿起，用上下方向鍵移動，再按空白鍵放下，按 Esc 取消。' },
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy} disabled={!sortable}>
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {tasks.map((task) => (
            <TaskRow key={task.id} task={task} sortable={sortable} onOpen={() => onOpen(task.id)} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function TaskRow({ task, sortable, onOpen }: { task: Task; sortable: boolean; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: task.id });
  const projectTitle = useProjects((s) => s.items.find((p) => p.id === task.projectId)?.title);
  const imageCount = useAttachments((s) => s.items.filter((a) => a.ownerId === task.id).length);
  const done = task.status === 'done';

  const toggle = async () => {
    try {
      await setTaskDone(task.id, !done);
      if (!done) showToast(`已完成「${task.title}」`, { label: '復原', run: () => setTaskStatus(task.id, task.status) });
    } catch (e) {
      showToast((e as Error).message);
    }
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`flex items-start ${isDragging ? 'relative z-10 bg-raised shadow-lg' : 'bg-surface'}`}
    >
      {sortable && (
        <button
          ref={setActivatorNodeRef}
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`調整「${task.title}」的順序`}
          className="flex h-12 w-9 shrink-0 cursor-grab touch-none items-center justify-center text-muted hover:text-text active:cursor-grabbing"
        >
          <GripVertical size={18} aria-hidden />
        </button>
      )}
      <label className={`flex h-12 w-10 shrink-0 cursor-pointer items-center justify-center ${sortable ? '' : 'ml-2'}`}>
        <input
          type="checkbox"
          checked={done}
          onChange={toggle}
          aria-label={`完成「${task.title}」`}
          className="size-5 accent-accent"
        />
      </label>
      <button type="button" onClick={onOpen} className="min-h-12 min-w-0 flex-1 py-3 pr-4 pl-1 text-left">
        <span className={`block break-words ${done ? 'text-muted line-through' : ''}`}>{task.title}</span>
        <TaskMeta task={task} projectTitle={projectTitle} imageCount={imageCount} />
      </button>
    </li>
  );
}
