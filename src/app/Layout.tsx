import { useEffect } from 'react';
import { ArrowRight, Ellipsis, Plus } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useLoadErrors } from '@/core/store';
import { useSync } from '@/core/sync/config';
import { openCapture, QuickCapture } from '@/features/capture/QuickCapture';
import { useShortcut } from '@/ui/keyboard';
import { Toaster } from '@/ui/toast';
import { Jump, JUMP_KEYS, openJump } from './Jump';
import { FocusLabel, TimerStatus } from './TimerStatus';
import { InboxCount } from './InboxCount';
import { ALL_ITEMS, NAV, TAB_PATHS, TABS, type NavItem } from './nav';

const TITLES: Record<string, string> = Object.fromEntries(
  ALL_ITEMS.map((i) => [i.path, i.label]),
);

/** 整體版型：768px 以上是側邊欄，以下是底部導覽 */
export function Layout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useShortcut('/', 'Slash', () => {
    void navigate('/search');
    // 已經在搜尋頁時，直接回到輸入框
    document.querySelector<HTMLInputElement>('main [role=search] input')?.focus();
  });

  useEffect(() => {
    // 大括號不能省：新版瀏覽器的 scrollTo 會回傳 Promise，React 會誤認為清理函式
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="md:flex">
      <Sidebar />
      <main className="min-w-0 flex-1 px-4 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-10 md:py-10">
        <LoadErrors />
        <SyncAlert />
        <Outlet />
      </main>
      <TimerStatus title={TITLES[pathname] ? `${TITLES[pathname]}｜成長 OS` : '成長 OS'} />
      <QuickCapture />
      <Jump />
      <Toaster />
      <BottomNav pathname={pathname} />
    </div>
  );
}

/** 同步出問題時才出現；一時的網路不穩不會打擾 */
function SyncAlert() {
  const { error, needsAttention } = useSync();
  if (!error || !needsAttention) return null;
  return (
    <div role="alert" className="mb-6 max-w-2xl rounded-lg border border-warning bg-surface p-4 text-sm">
      <p>同步沒有完成，資料仍保留在這台裝置。{error}</p>
      <Link to="/settings" className="mt-1 inline-flex min-h-11 items-center text-accent">前往設定</Link>
    </div>
  );
}

function LoadErrors() {
  const errors = useLoadErrors();
  if (errors.length === 0) return null;
  return (
    <div role="alert" className="mb-6 max-w-2xl rounded-lg border border-danger bg-surface p-4 text-sm">
      {[...new Set(errors.map((e) => e.message))].map((message) => (
        <p key={message}>{message}</p>
      ))}
    </div>
  );
}

function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface md:flex">
      <div className="p-4">
        <p className="px-2 font-semibold">成長 OS</p>
        <button
          type="button"
          onClick={openCapture}
          aria-keyshortcuts="c"
          className="mt-4 w-full flex min-h-10 items-center justify-center gap-2 rounded-lg bg-accent font-medium text-on-accent hover:opacity-90"
        >
          <Plus size={18} aria-hidden />
          快速記錄
          <kbd aria-hidden className="rounded border border-current px-1.5 font-sans text-xs opacity-70">C</kbd>
        </button>
        <button
          type="button"
          onClick={openJump}
          aria-keyshortcuts={JUMP_KEYS === '⌘K' ? 'Meta+K' : 'Control+K'}
          className="mt-2 flex min-h-9 w-full items-center gap-3 rounded-lg px-2 text-[15px] text-muted hover:bg-raised hover:text-text"
        >
          <ArrowRight size={18} aria-hidden className="shrink-0" />
          <span className="flex-1 text-left">快速跳轉</span>
          <kbd aria-hidden className="rounded border border-line-strong px-1.5 font-sans text-xs">{JUMP_KEYS}</kbd>
        </button>
      </div>
      <nav aria-label="主選單" className="flex-1 overflow-y-auto px-4 pb-4">
        {NAV.map((group, i) => (
          <section key={group.title} className={i > 0 ? 'mt-4' : ''}>
            {/* 第一組不需要標題，位置本身就說明了用途 */}
            <h2 className={i > 0 ? 'px-2 pb-1 text-sm text-muted' : 'sr-only'}>{group.title}</h2>
            <ul>
              {group.items.map((item) => (
                <li key={item.path}>
                  <SidebarLink item={item} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
    </aside>
  );
}

function SidebarLink({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.path}
      end={item.path === '/'}
      className={({ isActive }) =>
        `flex min-h-9 items-center gap-3 rounded-lg px-2 text-[15px] ${
          isActive ? 'bg-raised font-medium text-text' : 'text-muted hover:bg-raised hover:text-text'
        }`
      }
    >
      <item.icon size={18} aria-hidden className="shrink-0" />
      <span className="flex-1">{item.path === '/focus' ? <FocusLabel label={item.label} /> : item.label}</span>
      {item.path === '/inbox' && <InboxCount />}
      {item.path === '/search' && (
        <kbd aria-hidden className="rounded border border-line-strong px-1.5 font-sans text-xs text-muted">/</kbd>
      )}
    </NavLink>
  );
}

const tabClass = (active: boolean) =>
  `flex h-16 flex-col items-center justify-center gap-1 text-xs ${active ? 'text-accent' : 'text-muted'}`;

function BottomNav({ pathname }: { pathname: string }) {
  // 不在底部導覽上的頁面都歸在「更多」底下
  const inMore = !TAB_PATHS.includes(pathname);
  const tab = (item: NavItem) => (
    <NavLink
      key={item.path}
      to={item.path}
      end={item.path === '/'}
      className={({ isActive }) => tabClass(isActive)}
    >
      <item.icon size={22} aria-hidden />
      {item.path === '/focus' ? <FocusLabel label={item.label} /> : item.label}
    </NavLink>
  );

  return (
    <nav
      aria-label="底部導覽"
      className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {TABS.left.map(tab)}
      <button type="button" onClick={openCapture} aria-label="快速記錄" className="flex h-16 items-center justify-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-accent text-on-accent">
          <Plus size={24} aria-hidden />
        </span>
      </button>
      {TABS.right.map(tab)}
      <Link to="/more" aria-current={pathname === '/more' ? 'page' : undefined} className={tabClass(inMore)}>
        <Ellipsis size={22} aria-hidden />
        更多
      </Link>
    </nav>
  );
}
