import { useState } from 'react';
import { addQuickTask, addTask } from '@/core/services/tasks';
import { findRepeat } from '@/core/services/repeat';
import type { Task } from '@/core/types';
import { describeDue } from '@/core/utils/date';
import { parseQuick } from '@/core/utils/quickParse';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { showToast } from '@/ui/toast';

interface Props {
  label: string;
  variant?: 'primary' | 'secondary';
  /** 所在頁面的預設值，例如今日頁預設今天到期 */
  defaults?: Partial<Pick<Task, 'dueDate' | 'plannedWeek' | 'projectId' | 'goalId'>>;
  onAdded?: () => void;
}

/** 新增待辦。會看懂「明天交報價 #工作」，並在送出前顯示看懂了什麼 */
export function TaskQuickAdd({ label, variant, defaults = {}, onAdded }: Props) {
  /** 看錯時可以關掉，換一句話就恢復 */
  const [literal, setLiteral] = useState('');

  const add = async (text: string) => {
    if (text === literal.trim()) await addTask({ ...defaults, title: text });
    else {
      const task = await addQuickTask(parseQuick(text), defaults);
      // 在今日頁新增別天的待辦時，不會出現在眼前的清單
      if (defaults.dueDate && task.dueDate !== defaults.dueDate) showToast(`已排在${describeDue(task.dueDate!).label}`);
    }
    setLiteral('');
    onAdded?.();
  };

  const hint = (text: string) => {
    const { dueDate, repeat, tags } = parseQuick(text);
    if (!text.trim() || (!dueDate && tags.length === 0)) return null;
    if (text === literal) return null;
    const parts = [
      dueDate && `截止日 ${describeDue(dueDate).label}`,
      repeat && findRepeat(repeat)?.label,
      ...tags.map((t) => `#${t}`),
    ].filter(Boolean);
    return (
      <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
        <span role="status">{parts.join('・')}</span>
        <button type="button" onClick={() => setLiteral(text)} className="min-h-11 text-accent">照原文新增</button>
      </p>
    );
  };

  return <QuickAddForm label={label} variant={variant} onAdd={add} hint={hint} />;
}
