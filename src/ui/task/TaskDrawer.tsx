import { useTasks } from '@/core/store';
import { Drawer } from '@/ui/Drawer';
import { TaskDetail } from './TaskDetail';

/** 依網址上的 ID 開啟待辦詳情；ID 不是待辦時不顯示任何東西 */
export function TaskDrawer({ openId, onClose }: { openId: string | null; onClose: () => void }) {
  const task = useTasks((s) => s.items.find((t) => t.id === openId));
  if (!task) return null;
  return (
    <Drawer title="待辦" onClose={onClose}>
      <TaskDetail key={task.id} task={task} onDone={onClose} />
    </Drawer>
  );
}
