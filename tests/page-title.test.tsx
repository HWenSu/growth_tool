import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { addArticle } from '@/core/services/articles';
import { fetchPageTitle, usePageTitles } from '@/core/services/pageTitle';
import { addTask } from '@/core/services/tasks';
import { loadAll, useArticles, useTasks } from '@/core/store';
import { useSync } from '@/core/sync/config';
import { connect, syncNow } from '@/core/sync/engine';
import { createFakeGas } from './fakeGas';

vi.mock('@/core/images', async (original) => ({
  ...(await original<object>()), readAllImages: async () => [], writeImages: async () => {}, deleteImages: async () => {}, readImageRefs: async () => [],
}));
vi.mock('@/core/backup/snapshots', () => ({ saveSnapshot: async () => {}, listSnapshots: async () => [], readSnapshot: async () => undefined }));

let gas: ReturnType<typeof createFakeGas>;
let online: boolean;
/** 有值時，讀標題會等它完成 */
let gate: Promise<void> | null;
beforeEach(async () => {
  localStorage.clear();
  online = true;
  gate = null;
  gas = createFakeGas();
  gas.setup();
  useSync.setState({ config: null, error: null, needsAttention: false, lastSyncedAt: null, phase: 'idle' });
  usePageTitles.setState({ loading: null, notice: '', filled: {} });
  vi.stubGlobal('fetch', async (_: string, init: { body: string }) => {
    if (init.body.includes('"pageTitle"')) await gate;
    if (!online) throw new TypeError('offline');
    return new Response(gas.post(init.body));
  });
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
  await loadAll();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const join = () => connect('https://script.google.com/macros/s/AKfy_test/exec', gas.key());
const articles = () => useArticles.getState().items;
const open = (path: string) => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const paste = (label: string, text: string, root: { getByLabelText: typeof screen.getByLabelText } = screen) => {
  const input = root.getByLabelText(label);
  fireEvent.change(input, { target: { value: text } });
  fireEvent.submit(input.closest('form')!);
};

describe('試算表程式讀取標題', () => {
  const read = async (html: string, extra = {}) => {
    gas.setPage('https://a.com/1', html, extra);
    return fetchPageTitle('https://a.com/1');
  };
  beforeEach(join);

  it('優先用分享標題，其次是 title；還原特殊字元與空白', async () => {
    expect(await read('<title>文章 | 網站</title><meta content="設計 &amp; 系統" property="og:title">')).toBe('設計 & 系統');
    expect(await read("<meta name='twitter:title' content='A > B \"引號\"'>")).toBe('A > B "引號"');
    expect(await read('<!-- <title>註解</title> --><svg><title>圖示</title></svg><TITLE data-x="1">\n  排版&#8217;s &#x4E2D;&nbsp;原則 &amp;lt;\n</TITLE>')).toBe('排版’s 中 原則 &lt;');
    expect(await read('<meta property="og:title" content=""><title>備用</title>')).toBe('備用');
    expect(await read(`<title>${'長'.repeat(500)}</title>`)).toHaveLength(300);
  });

  it('錯誤頁、非網頁、連不到與不是網址的都回傳空字串', async () => {
    expect(await read('<title>403 Forbidden</title>', { status: 403 })).toBe('');
    expect(await read('<title>x</title>', { type: 'application/pdf' })).toBe('');
    expect(await read('沒有標題')).toBe('');
    expect(await fetchPageTitle('https://nowhere.com')).toBe('');
    expect(await fetchPageTitle('file:///etc/passwd')).toBe('');
  });

  it('Big5 網頁不會變成亂碼', async () => {
    const bytes = Uint8Array.from([...new TextEncoder().encode('<meta charset="big5"><title>'), 0xa4, 0xa4, 0xa4, 0xe5, ...new TextEncoder().encode('</title>')]);
    gas.pages.set('https://old.tw/', { bytes });
    expect(await fetchPageTitle('https://old.tw/')).toBe('中文');
  });

  it('YouTube 用官方資訊', async () => {
    const url = 'https://www.youtube.com/watch?v=abc&t=3';
    gas.setPage(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, '{"title":"影片名稱"}', { type: 'application/json' });
    expect(await fetchPageTitle(url)).toBe('影片名稱');
  });

  it('從 iPhone 捷徑存進來時直接帶標題；讀不到照樣收藏', async () => {
    gas.setPage('https://a.com/1', '<title>好文章</title>');
    const capture = (text: string) => JSON.parse(gas.post(JSON.stringify({ key: gas.key(), action: 'capture', text })));
    expect(capture('https://a.com/1').ok).toBe(true);
    expect(capture('https://b.com/2').ok).toBe(true);
    await syncNow();
    expect(articles().map((a) => a.title).sort()).toEqual(['b.com/2', '好文章']);
  });
});

describe('文章', () => {
  it('貼上網址後自動帶入標題；已經有標題的不動', async () => {
    await join();
    gas.setPage('https://a.com/1', '<title>好文章</title>');
    gas.setPage('https://a.com/2', '<title>不該出現</title>');
    open('/articles');
    paste('文章網址', 'https://a.com/1');
    expect(await screen.findByText('好文章')).toBeTruthy();
    paste('文章網址', '自己寫的標題 https://a.com/2');
    expect(await screen.findByText('自己寫的標題')).toBeTruthy();
    expect(screen.queryByText('不該出現')).toBeNull();
  });

  it('等待期間自己改了標題，不會被蓋掉', async () => {
    await join();
    gas.setPage('https://a.com/3', '<title>網頁標題</title>');
    let release = () => {};
    gate = new Promise((resolve) => (release = resolve));
    open('/articles');
    paste('文章網址', 'https://a.com/3');
    expect(await screen.findByText('正在讀取標題…')).toBeTruthy();
    await useArticles.getState().update(articles()[0]!.id, { title: '我的標題' });
    release();
    await waitFor(() => expect(usePageTitles.getState().loading).toBeNull());
    expect(articles()[0]!.title).toBe('我的標題');
  });

  it('離線時收藏，下次打開文章頁再補上', async () => {
    await join();
    gas.setPage('https://a.com/4', '<title>離線收藏</title>');
    online = false;
    open('/articles');
    paste('文章網址', 'https://a.com/4');
    expect(await screen.findByRole('button', { name: /a\.com\/4/ })).toBeTruthy();
    await waitFor(() => expect(usePageTitles.getState().loading).toBeNull());
    cleanup();
    online = true;
    open('/articles');
    expect(await screen.findByText('離線收藏')).toBeTruthy();
  });

  it('試算表的程式太舊時說明並連到設定，文章照樣收藏', async () => {
    await join();
    const post = gas.post;
    gas.post = (body) => (body.includes('"pageTitle"') ? '{"ok":false,"error":"unknown_action"}' : post(body));
    open('/articles');
    paste('文章網址', 'https://a.com/5');
    expect(await screen.findByText(/沒辦法自動帶入標題：試算表的程式版本太舊/)).toBeTruthy();
    expect(screen.getByRole('link', { name: '前往設定' })).toBeTruthy();
    expect(articles()).toHaveLength(1);
  });

  it('詳情可以手動帶入並復原；沒連接同步時不顯示', async () => {
    const a = await addArticle({ url: 'https://a.com/6', title: '舊標題' });
    open(`/articles?open=${a.id}`);
    expect(screen.queryByRole('button', { name: '帶入網頁標題' })).toBeNull();
    cleanup();
    await join();
    gas.setPage('https://a.com/6', '<title>網頁標題</title>');
    open(`/articles?open=${a.id}`);
    const drawer = within(await screen.findByRole('dialog'));
    fireEvent.click(drawer.getByRole('button', { name: '帶入網頁標題' }));
    await waitFor(() => expect(drawer.getByLabelText<HTMLInputElement>('標題').value).toBe('網頁標題'));
    fireEvent.click(await drawer.findByRole('button', { name: '復原' }));
    await waitFor(() => expect(drawer.getByLabelText<HTMLInputElement>('標題').value).toBe('舊標題'));
  });
});

it('待辦的參考連結也會補標題，期間加入的其他連結不會不見', async () => {
  await join();
  gas.setPage('https://a.com/7', '<title>設計規範</title>');
  let release = () => {};
  gate = new Promise((resolve) => (release = resolve));
  const task = await addTask({ title: '視覺' });
  open(`/tasks?open=${task.id}`);
  paste('貼上網址', 'https://a.com/7', within(await screen.findByRole('dialog')));
  await screen.findByText('a.com/7');
  paste('貼上網址', '手寫 https://b.com/8', within(screen.getByRole('dialog')));
  await screen.findByText('手寫');
  release();
  expect(await screen.findByText('設計規範')).toBeTruthy();
  expect(useTasks.getState().items[0]!.links.map((l) => l.title)).toEqual(['設計規範', '手寫']);
});
