import { noteOn, saveDailyNote } from '@/core/services/dailyNotes';
import { useDailyNotes } from '@/core/store';
import { AutoSaveText } from './AutoSaveText';

/** 每日一行。使用時請加 key，換日期時才會重新載入內容 */
export function DayLine({ date, label }: { date: string; label: string }) {
  const note = noteOn(useDailyNotes((s) => s.items), date);
  return <AutoSaveText label={label} multiline compact optional value={note?.text ?? ''} onSave={(text) => saveDailyNote(date, text)} />;
}
