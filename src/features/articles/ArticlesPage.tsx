import { useEffect, useState } from 'react';
import { ExternalLink, NotebookText } from 'lucide-react';
import { Link } from 'react-router';
import { addArticle, ARTICLE_STATUSES, articleStatusLabel, parseArticleInput } from '@/core/services/articles';
import { fillArticleTitles, untitledArticles, usePageTitles } from '@/core/services/pageTitle';
import { useArticles, useTags } from '@/core/store';
import type { Article } from '@/core/types';
import { htmlToText, siteName, toHttpUrl } from '@/core/utils/text';
import { Drawer } from '@/ui/Drawer';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { Segmented } from '@/ui/Segmented';
import { TagLabels } from '@/ui/TagLabels';
import { useOpenItem } from '@/ui/useOpenItem';
import { useShowMore } from '@/ui/useShowMore';
import { ArticleDetail } from './ArticleDetail';

type View = Article['status'] | 'all';

const EMPTY: Record<View, string> = {
  unread: '沒有待讀的文章。',
  reading: '沒有正在精讀的文章。',
  archived: '還沒有歸檔的文章。',
  all: '還沒有文章。',
};

export function ArticlesPage() {
  const articles = useArticles((s) => s.items);
  const tags = useTags((s) => s.items);
  const [view, setView] = useState<View>('unread');
  const { openId, open, close } = useOpenItem();
  const opened = articles.find((a) => a.id === openId);
  const by = (v: View) => (v === 'all' ? articles : articles.filter((a) => a.status === v));
  const { filtered, filterKey, isFiltering, bar } = useListFilter(by(view), tags, (a) => [a.title, a.url, htmlToText(a.noteHtml)].join('\n'));
  const newestFirst = [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const { visible, more } = useShowMore(newestFirst, `${view} ${filterKey}`);

  const { loading, notice } = usePageTitles();
  // 剛收藏、從手機分享或離線時收藏的，都在這裡補上標題
  const untitled = untitledArticles(articles).map((a) => a.id).join();
  useEffect(() => {
    if (untitled) void fillArticleTitles();
  }, [untitled]);

  const add = async (text: string) => {
    const input = parseArticleInput(text);
    if (!input) throw new Error('找不到網址。請貼上文章網址，也可以連同標題一起貼。');
    await addArticle(input);
    setView('unread'); // 確保看得到剛收藏的文章
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">文章</h1>
      <div className="mt-6">
        <QuickAddForm label="文章網址" onAdd={add} />
        {notice && (
          <p role="status" className="mt-2 text-sm text-muted">
            沒辦法自動帶入標題：{notice}
            <Link to="/settings" className="ml-1 inline-flex min-h-11 items-center text-accent">前往設定</Link>
          </p>
        )}
      </div>
      {articles.length === 0 ? (
        <p className="mt-8 text-muted">還沒有文章。看到想讀的，把網址貼進來就好，標題可以一起貼，也可以之後再改。</p>
      ) : (
        <>
          <div className="mt-4">
            <Segmented
              label="文章狀態"
              options={[...ARTICLE_STATUSES, { value: 'all' as const, label: '全部' }].map((s) => ({ ...s, count: by(s.value).length }))}
              value={view}
              onChange={setView}
            />
          </div>
          <div className="mt-2">
            <FilterBar label="搜尋文章" {...bar} />
          </div>
          {newestFirst.length === 0 ? (
            <p className="mt-6 text-muted">{isFiltering ? '沒有符合的文章。' : EMPTY[view]}</p>
          ) : (
            <>
              <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
                {visible.map((a) => (
                  <ArticleRow key={a.id} article={a} loading={loading === a.id} showStatus={view === 'all'} onOpen={() => open(a.id)} />
                ))}
              </ul>
              {more}
            </>
          )}
        </>
      )}
      {opened && (
        <Drawer title="文章" onClose={close}>
          <ArticleDetail key={opened.id} article={opened} onDone={close} />
        </Drawer>
      )}
    </div>
  );
}

function ArticleRow({ article, loading, showStatus, onOpen }: { article: Article; loading: boolean; showStatus: boolean; onOpen: () => void }) {
  const href = toHttpUrl(article.url); // 匯入的資料也再檢查一次，避免開啟危險網址
  return (
    <li className="flex items-stretch">
      <button type="button" onClick={onOpen} className="min-h-12 min-w-0 flex-1 py-3 pl-4 text-left">
        <span className="line-clamp-2 break-words">{article.title}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted empty:hidden">
          {loading && <span>正在讀取標題…</span>}
          {showStatus && <span>{articleStatusLabel(article.status)}</span>}
          {href && <span className="min-w-0 truncate">{siteName(href)}</span>}
          <TagLabels tagIds={article.tagIds} />
          {article.noteHtml && <NotebookText size={14} role="img" aria-label="有筆記" />}
        </span>
      </button>
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          aria-label={`開啟原文 ${article.title}`}
          className="flex w-12 shrink-0 items-center justify-center text-muted hover:text-text"
        >
          <ExternalLink size={18} aria-hidden />
        </a>
      )}
    </li>
  );
}
