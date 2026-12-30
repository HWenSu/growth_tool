import { strToU8, zipSync } from 'fflate';
import { attachImage } from '@/core/images';
import { fitLong } from '@/core/images/compress';
import { useAttachments } from '@/core/store';
import { loadImage } from '@/core/sync/images';
import type { Attachment, Task } from '@/core/types';
import { nextSortOrder, reorder } from '@/core/utils/order';
import { CASE_FIELDS, toMarkdown, type CaseContent, type CaseSection } from './caseStudies';

/** 作品集要放大看，保留比一般附件更大的尺寸；整頁長圖也看得清楚 */
const FIT = fitLong(1600, 8_000_000);

export const CASE_SECTIONS: { value: CaseSection; label: string }[] = [
  { value: 'cover', label: '封面' },
  ...CASE_FIELDS.map(({ field, label }) => ({ value: field, label })),
];

export const sectionOf = (image: Attachment): CaseSection =>
  CASE_SECTIONS.find((s) => s.value === image.section)?.value ?? 'process';

/** 專案本身沒有其他圖片，屬於專案的附件就是案例圖片 */
export const imagesOf = (attachments: Attachment[], projectId: string) =>
  attachments.filter((a) => a.ownerId === projectId).sort((a, b) => a.sortOrder - b.sortOrder);

/** 第一張當封面，之後的先放在過程 */
function placement(projectId: string) {
  const images = imagesOf(useAttachments.getState().items, projectId);
  return { section: images.some((i) => sectionOf(i) === 'cover') ? 'process' : 'cover', sortOrder: nextSortOrder(images) };
}

export const addCaseImage = (projectId: string, file: File) =>
  attachImage('project', projectId, file, () => placement(projectId), FIT);

/** 專案待辦裡的圖片，同一張只列一次 */
export function taskImagesOf(attachments: Attachment[], tasks: Task[]): Attachment[] {
  const ids = new Set(tasks.map((t) => t.id));
  const seen = new Set<string>();
  return attachments.filter((a) => ids.has(a.ownerId) && !seen.has(a.ref) && seen.add(a.ref));
}

/** 選用待辦的圖片：只多一筆紀錄，圖片檔案共用，不多佔空間 */
export const pickTaskImage = (projectId: string, { name, mimeType, storage, ref, width, height }: Attachment) =>
  useAttachments.getState().add({ ownerType: 'project', ownerId: projectId, name, mimeType, storage, ref, width, height, ...placement(projectId) });

export const reorderImages = (images: Attachment[], ids: string[]) =>
  useAttachments.getState().updateMany(reorder(images, ids));

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/svg+xml': 'svg' };

/** 文件與圖片包成一個壓縮檔。missing 是這台裝置讀不到、沒有放進去的張數 */
export async function packCase(title: string, content: CaseContent, images: Attachment[], fileName: string): Promise<{ zip: Blob; missing: number }> {
  const files: Record<string, Uint8Array> = {};
  const placed = [];
  for (const image of images) {
    const blob = image.storage === 'local' ? await loadImage(image.ref).catch(() => undefined) : undefined;
    if (!blob && image.storage === 'local') continue;
    let path = image.ref;
    if (blob) {
      path = `images/${String(placed.length + 1).padStart(2, '0')}.${EXTENSIONS[blob.type] ?? blob.type.split('/')[1]}`;
      files[path] = new Uint8Array(await blob.arrayBuffer());
    }
    placed.push({ section: sectionOf(image), caption: image.caption, path });
  }
  files[`${fileName}.md`] = strToU8(toMarkdown(title, content, placed));
  // 圖片本來就壓縮過，不再壓縮，比較快
  const zip = new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' });
  return { zip, missing: images.length - placed.length };
}
