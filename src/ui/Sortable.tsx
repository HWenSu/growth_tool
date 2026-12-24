import { createContext, use, type ReactNode } from 'react';
import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors,
  type Announcements, type DragEndEvent, type Modifier,
} from '@dnd-kit/core';
import {
  arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { showToast } from './toast';

/** 只能上下移動，而且不會拖出清單 */
const withinList: Modifier = ({ transform, draggingNodeRect: item, containerNodeRect: list }) => ({
  ...transform,
  x: 0,
  y: item && list ? Math.min(Math.max(transform.y, list.top - item.top), list.bottom - item.bottom) : transform.y,
});

interface SortableProps {
  /** 畫面上目前的順序 */
  ids: string[];
  titleOf: (id: string) => string;
  /** 新的順序，以及被移動的那一項 */
  onReorder: (ids: string[], movedId: string) => Promise<void>;
  disabled?: boolean;
  children: ReactNode;
}

/** 可以拖曳排序的清單：滑鼠、觸控與鍵盤都能操作。每一項用 SortableItem，裡面放 DragHandle */
export function Sortable({ ids, titleOf, onReorder, disabled = false, children }: SortableProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const moved = String(active.id);
    onReorder(arrayMove(ids, ids.indexOf(moved), ids.indexOf(String(over.id))), moved).catch((e: Error) => showToast(e.message));
  };

  // 螢幕閱讀器的操作提示
  const title = (id: string | number) => titleOf(String(id));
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
      modifiers={[withinList]}
      onDragEnd={onDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: '按空白鍵拿起，用上下方向鍵移動，再按空白鍵放下，按 Esc 取消。' },
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy} disabled={disabled}>
        {children}
      </SortableContext>
    </DndContext>
  );
}

type Handle = Pick<ReturnType<typeof useSortable>, 'attributes' | 'listeners' | 'setActivatorNodeRef'>;
const HandleContext = createContext<Handle | null>(null);

interface ItemProps {
  id: string;
  as?: 'li' | 'tr';
  className?: string;
  children: ReactNode;
}

export function SortableItem({ id, as: Tag = 'li', className = '', children }: ItemProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <Tag
      ref={setNodeRef}
      data-row={id}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`${className} ${isDragging ? 'relative z-10 bg-raised shadow-lg' : 'bg-surface'}`}
    >
      <HandleContext value={{ attributes, listeners, setActivatorNodeRef }}>{children}</HandleContext>
    </Tag>
  );
}

/** 只有把手能拖曳，手機上滑動清單時才不會誤觸 */
export function DragHandle({ title, className = 'h-11' }: { title: string; className?: string }) {
  const handle = use(HandleContext)!;
  return (
    <button
      ref={handle.setActivatorNodeRef}
      type="button"
      {...handle.attributes}
      {...handle.listeners}
      aria-label={`調整「${title}」的順序`}
      className={`flex w-9 shrink-0 cursor-grab touch-none items-center justify-center text-muted hover:text-text active:cursor-grabbing ${className}`}
    >
      <GripVertical size={18} aria-hidden />
    </button>
  );
}
