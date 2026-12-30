import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { fitLong } from '@/core/images/compress';
import { captureWithImages, convertIdea } from '@/core/services/ideas';
import { addImageIdeas, hasCaption, tileRatio, toColumns } from '@/core/services/imageIdeas';
import { loadAll, useAttachments, useIdeas, useTags, useTasks } from '@/core/store';
import type { Attachment } from '@/core/types';
import { useIdeaView } from '@/features/ideas/viewSetting';

vi.mock('@/core/images', async (original) => ({
  ...(await original<object>()),
  attachImage: async (ownerType: 'idea', ownerId: string, file: File) => {
    if (file.name.startsWith('壞')) throw new Error('這個瀏覽器無法開啟此圖片，請改用 JPG 或 PNG。');
    return useAttachments.getState().add({ ownerType, ownerId, name: file.name, mimeType: file.type, storage: 'local', ref: `r-${file.name}`, width: 400, height: 300 });
  },
}));
vi.mock('@/core/sync/images', async (original) => ({
  ...(await original<object>()), loadImage: async () => new Blob(['x']), loadThumb: async () => new Blob(['x']),
}));

const file = (name: string, type = 'image/png') => new File(['x'], name, { type });
const ideas = () => useIdeas.getState().items;
const attachments = () => useAttachments.getState().items;
/** jsdom 沒有剪貼簿與拖放資料，用同樣形狀的物件代替 */
const transfer = (files: File[], text = '') => ({ files, types: ['Files'], getData: () => text });

beforeEach(async () => {
  localStorage.clear();
  await loadAll();
  useIdeaView.setState({ view: 'gallery' });
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);
const open = (path = '/ideas') => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('圖片與版面', () => {
  it('長截圖依短邊縮小，不會縮到看不清楚；小圖不放大', () => {
    const fit = fitLong(1200, 6_000_000);
    expect(fit(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    const long = fit(1440, 8000);
    expect(long.width).toBeGreaterThan(1000);
    expect(long.width * long.height).toBeLessThanOrEqual(6_010_000);
    expect(fit(300, 200)).toEqual({ width: 300, height: 200 });
  });

  it('分欄：先放最短的一欄，之後加長時前面的位置不變', () => {
    const items = [1, 1, 2, 1, 1, 3];
    const id = (list: number[]) => list.map((h, i) => ({ h, i }));
    const a = toColumns(id(items.slice(0, 4)), 2, (x) => x.h);
    const b = toColumns(id(items), 2, (x) => x.h);
    expect(a.map((c) => c.map((x) => x.i))).toEqual([[0, 2], [1, 3]]);
    a.forEach((column, i) => expect(b[i]!.slice(0, column.length)).toEqual(column));
    expect(tileRatio({ width: 100, height: 900 } as Attachment)).toBe(2);
    expect(tileRatio({ width: null, height: null } as Attachment)).toBe(1);
  });
});

it('每張圖片各成一則，壞的說明原因，其他照樣加入', async () => {
  const { ids, errors } = await addImageIdeas([file('a.png'), file('壞.heic'), file('b.png')], ['t1']);
  expect(ids).toHaveLength(2);
  expect(errors).toEqual(['壞.heic：這個瀏覽器無法開啟此圖片，請改用 JPG 或 PNG。']);
  expect(ideas()).toHaveLength(2);
  expect(ideas()[0]).toMatchObject({ status: 'kept', tagIds: ['t1'] });
  expect(hasCaption(ideas()[0]!)).toBe(false);
  expect(hasCaption({ ...ideas()[0]!, content: '參考圖 2026/12/30 首頁配色' })).toBe(true);
});

it('轉成待辦時圖片一起帶過去，原本的靈感不受影響', async () => {
  const { ids } = await addImageIdeas([file('a.png')]);
  await convertIdea(ids[0]!, 'task');
  const task = useTasks.getState().items[0]!;
  expect(attachments().map((a) => [a.ownerId, a.ref])).toEqual([[ids[0], 'r-a.png'], [task.id, 'r-a.png']]);
});

it('快速記錄附圖片：進收件匣；只有圖片且全部失敗時不留下空的靈感', async () => {
  await captureWithImages('配色 #參考', [file('a.png'), file('b.png')]);
  expect(ideas()[0]).toMatchObject({ content: '配色', status: 'inbox' });
  expect(attachments()).toHaveLength(2);
  await expect(captureWithImages('', [file('壞.png')])).rejects.toThrow('壞.png');
  expect(ideas()).toHaveLength(1);
});

describe('畫面', () => {
  it('選檔加入、復原；篩選標籤時加入的圖片會帶上標籤', async () => {
    const tag = await useTags.getState().add({ name: '配色' });
    await addImageIdeas([file('a.png')], [tag.id]);
    open();
    fireEvent.click(within(screen.getByRole('group', { name: '標籤篩選' })).getByRole('button', { name: '配色' }));
    expect(screen.getByText('現在加入的圖片會標上 配色')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('選擇圖片'), { target: { files: [file('b.png'), file('c.png')] } });
    expect(await screen.findByText('已加入 2 張')).toBeTruthy();
    expect(ideas().map((i) => i.tagIds)).toEqual([[tag.id], [tag.id], [tag.id]]);
    click('復原');
    await waitFor(() => expect(ideas()).toHaveLength(1));
  });

  it('貼上與拖放都能加入；貼上文字不處理，非圖片檔略過', async () => {
    open();
    const paste = (data: object) => {
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.assign(event, { clipboardData: data });
      document.body.dispatchEvent(event);
    };
    paste(transfer([file('a.png')], '一段文字'));
    paste(transfer([file('a.png')]));
    await waitFor(() => expect(ideas()).toHaveLength(1));
    await screen.findByRole('button', { name: '加入圖片' });
    fireEvent.drop(screen.getByRole('button', { name: '加入圖片' }), { dataTransfer: transfer([file('b.png'), file('x.pdf', 'application/pdf')]) });
    await waitFor(() => expect(ideas()).toHaveLength(2));
  });

  it('只列出有圖片且未封存的靈感，點開可以編輯說明並開啟連結', async () => {
    const { ids } = await addImageIdeas([file('a.png'), file('b.png')]);
    await useIdeas.getState().add({ content: '純文字', status: 'kept' });
    await useIdeas.getState().update(ids[1]!, { status: 'archived' });
    await useIdeas.getState().update(ids[0]!, { content: '好看的首頁\nhttps://example.com/a' });
    open();
    expect(screen.queryByText('純文字')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: /好看的首頁/ }));
    const drawer = within(await screen.findByRole('dialog'));
    expect(drawer.getByRole('link', { name: '開啟連結' }).getAttribute('href')).toBe('https://example.com/a');
    expect(await drawer.findByRole('button', { name: '放大 a.png' })).toBeTruthy();
    // 抽屜裡貼上會加到這一則，不會變成新的
    const drop = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), { clipboardData: transfer([file('c.png')]) });
    drawer.getByLabelText('內容').dispatchEvent(drop);
    await waitFor(() => expect(attachments().filter((a) => a.ownerId === ids[0])).toHaveLength(2));
    expect(ideas()).toHaveLength(3);
  });

  it('快速記錄只選圖片也能儲存', async () => {
    open('/inbox');
    fireEvent.keyDown(window, { key: 'c', code: 'KeyC' });
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('選擇圖片'), { target: { files: [file('a.png')] } });
    expect(dialog.getByText(/已選 1 張圖片/)).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: '儲存' }));
    expect(await screen.findByText('已存到收件匣')).toBeTruthy();
    expect(attachments()).toHaveLength(1);
  });
});
