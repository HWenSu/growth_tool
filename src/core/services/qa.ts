import { useQa } from '@/core/store';
import type { Qa } from '@/core/types';
import { htmlToText } from '@/core/utils/text';

/** 有沒有解法直接看內容，不另外存狀態，寫了就算已解答 */
export const isAnswered = (qa: Qa) => htmlToText(qa.answerHtml) !== '';

/** 只比對文字，忽略空白、大小寫與句尾的問號 */
const compareKey = (question: string) => question.replace(/\s/g, '').replace(/[?？]+$/, '').toLowerCase();

type NewQa = { question: string } & Partial<Pick<Qa, 'answerHtml' | 'links' | 'tagIds'>>;

export async function addQa(input: NewQa): Promise<Qa> {
  const question = input.question.trim();
  const same = useQa.getState().items.find((q) => compareKey(q.question) === compareKey(question));
  if (same) throw new Error(`之前記過「${same.question}」，${isAnswered(same) ? '而且已經有解法' : '還沒有解法'}。`);
  return useQa.getState().add({ ...input, question });
}
