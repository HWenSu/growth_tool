import { changeText, readAllTexts, replaceAllTexts } from '@/core/repository/db';

/** 測試用：直接讀寫瀏覽器裡存的內容 */
export const readStored = async (name: string) => (await readAllTexts())[name];
export const writeStored = (name: string, text: string) => changeText(name, () => text);
export const dumpStored = readAllTexts;

/** 等還在寫的內容寫完 */
export async function settle() {
  await readAllTexts();
  while (Object.keys(localStorage).some((key) => key.startsWith('growth-os:pending:'))) await readAllTexts();
  await new Promise((resolve) => setTimeout(resolve));
}

export async function resetStorage(texts: Record<string, string> = {}) {
  await settle();
  localStorage.clear();
  await replaceAllTexts(texts);
}
