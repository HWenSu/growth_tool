import { useState } from 'react';
import {
  closestCorners, DndContext, DragOverlay, KeyboardSensor, MouseSensor, pointerWithin, TouchSensor, useDroppable,
  useSensor, useSensors, type Announcements, type CollisionDetection, type DragEndEvent, type DragOverEvent,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { BOARD_STATUSES, moveProject, projectStatusLabel } from '@/core/services/projects';
import type { Project } from '@/core/types';
import { showToast } from '@/ui/toast';
import { ProjectMeta } from './ProjectCard';

type Status = Project['status'];
type Columns = Record<Status, string[]>;

const DONE_LIMIT = 8;

/**
 * 滑鼠與觸控：碰到卡片就插在那個位置；否則只看左右位置落在哪一欄。
 * 不看高低，因為卡片移走後欄位會變矮，滑鼠可能停在欄位下方。
 * 鍵盤沒有座標，找最近的。
 */
const collision: CollisionDetection = (args) => {
  const { pointerCoordinates: pointer, droppableContainers, droppableRects } = args;
  if (!pointer) return closestCorners(args);
  const isColumn = (id: string | number) => BOARD_STATUSES.some((s) => s.value === id);
  const card = pointerWithin(args).filter((hit) => !isColumn(hit.id));
  if (card.length > 0) return card;
  const column = droppableContainers.find(({ id }) => {
    const rect = droppableRects.get(id);
    return isColumn(id) && rect && pointer.x >= rect.left && pointer.x <= rect.right;
  });
  return column ? [{ id: column.id }] : [];
};

const group = (projects: Project[]): Columns =>
  Object.fromEntries(
    BOARD_STATUSES.map(({ value }) => [
      value,
      projects.filter((p) => p.status === value).sort((a, b) => a.sortOrder - b.sortOrder).map((p) => p.id),
    ]),
  ) as Columns;

interface Props {
  projects: Project[];
  progress: Map<string, { done: number; total: number }>;
  onOpen: (id: string) => void;
}

export function ProjectBoard({ projects, progress, onOpen }: Props) {
  /** 拖曳中的暫時排列，放開後才存檔 */
  const [draft, setDraft] = useState<Columns | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const columns = draft ?? group(projects);
  const byId = new Map(projects.map((p) => [p.id, p]));
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }), // 平板長按才拖曳，不影響捲動
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const columnOf = (id: string, from: Columns): Status | undefined =>
    BOARD_STATUSES.find(({ value }) => value === id || from[value].includes(id))?.value;

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const id = String(active.id);
    setDraft((current) => {
      const now = current ?? group(projects);
      const from = columnOf(id, now);
      const to = columnOf(String(over.id), now);
      if (!from || !to || from === to) return now;
      const at = now[to].indexOf(String(over.id));
      return {
        ...now,
        [from]: now[from].filter((x) => x !== id),
        [to]: now[to].toSpliced(at === -1 ? now[to].length : at, 0, id),
      };
    });
  };

  const reset = () => {
    setDraft(null);
    setActiveId(null);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id);
    const status = columnOf(id, columns);
    if (over && status) {
      const ids = columns[status];
      const target = ids.indexOf(String(over.id));
      const next = target === -1 ? ids : arrayMove(ids, ids.indexOf(id), target);
      moveProject(id, status, next).catch((e: Error) => showToast(e.message));
    }
    reset(); // store 已經先更新，畫面不會跳動
  };

  const title = (id: string | number) => byId.get(String(id))?.title ?? '';
  const place = (id: string | number) => {
    const status = columnOf(String(id), columns);
    return status ? projectStatusLabel(status) : '';
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `已拿起「${title(active.id)}」，目前在${place(active.id)}。`,
    onDragOver: ({ over }) => (over ? `移到${place(over.id)}。` : undefined),
    onDragEnd: ({ active }) => `「${title(active.id)}」已放在${place(active.id)}。`,
    onDragCancel: ({ active }) => `已取消，「${title(active.id)}」回到原位。`,
  };

  const active = activeId ? byId.get(activeId) : undefined;
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={({ active }) => setActiveId(String(active.id))}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={reset}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: '按空白鍵拿起，用方向鍵移動，再按空白鍵放下，按 Esc 取消。也可以打開專案直接更改狀態。' },
      }}
    >
      <div className="grid auto-cols-[minmax(11rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-4">
        {BOARD_STATUSES.map(({ value, label }) => (
          <Column key={value} status={value} label={label} ids={columns[value]}>
            {(ids) =>
              ids.flatMap((id) => {
                const project = byId.get(id);
                return project
                  ? [<Card key={id} project={project} progress={progress.get(id)} onOpen={() => onOpen(id)} />]
                  : [];
              })
            }
          </Column>
        ))}
      </div>
      <DragOverlay>
        {active && (
          <div className="rounded-lg border border-accent bg-raised p-3 shadow-lg">
            <span className="block break-words">{active.title}</span>
            <ProjectMeta project={active} progress={progress.get(active.id)} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

interface ColumnProps {
  status: Status;
  label: string;
  ids: string[];
  children: (ids: string[]) => React.ReactNode;
}

function Column({ status, label, ids, children }: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const [showAll, setShowAll] = useState(false);
  // 已完成的會越來越多，預設只列出前幾個
  const limited = status === 'done' && !showAll && ids.length > DONE_LIMIT;
  const shown = limited ? ids.slice(0, DONE_LIMIT) : ids;
  return (
    <section
      ref={setNodeRef}
      aria-label={label}
      className={`min-h-60 rounded-xl border p-2 ${isOver ? 'border-line-strong bg-surface' : 'border-line'}`}
    >
      <h2 className="flex justify-between px-1 pt-1 pb-2 text-sm">
        {label}
        <span className="text-muted tabular-nums">{ids.length}</span>
      </h2>
      <SortableContext items={shown} strategy={verticalListSortingStrategy}>
        <ul className="space-y-2">{children(shown)}</ul>
      </SortableContext>
      {limited && (
        <button type="button" onClick={() => setShowAll(true)} className="mt-1 min-h-11 px-1 text-sm text-accent">
          顯示全部 {ids.length} 個
        </button>
      )}
    </section>
  );
}

function Card({ project, progress, onOpen }: { project: Project; progress?: { done: number; total: number }; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: project.id });
  // 滑鼠與觸控可以抓整張卡片；鍵盤用右上角的把手，Enter 才能保留給「打開」
  const { onKeyDown, ...pointer } = listeners ?? {};
  return (
    <li
      ref={setNodeRef}
      {...pointer}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`group relative cursor-grab rounded-lg border border-line bg-surface hover:border-line-strong ${isDragging ? 'opacity-40' : ''}`}
    >
      <button type="button" onClick={onOpen} className="block w-full cursor-[inherit] p-3 text-left">
        <span className="block break-words">{project.title}</span>
        <ProjectMeta project={project} progress={progress} />
      </button>
      <button
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        onKeyDown={onKeyDown as React.KeyboardEventHandler | undefined}
        aria-label={`移動「${project.title}」`}
        className="absolute top-1 right-1 flex size-8 cursor-grab items-center justify-center rounded bg-surface text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
      >
        <GripVertical size={16} aria-hidden />
      </button>
    </li>
  );
}
