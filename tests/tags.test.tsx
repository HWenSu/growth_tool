import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { ensureTag } from '@/core/services/tags';
import { loadAll, useIdeas, useTags, useTasks } from '@/core/store';
import type { Tag } from '@/core/types';
import { matchesQuery, matchesTags } from '@/core/utils/search';
import { TagsPage } from '@/features/tags/TagsPage';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { TagField } from '@/ui/TagPicker';
import { Toaster } from '@/ui/toast';

// jsdom 若沒有實作 dialog，補上最小行為
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };

beforeEach(async () => {
  localStorage.clear();
  await loadAll();
});
afterEach(cleanup);

const names = () => useTags.getState().items.map((t) => t.name);
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

it('搜尋：多個關鍵字都要符合，忽略大小寫與全半形', () => {
  expect(matchesQuery('Figma 元件整理', 'figma 整理')).toBe(true);
  expect(matchesQuery('ＵＩ 設計', 'ui')).toBe(true);
  expect(matchesQuery('設計', '設計 閱讀')).toBe(false);
  expect(matchesQuery('任何內容', '  ')).toBe(true);
  expect(matchesTags(['a', 'b'], ['a', 'b'])).toBe(true);
  expect(matchesTags(['a'], ['a', 'b'])).toBe(false);
});

it('同名標籤不會重複建立', async () => {
  const a = await ensureTag('#UI');
  expect((await ensureTag(' ｕｉ ')).id).toBe(a.id);
  expect(names()).toEqual(['UI']);
  await expect(ensureTag(' # ')).rejects.toThrow('請輸入標籤名稱');
});

it('標籤頁：新增、拒絕重複、改名、刪除與復原', async () => {
  render(<><TagsPage /><Toaster /></>);
  type('新標籤名稱', '設計');
  click('新增');
  const row = await screen.findByRole('button', { name: /設計/ });

  type('新標籤名稱', '#設計');
  click('新增');
  expect((await screen.findByRole('alert')).textContent).toContain('已經有');

  fireEvent.click(row);
  type('名稱', '視覺設計');
  fireEvent.click(screen.getByLabelText('紫'));
  click('儲存');
  await waitFor(() => expect(useTags.getState().items[0]).toMatchObject({ name: '視覺設計', color: 'purple' }));

  fireEvent.click(await screen.findByRole('button', { name: /視覺設計/ }));
  click('刪除標籤');
  await waitFor(() => expect(names()).toEqual([]));
  fireEvent.click(await screen.findByRole('button', { name: '復原' }));
  await waitFor(() => expect(names()).toEqual(['視覺設計']));
});

it('不能改成其他標籤的名稱', async () => {
  await ensureTag('甲');
  await ensureTag('乙');
  render(<TagsPage />);
  click(/^甲/);
  type('名稱', '乙');
  click('儲存');
  expect((await screen.findByRole('alert')).textContent).toContain('已經有「乙」');
  expect(names()).toEqual(['甲', '乙']);
});

it('使用次數跨模組計算', async () => {
  const tag = await ensureTag('設計');
  await useTasks.getState().add({ title: 'A', tagIds: [tag.id] });
  await useIdeas.getState().add({ content: 'B', tagIds: [tag.id] });
  render(<TagsPage />);
  expect(screen.getByText('2 筆')).toBeTruthy();
});

it('選擇器：Enter 建立並選取，選字中的 Enter 不算', async () => {
  let value: string[] = [];
  function Host() {
    const [ids, setIds] = useState<string[]>([]);
    value = ids;
    return <TagField value={ids} onChange={setIds} />;
  }
  render(<Host />);
  type('標籤', '靈感');
  fireEvent.keyDown(screen.getByLabelText('標籤'), { key: 'Enter', isComposing: true });
  expect(names()).toEqual([]);
  fireEvent.keyDown(screen.getByLabelText('標籤'), { key: 'Enter' });
  await screen.findByRole('button', { name: '移除標籤 靈感' });
  expect(value).toEqual([useTags.getState().items[0]!.id]);
  click('移除標籤 靈感');
  expect(value).toEqual([]);
});

it('篩選列：關鍵字與標籤可以同時使用', () => {
  const tag = (id: string) => ({ id, name: `標籤${id}`, color: 'gray' }) as Tag;
  const items = [
    { title: '寫文案', tagIds: ['1'] },
    { title: '寫程式', tagIds: ['1', '2'] },
    { title: '讀書', tagIds: ['2'] },
  ];
  const tags = [tag('1'), tag('2'), tag('3')];
  function Host() {
    const { filtered, bar } = useListFilter(items, tags, (i) => i.title);
    return <><FilterBar label="搜尋" {...bar} /><ul>{filtered.map((i) => <li key={i.title}>{i.title}</li>)}</ul></>;
  }
  render(<Host />);
  const shown = () => screen.getAllByRole('listitem').map((li) => li.textContent);
  const group = within(screen.getByRole('group', { name: '標籤篩選' }));
  expect(group.queryByText('標籤3')).toBeNull(); // 沒有用到的不列出
  fireEvent.click(group.getByText('標籤2'));
  expect(shown()).toEqual(['寫程式', '讀書']);
  type('搜尋', '寫');
  expect(shown()).toEqual(['寫程式']);
  click('清除搜尋');
  expect(shown()).toEqual(['寫程式', '讀書']);
});
