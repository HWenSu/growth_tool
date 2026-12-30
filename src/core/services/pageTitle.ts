import { create } from 'zustand';
import { useArticles } from '@/core/store';
import { callApi, SyncError } from '@/core/sync/api';
import { readConfig } from '@/core/sync/config';
import type { Article } from '@/core/types';
import { urlName } from '@/core/utils/text';

/*
 * 瀏覽器不能直接讀取其他網站的內容，所以請使用者自己的 Apps Script 去讀標題。
 * 讀不到時一律保留原本的內容，不影響收藏。
 */

const TIMEOUT_MS = 25_000;

interface State {
  /** 正在讀取標題的文章 */
  loading: string | null;
  /** 需要使用者處理的問題，例如試算表的程式太舊 */
  notice: string;
  /** 自動帶入過幾次；正在顯示的標題欄位據此更新 */
  filled: Record<string, number>;
}
export const usePageTitles = create<State>(() => ({ loading: null, notice: '', filled: {} }));

export const canFetchTitle = () => !!readConfig();

/** 讀取網頁標題；網頁沒有提供時回傳空字串 */
export async function fetchPageTitle(url: string): Promise<string> {
  const config = readConfig();
  if (!config) throw new SyncError('要先在設定連接同步，才能讀取網頁標題。', true);
  const { title } = await callApi(config, 'pageTitle', { url }, TIMEOUT_MS);
  usePageTitles.setState({ notice: '' });
  return title.trim();
}

/** 還沒有標題的文章會先用網址代替 */
const isUntitled = (a: Article) => !!a.url && a.title.replace(/\/$/, '') === urlName(a.url);

const KEEP_TRYING_MS = 7 * 86_400_000;
/** 這次開啟後已經有結果的，不再重試 */
const tried = new Set<string>();

/** 最近收藏、還沒有標題的文章。離線時收藏或從手機分享的，之後打開文章頁也會補上 */
export const untitledArticles = (articles: Article[]) =>
  articles.filter((a) => isUntitled(a) && !tried.has(a.id) && Date.now() - Date.parse(a.createdAt) < KEEP_TRYING_MS);

let running = false;

/** 逐篇補上標題。期間使用者自己改過標題的，不會被蓋掉 */
export async function fillArticleTitles(): Promise<void> {
  if (running || !canFetchTitle()) return;
  running = true;
  try {
    for (;;) {
      const next = untitledArticles(useArticles.getState().items)[0];
      if (!next) return;
      usePageTitles.setState({ loading: next.id });
      const title = await fetchPageTitle(next.url);
      tried.add(next.id);
      const current = useArticles.getState().items.find((a) => a.id === next.id);
      if (!title || !current || current.url !== next.url || !isUntitled(current)) continue;
      await useArticles.getState().update(next.id, { title });
      const { filled } = usePageTitles.getState();
      usePageTitles.setState({ filled: { ...filled, [next.id]: (filled[next.id] ?? 0) + 1 } });
    }
  } catch (error) {
    // 離線等暫時的問題，下次打開文章頁再試；需要處理的才說明
    if (error instanceof SyncError && error.needsUser) usePageTitles.setState({ notice: error.message });
  } finally {
    running = false;
    usePageTitles.setState({ loading: null });
  }
}

interface LinkItem {
  title: string;
  url: string;
}

/** 補上連結的標題。read 每次都讀最新的內容，等待期間的其他修改不會被蓋掉 */
export async function fillLinkTitle(url: string, read: () => LinkItem[], write: (links: LinkItem[]) => Promise<void>): Promise<void> {
  if (!canFetchTitle()) return;
  try {
    const title = await fetchPageTitle(url);
    const links = read();
    if (title && links.some((l) => l.url === url && !l.title)) await write(links.map((l) => (l.url === url && !l.title ? { ...l, title } : l)));
  } catch {
    // 標題只是輔助，讀不到就繼續顯示網址
  }
}
