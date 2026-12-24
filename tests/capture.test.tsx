import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { captureIdea, convertIdea } from '@/core/services/ideas';
import { projectProgress } from '@/core/services/projects';
import { addTask, setTaskDone } from '@/core/services/tasks';
import { loadAll, useIdeas, useLinks, useProjects, useTasks } from '@/core/store';

beforeEach(async () => {
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never; // 新版瀏覽器會回傳 Promise
});
afterEach(cleanup);

const open = (path: string) => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const ideas = () => useIdeas.getState().items;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const box = () => screen.getByLabelText<HTMLTextAreaElement>('想法內容');

it('按 C 開啟、Enter 儲存，出現在收件匣', async () => {
  open('/inbox');
  fireEvent.keyDown(document.body, { key: 'ㄏ', code: 'KeyC' });
  fireEvent.change(box(), { target: { value: '做一個色票工具' } });
  fireEvent.keyDown(box(), { key: 'Enter', isComposing: true });
  fireEvent.keyDown(box(), { key: 'Enter', shiftKey: true });
  expect(ideas()).toHaveLength(0);
  fireEvent.keyDown(box(), { key: 'Enter' });
  await waitFor(() => expect(screen.queryByLabelText('想法內容')).toBeNull());
  expect(ideas()[0]).toMatchObject({ content: '做一個色票工具', status: 'inbox' });
  expect(button(/^做一個色票工具/)).toBeTruthy();
});

it('正在輸入文字或使用 Ctrl+C 時不會觸發', () => {
  open('/tags');
  fireEvent.keyDown(screen.getByLabelText('新標籤名稱'), { key: 'c', code: 'KeyC' });
  fireEvent.keyDown(document.body, { key: 'c', code: 'KeyC', ctrlKey: true });
  expect(screen.queryByLabelText('想法內容')).toBeNull();
});

it('關閉時保留草稿，儲存後清掉', async () => {
  open('/');
  fireEvent.keyDown(document.body, { key: 'c' });
  fireEvent.change(box(), { target: { value: '寫到一半' } });
  fireEvent.click(button('關閉'));
  fireEvent.keyDown(document.body, { key: 'c' });
  expect(box().value).toBe('寫到一半');
  fireEvent.click(button('儲存'));
  await waitFor(() => expect(ideas()).toHaveLength(1));
  await waitFor(() => expect(screen.queryByLabelText('想法內容')).toBeNull());
  fireEvent.keyDown(document.body, { key: 'c' });
  expect(box().value).toBe('');
  fireEvent.click(button('關閉'));
});

it('轉成待辦：第一行是標題，其餘進備註並跳脫 HTML，原文保留', async () => {
  const idea = await captureIdea('\n買新螢幕\n比較 <b>4K</b> 與 5K\n\n問同事');
  await useIdeas.getState().update(idea.id, { tagIds: ['tag_1'] });
  const undo = await convertIdea(idea.id, 'task');
  const task = useTasks.getState().items[0]!;
  expect(task).toMatchObject({
    title: '買新螢幕',
    noteHtml: '<p>比較 &lt;b&gt;4K&lt;/b&gt; 與 5K</p><p>問同事</p>',
    tagIds: ['tag_1'],
  });
  expect(ideas()[0]).toMatchObject({ status: 'converted', content: idea.content });
  expect(useLinks.getState().items[0]).toMatchObject({ fromId: idea.id, toId: task.id, relation: 'converted_to' });

  await undo();
  expect(useTasks.getState().items).toEqual([]);
  expect(useLinks.getState().items).toEqual([]);
  expect(ideas()[0]!.status).toBe('inbox');
});

it('從收件匣轉成專案，專案頁可以追溯來源', async () => {
  await captureIdea('改版作品集');
  open('/inbox');
  fireEvent.click(button(/^改版作品集/));
  fireEvent.click(await screen.findByRole('button', { name: '轉成專案' }));
  await waitFor(() => expect(useProjects.getState().items).toHaveLength(1));
  await screen.findByText(/收件匣是空的/);
  cleanup();
  open(`/projects?open=${useProjects.getState().items[0]!.id}`);
  const link = within(screen.getByRole('dialog')).getByRole('link', { name: /改版作品集/ });
  expect(link.getAttribute('href')).toContain(`/ideas?open=${ideas()[0]!.id}`);
});

it('內容邊打邊存，清空時保留原文', async () => {
  const idea = await captureIdea('原文');
  open(`/inbox?open=${idea.id}`);
  const field = screen.getByLabelText('內容');
  fireEvent.change(field, { target: { value: '新的內容' } });
  expect(ideas()[0]!.content).toBe('新的內容');
  fireEvent.change(field, { target: { value: ' ' } });
  expect(ideas()[0]!.content).toBe('新的內容');
  expect(screen.getByRole('alert').textContent).toContain('不能空白');
});

it('專案完成率由待辦即時計算', async () => {
  const project = await useProjects.getState().add({ title: 'P' });
  const a = await addTask({ title: 'A', projectId: project.id });
  const b = await addTask({ title: 'B', projectId: project.id });
  await addTask({ title: '無關' });
  expect(b.sortOrder).toBeGreaterThan(a.sortOrder);
  await setTaskDone(a.id, true);
  expect(projectProgress(useTasks.getState().items)).toEqual(new Map([[project.id, { done: 1, total: 2 }]]));
  expect(useTasks.getState().items[0]!.completedAt).not.toBeNull();
  await setTaskDone(a.id, false);
  expect(useTasks.getState().items[0]).toMatchObject({ status: 'todo', completedAt: null });

  open(`/projects?open=${project.id}`);
  fireEvent.click(screen.getByLabelText('完成「A」'));
  await waitFor(() => expect(screen.getAllByText(/50%（1\/2）/).length).toBeGreaterThan(0));
});
