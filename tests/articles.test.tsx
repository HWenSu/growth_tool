import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { addArticle, parseArticle, parseArticleInput, planReading } from '@/core/services/articles';
import { captureIdea, convertIdea } from '@/core/services/ideas';
import { loadAll, useArticles, useIdeas, useLinks, useTasks } from '@/core/store';

beforeEach(async () => {
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
});
afterEach(cleanup);
const open = (path = '/articles') => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const articles = () => useArticles.getState().items;
const add = (text: string) => {
  fireEvent.change(screen.getByLabelText('文章網址'), { target: { value: text } });
  fireEvent.submit(screen.getByLabelText('文章網址').closest('form')!);
};

it('從貼上的文字找出網址與標題', () => {
  expect(parseArticle('https://a.com/x')).toEqual({ url: 'https://a.com/x', title: '' });
  expect(parseArticleInput('a.com/x')).toEqual({ url: 'https://a.com/x', title: '' });
  expect(parseArticleInput('1.5')).toBeNull();
  expect(parseArticle('Node.js')).toBeNull();
  expect(parseArticle('好文：https://a.com/x，推薦')).toEqual({ url: 'https://a.com/x', title: '好文： ，推薦' });
  expect(parseArticle('好文：https://a.com/x。')!.url).toBe('https://a.com/x');
  expect(parseArticle('see https://a.com/x.')!.url).toBe('https://a.com/x');
  expect(parseArticle('設計系統入門\nhttps://a.com/x?id=1&utm_source=line&fbclid=abc')).toEqual({ url: 'https://a.com/x?id=1', title: '設計系統入門' });
  expect(parseArticle('https://a.com/x 好文')).toEqual({ url: 'https://a.com/x', title: '好文' });
  expect(parseArticle('推薦這篇（https://a.com/x）')).toMatchObject({ url: 'https://a.com/x' });
  expect(parseArticle('沒有網址')).toBeNull();
  expect(parseArticleInput('看 a.com 的文章')).toBeNull();
  expect(parseArticleInput('javascript:alert(1)')).toBeNull();
});

it('貼上網址就收藏；同一篇不會重複', async () => {
  open();
  add('沒有網址的文字');
  expect((await screen.findByRole('alert')).textContent).toContain('找不到網址');
  add('設計系統入門 https://www.example.com/post/');
  await screen.findByRole('button', { name: /^設計系統入門/ });
  expect(articles()[0]).toMatchObject({ title: '設計系統入門', status: 'unread' });
  expect(screen.getByRole('link', { name: '開啟原文 設計系統入門' }).getAttribute('href')).toBe('https://www.example.com/post/');
  add('http://example.com/post?utm_source=x');
  expect((await screen.findByRole('alert')).textContent).toContain('已經收藏過「設計系統入門」，在「待讀」');
  expect(articles()).toHaveLength(1);
});

it('更改狀態與網址，無效的網址不會存', async () => {
  const a = await addArticle({ url: 'https://a.com/1', title: '一' });
  await addArticle({ url: 'https://a.com/2', title: '二' });
  open(`/articles?open=${a.id}`);
  const drawer = within(screen.getByRole('dialog'));
  fireEvent.click(drawer.getByRole('button', { name: '精讀' }));
  await waitFor(() => expect(articles()[0]!.status).toBe('reading'));
  const url = drawer.getByLabelText(/^網址/);
  for (const bad of ['javascript:alert(1)', 'https://a.com/2']) {
    fireEvent.change(url, { target: { value: bad } });
    expect(drawer.getByRole('alert').textContent).toContain('保留原本');
    expect(articles()[0]!.url).toBe('https://a.com/1');
  }
  fireEvent.change(url, { target: { value: '' } });
  await waitFor(() => expect(articles()[0]!.url).toBe(''));
});

it('建立閱讀待辦，兩邊互相連結，可以復原', async () => {
  const a = await addArticle({ url: 'https://a.com/1', title: '好文' });
  const undo = await planReading(a);
  const task = useTasks.getState().items[0]!;
  expect(task).toMatchObject({ title: '閱讀：好文', links: [{ title: '好文', url: 'https://a.com/1' }] });
  open(`/tasks?open=${task.id}`);
  expect(within(screen.getByRole('dialog')).getByRole('link', { name: /文章.*好文/ }).getAttribute('href')).toContain(`/articles?open=${a.id}`);
  cleanup();
  await undo();
  expect(useTasks.getState().items).toEqual([]);
  expect(useLinks.getState().items).toEqual([]);
});

it('收件匣裡有網址的靈感可以收藏為文章，其餘文字變成筆記', async () => {
  await captureIdea('沒有網址');
  const idea = await captureIdea('https://a.com/1\n排版的五個原則\n第三點 <重要>');
  open(`/inbox?open=${idea.id}`);
  fireEvent.click(screen.getByRole('button', { name: '收藏為文章' }));
  await waitFor(() => expect(articles()).toHaveLength(1));
  expect(articles()[0]).toMatchObject({ url: 'https://a.com/1', title: '排版的五個原則', noteHtml: '<p>第三點 &lt;重要&gt;</p>' });
  cleanup();
  open(`/inbox?open=${useIdeas.getState().items[0]!.id}`);
  expect(screen.queryByRole('button', { name: '收藏為文章' })).toBeNull();
  const again = await captureIdea('https://a.com/1');
  await expect(convertIdea(again.id, 'article')).rejects.toThrow('已經收藏過');
  expect(useIdeas.getState().items.find((i) => i.id === again.id)!.status).toBe('inbox');
});
