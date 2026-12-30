import { strFromU8, unzipSync } from 'fflate';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { findExpired } from '@/core/images/purge';
import { imagesOf, packCase, pickTaskImage, reorderImages, taskImagesOf } from '@/core/services/caseImages';
import { toMarkdown } from '@/core/services/caseStudies';
import { compareDone, describeRatio, logTime, remainingTime, spentByTask, suggestActual, summarize } from '@/core/services/estimates';
import { changeTasks } from '@/core/services/taskBatch';
import { addTask, setTaskDone } from '@/core/services/tasks';
import { createFromTemplate, saveAsTemplate } from '@/core/services/templates';
import { loadAll, useAttachments, useFocusSessions, useProjects, useTasks } from '@/core/store';

const blobs = vi.hoisted(() => new Map<string, Blob>());
vi.mock('@/core/sync/images', async (original) => ({
  ...(await original<object>()), loadImage: async (ref: string) => blobs.get(ref),
}));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T10:00:00') });
  localStorage.clear();
  blobs.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const open = (path: string) => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const tasks = () => useTasks.getState().items;
const spent = () => spentByTask(useFocusSessions.getState().items);
const task = async (title: string, estimateMinutes: number | null, minutes = 0, done = false, extra = {}) => {
  const t = await addTask({ title, estimateMinutes, ...extra });
  if (minutes) await logTime(t, minutes);
  if (done) await setTaskDone(t.id, true);
  return t;
};
const image = (ownerId: string, ref: string, extra = {}) =>
  useAttachments.getState().add({ ownerType: 'task', ownerId, name: `${ref}.png`, mimeType: 'image/png', storage: 'local', ref, ...extra });

describe('預估與實際', () => {
  it('只比較已完成且兩邊都有紀錄的待辦', async () => {
    await task('a', 60, 90, true);
    await task('b', 60, 60, true);
    await task('沒預估', null, 60, true);
    await task('沒花時間', 60, 0, true);
    await task('還沒完成', 60, 500);
    const result = summarize(compareDone(tasks(), spent()));
    expect(result).toEqual({ count: 2, estimate: 7200, spent: 9000, ratio: 1.25 });
  });

  it('依經驗提示：至少三件，而且差距夠大才顯示', () => {
    const past = (count: number, ratio: number) => Array.from({ length: count }, () => ({ task: {} as never, estimate: 3600, spent: 3600 * ratio }));
    expect(suggestActual(60, past(2, 2))).toBeNull();
    expect(suggestActual(60, past(3, 1.1))).toBeNull();
    expect(suggestActual(120, past(3, 1.4))).toMatchObject({ count: 3, seconds: 2.75 * 3600 });
    expect(describeRatio(1.05)).toBe('和預估差不多');
    expect(describeRatio(0.5)).toBe('是預估的 0.5 倍');
  });

  it('還需要的時間：扣掉已花的，超過預估的不會變成負數', async () => {
    await task('a', 120, 30);
    await task('b', 60, 90);
    await task('c', null);
    await task('d', 60, 0, true);
    expect(remainingTime(tasks(), spent())).toEqual({ seconds: 5400, missing: 1, estimated: 2 });
  });

  it('重複、範本與批次更改都會帶到預估時間', async () => {
    const project = await useProjects.getState().add({ title: '官網' });
    const t = await task('週報', 45, 0, true, { projectId: project.id, dueDate: '2026-12-30', repeat: { every: 'week', interval: 1, day: null } });
    expect(tasks().map((x) => x.estimateMinutes)).toEqual([45, 45]);
    await createFromTemplate(await saveAsTemplate(project), { title: '新案', start: '2027-01-04', skipWeekend: true });
    expect(tasks().at(-1)).toMatchObject({ title: '週報', estimateMinutes: 45 });
    const undo = await changeTasks([t], { estimateMinutes: 120 });
    expect(tasks().find((x) => x.id === t.id)!.estimateMinutes).toBe(120);
    await undo();
    expect(tasks().find((x) => x.id === t.id)!.estimateMinutes).toBe(45);
  });

  it('畫面：設定預估、補記時間、超過時說明，可以復原', async () => {
    const t = await task('畫線框', null);
    open(`/tasks?open=${t.id}`);
    fireEvent.change(screen.getByLabelText('預估時間'), { target: { value: '60' } });
    expect(await screen.findByText(/已花 0 分鐘，預估 1 小時/)).toBeTruthy();
    click('補記時間');
    click('記錄');
    expect(screen.getByText('請選擇花了多久。')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('今天花了多久'), { target: { value: '90' } });
    click('記錄');
    expect(await screen.findByText('，超過 30 分鐘')).toBeTruthy();
    expect(useFocusSessions.getState().items[0]).toMatchObject({ taskId: t.id, focusedSeconds: 5400, manual: true });
    fireEvent.click(await screen.findByRole('button', { name: '復原' }));
    await waitFor(() => expect(useFocusSessions.getState().items).toHaveLength(0));
  });

  it('畫面：專案時數、月回顧與專注頁；補記不算一輪', async () => {
    const project = await useProjects.getState().add({ title: '官網' });
    await task('訪談', 60, 120, true, { projectId: project.id });
    await task('視覺', 180, 0, false, { projectId: project.id });
    open(`/projects?open=${project.id}`);
    const heading = await screen.findByRole('heading', { name: '時數' });
    expect(heading.parentElement!.textContent).toContain('預估4 小時已花2 小時還需要3 小時');
    cleanup();
    open('/plan?period=month&month=2026-12');
    expect((await screen.findByRole('heading', { name: '預估與實際' })).parentElement!.textContent).toContain('實際時間是預估的 2.0 倍');
    cleanup();
    open('/focus');
    expect(await screen.findByText(/完成 0 輪/)).toBeTruthy();
    expect(screen.getByText(/2 小時，補記/)).toBeTruthy();
  });
});

describe('作品集案例圖片', () => {
  const content = { background: '背景', role: '', process: '過程', outcome: '', reflection: '' };

  it('圖片放進對應段落；只有圖片的段落也會有標題', () => {
    const md = toMarkdown('官網', content, [
      { section: 'outcome', caption: '上線 [首頁]', path: 'images/02.jpg' },
      { section: 'cover', caption: '', path: 'images/01.jpg' },
    ]);
    expect(md).toBe('# 官網\n\n![](images/01.jpg)\n\n## 背景與問題\n\n背景\n\n## 過程\n\n過程\n\n## 成果\n\n![上線 \\[首頁\\]](images/02.jpg)\n');
  });

  it('從待辦挑選：第一張當封面，之後放過程，可以排序；同一張只列一次', async () => {
    const t = await task('視覺', null);
    await image(t.id, 'r1');
    await image(t.id, 'r1');
    await image(t.id, 'r2');
    const candidates = taskImagesOf(useAttachments.getState().items, [t]);
    expect(candidates.map((c) => c.ref)).toEqual(['r1', 'r2']);
    for (const c of candidates) await pickTaskImage('p1', c);
    const images = () => imagesOf(useAttachments.getState().items, 'p1');
    expect(images().map((i) => [i.ref, i.section])).toEqual([['r1', 'cover'], ['r2', 'process']]);
    await reorderImages(images(), images().map((i) => i.id).reverse());
    expect(images().map((i) => i.ref)).toEqual(['r2', 'r1']);
  });

  it('待辦刪掉後，案例還在用的圖片不會被清掉', async () => {
    const old = '2026-01-01T00:00:00.000Z';
    const a = await image('gone', 'r1');
    const b = await image('p1', 'r1');
    const owners = new Map([['gone', old], ['p1', null]]);
    expect(findExpired([a, b], owners)).toEqual([]);
    expect(findExpired([a, { ...b, deletedAt: old }], owners)).toEqual(['r1', 'r1']);
  });

  it('壓縮檔包含文件與圖片，讀不到的圖片不會留下破圖', async () => {
    blobs.set('r1', new Blob(['一'], { type: 'image/jpeg' }));
    const images = [await image('p1', 'r0'), await image('p1', 'r1', { section: 'cover', caption: '首頁' })];
    const { zip, missing } = await packCase('官網', content, images, '官網');
    expect(missing).toBe(1);
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(Object.keys(files).sort()).toEqual(['images/01.jpg', '官網.md']);
    expect(strFromU8(files['images/01.jpg']!)).toBe('一');
    expect(strFromU8(files['官網.md']!)).toContain('![首頁](images/01.jpg)');
  });

  it('畫面：挑選、寫說明、換段落、移除後復原', async () => {
    const project = await useProjects.getState().add({ title: '官網' });
    const t = await task('視覺', null, 0, false, { projectId: project.id });
    await image(t.id, 'r1');
    open(`/projects?open=${project.id}`);
    fireEvent.click(await screen.findByRole('button', { name: '整理成案例' }));
    click('從待辦挑選（1）');
    click('選用 r1.png');
    fireEvent.change(await screen.findByLabelText('圖片說明'), { target: { value: '新首頁' } });
    fireEvent.change(screen.getByLabelText('放在'), { target: { value: 'outcome' } });
    const mine = () => imagesOf(useAttachments.getState().items, project.id);
    await waitFor(() => expect(mine()[0]).toMatchObject({ caption: '新首頁', section: 'outcome' }));
    const drawer = within(screen.getByRole('dialog'));
    fireEvent.click(drawer.getByRole('button', { name: '移除 r1.png' }));
    await waitFor(() => expect(mine()).toHaveLength(0));
    fireEvent.click(await drawer.findByRole('button', { name: '復原' }));
    await waitFor(() => expect(mine()).toHaveLength(1));
  });

  it('打開案例後切到其他頁面，不會變成空白', async () => {
    Element.prototype.scrollIntoView = vi.fn(() => Promise.resolve()) as never; // 新版瀏覽器會回傳 Promise
    const project = await useProjects.getState().add({ title: '官網' });
    open(`/projects?open=${project.id}`);
    fireEvent.click(await screen.findByRole('button', { name: '整理成案例' }));
    click('回到專案');
    expect(await screen.findByRole('button', { name: '整理成案例' })).toBeTruthy();
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });
});
