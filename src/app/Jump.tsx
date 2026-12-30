import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  CirclePlus, CornerDownLeft, LayoutTemplate, ListChecks, Moon, Pause, Play, Plus, RefreshCw, Search, Sun, Timer, WalletCards, type LucideIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { create } from 'zustand';
import { dueCards } from '@/core/services/cards';
import { SEARCH_TYPES, useSearchItems } from '@/core/services/search';
import { addQuickTask } from '@/core/services/tasks';
import { useCards } from '@/core/store';
import { useSync } from '@/core/sync/config';
import { syncNow } from '@/core/sync/engine';
import { useTimerSettings } from '@/core/timer/settings';
import { pauseTimer, resumeTimer, startTimer, useTimer } from '@/core/timer/timer';
import { describeDue, toDateKey } from '@/core/utils/date';
import { parseQuick } from '@/core/utils/quickParse';
import { matchesNormalized, normalize } from '@/core/utils/search';
import { isCapturing, openCapture } from '@/features/capture/QuickCapture';
import { Marked, SEARCH_ICONS, useSearchState } from '@/features/search/SearchPage';
import { Dialog } from '@/ui/Dialog';
import { isComposing } from '@/ui/keyboard';
import { showToast } from '@/ui/toast';
import { ALL_ITEMS } from './nav';
import { useTheme } from './theme';

const useJump = create(() => ({ open: false }));
export const openJump = () => useJump.setState({ open: true });
const close = () => useJump.setState({ open: false });

const isApple = /Mac|iPhone|iPad/.test(navigator.platform);
export const JUMP_KEYS = isApple ? '⌘K' : 'Ctrl K';

/** 放在版型裡一次即可。打字中、抽屜開著時也能用；所有欄位都是邊打邊存，離開不會遺失內容 */
export function Jump() {
  const open = useJump((s) => s.open);
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      // 注音輸入法下 key 會變成注音符號，所以也看實體按鍵。Mac 的 Ctrl+K 是刪到行尾，不能搶走
      if (e.key.toLowerCase() !== 'k' && e.code !== 'KeyK') return;
      if (!(isApple ? e.metaKey : e.ctrlKey) || e.altKey || e.shiftKey) return;
      e.preventDefault();
      if (e.repeat || isCapturing()) return;
      useJump.setState((s) => ({ open: !s.open }));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  return open ? <JumpDialog /> : null;
}

interface Option {
  id: string;
  icon: LucideIcon;
  title: string;
  /** 不顯示，但打了也找得到，例如英文 */
  alias?: string;
  info?: string;
  run: () => void;
}

const MAX_ITEMS = 8;
const RECENT = 5;

/** 開頭就符合的排前面，只有別名符合的排最後；不符合時回傳 -1 */
function rank({ title, alias = '' }: Pick<Option, 'title' | 'alias'>, query: string): number {
  const name = normalize(title);
  if (name.startsWith(normalize(query))) return 0;
  if (matchesNormalized(name, query)) return 1;
  return matchesNormalized(`${name} ${normalize(alias)}`, query) ? 2 : -1;
}

function pick(options: Option[], query: string): Option[] {
  return options
    .map((option) => ({ option, order: rank(option, query) }))
    .filter((x) => x.order >= 0)
    .sort((a, b) => a.order - b.order)
    .map((x) => x.option);
}

function JumpDialog() {
  const id = useId();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const text = query.trim();
  const search = useDeferredValue(text); // 資料很多時，打字不用等結果

  const commands = useCommands();
  const items = useSearchItems();
  const go = (to: string) => void navigate(to, { state: { canGoBack: true } });

  const pages = useMemo(
    (): Option[] => [
      ...ALL_ITEMS.map((x) => ({ id: x.path, icon: x.icon, title: x.label, alias: x.path === '/' ? 'today home 首頁' : `${x.path.slice(1)} ${x.path === '/products' ? 'money 副業 收支 記帳' : ''}`, run: () => go(x.path) })),
      { id: '/projects/templates', icon: LayoutTemplate, title: '專案範本', alias: 'templates', run: () => go('/projects/templates') },
    ],
    // go 只用到 navigate
    [navigate],
  );
  const content = useMemo((): Option[] => {
    const found = search
      ? items
          .map((item) => ({ item, order: rank(item, search) }))
          .filter((x) => x.order >= 0)
          .sort((a, b) => a.order - b.order) // 同樣符合時，維持最近更新的在前
          .slice(0, MAX_ITEMS)
          .map((x) => x.item)
      : items.slice(0, RECENT);
    return found.map((item) => ({
      id: item.id, icon: SEARCH_ICONS[item.type], title: item.title, run: () => go(item.to),
      info: [SEARCH_TYPES.find((t) => t.value === item.type)!.label, item.info].filter(Boolean).join('・'),
    }));
  }, [items, search, navigate]);

  const parsed = parseQuick(text);
  const others: Option[] = text
    ? [
        {
          id: 'search', icon: Search, title: `搜尋所有內容「${text}」`,
          run: () => {
            useSearchState.setState({ query: text, type: 'all', tagIds: [] });
            go('/search');
          },
        },
        {
          id: 'add', icon: CirclePlus, title: `新增待辦「${parsed.text || text}」`,
          info: [parsed.dueDate && describeDue(parsed.dueDate).label, ...parsed.tags.map((t) => `#${t}`)].filter(Boolean).join('・'),
          run: () =>
            void addQuickTask(parsed).then(
              (task) => showToast(`已新增「${task.title}」`, { label: '查看', run: async () => go(`/tasks?open=${task.id}`) }),
              (e: Error) => showToast(e.message),
            ),
        },
      ]
    : [];

  const groups = (
    text
      ? [
          { label: '頁面與動作', options: pick([...pages, ...commands], text) },
          { label: '內容', options: content },
          { label: '其他', options: others },
        ]
      : [
          { label: '動作', options: commands },
          { label: '最近更新', options: content },
          { label: '頁面', options: pages },
        ]
  ).filter((g) => g.options.length > 0);
  const flat = groups.flatMap((g) => g.options);
  const current = Math.min(active, flat.length - 1);
  const optionId = (option: Option) => `${id}-${option.id}`;

  const choose = (option: Option) => {
    close();
    option.run();
  };
  const move = (next: number) => {
    const index = (next + flat.length) % flat.length;
    setActive(index);
    // 選到第一項時連同分組標題一起露出來
    const target = index === 0 ? list.current?.firstElementChild : document.getElementById(optionId(flat[index]!));
    target?.scrollIntoView?.({ block: index === 0 ? 'start' : 'nearest' });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (isComposing(e)) return; // 選字時的方向鍵與 Enter 留給輸入法
    if (e.key === 'ArrowDown') move(current + 1);
    else if (e.key === 'ArrowUp') move(current - 1);
    else if (e.key === 'Enter') choose(flat[current]!);
    else return;
    e.preventDefault();
  };

  let index = -1;
  return (
    <Dialog
      labelledBy={`${id}-title`}
      onClose={close}
      className="mx-auto mt-[calc(1rem+env(safe-area-inset-top))] mb-auto w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-xl border border-line-strong md:mt-[12vh]"
    >
      <h2 id={`${id}-title`} className="sr-only">快速跳轉</h2>
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search size={18} aria-hidden className="shrink-0 text-muted" />
        <input
          data-autofocus
          role="combobox"
          aria-expanded
          aria-controls={`${id}-list`}
          aria-activedescendant={optionId(flat[current]!)}
          aria-autocomplete="list"
          aria-label="要去哪裡，或做什麼"
          placeholder="要去哪裡，或做什麼？"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            list.current?.scrollTo?.({ top: 0 });
          }}
          onKeyDown={onKeyDown}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          className="min-h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        />
      </div>
      <div ref={list} id={`${id}-list`} role="listbox" aria-label="結果" className="max-h-[min(26rem,60dvh)] overflow-y-auto p-2">
        {groups.map((group) => (
          <div key={group.label} role="group" aria-label={group.label} className="not-first:mt-2">
            <p aria-hidden className="px-2 py-1 text-sm text-muted">{group.label}</p>
            {group.options.map((option) => {
              const at = ++index;
              const selected = at === current;
              return (
                <div
                  key={option.id}
                  id={optionId(option)}
                  role="option"
                  aria-selected={selected}
                  onMouseMove={() => at !== current && setActive(at)}
                  onClick={() => choose(option)}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 ${selected ? 'bg-raised' : ''}`}
                >
                  <option.icon size={18} aria-hidden className="shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 truncate"><Marked text={option.title} query={option.id === 'add' || option.id === 'search' ? '' : text} /></span>
                  {option.info && <span className="max-w-[40%] shrink-0 truncate text-sm text-muted">{option.info}</span>}
                  {selected && <CornerDownLeft size={16} aria-hidden className="shrink-0 text-muted" />}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </Dialog>
  );
}

/** 依目前狀態列出能做的事，不能做的不顯示 */
function useCommands(): Option[] {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const phase = useTimer((s) => s.timer.phase);
  const minutes = useTimerSettings((s) => s.focusMinutes);
  const canSync = useSync((s) => s.config !== null && !s.config.paused);
  const due = dueCards(useCards((s) => s.items), toDateKey(new Date())).length;

  const focus: Option =
    phase === 'running' ? { id: 'pause', icon: Pause, title: '暫停計時', alias: 'pause focus 專注', run: pauseTimer }
    : phase === 'paused' ? { id: 'resume', icon: Play, title: '繼續計時', alias: 'resume focus 專注', run: resumeTimer }
    : {
        id: 'focus', icon: Timer, title: '開始專注', alias: 'focus start timer 蕃茄鐘 番茄鐘 計時', info: `${minutes} 分鐘`,
        run: () => {
          startTimer('focus', minutes, { taskId: null, projectId: null });
          void navigate('/focus');
        },
      };
  return [
    { id: 'capture', icon: Plus, title: '快速記錄', alias: 'capture new 新增 靈感', run: openCapture },
    focus,
    { id: 'setup', icon: ListChecks, title: '規劃這一週', alias: 'plan week 每週規劃', run: () => void navigate('/plan/setup') },
    ...(due > 0 ? [{ id: 'review', icon: WalletCards, title: '複習語言卡片', alias: 'review cards 單字', info: `${due} 張`, run: () => void navigate('/cards?review') }] : []),
    ...(canSync
      ? [{
          id: 'sync', icon: RefreshCw, title: '立即同步', alias: 'sync 更新',
          run: () =>
            void syncNow().then(() => {
              const { error } = useSync.getState();
              showToast(error ? `同步沒有完成。${error}` : '同步完成');
            }),
        }]
      : []),
    {
      id: 'theme', icon: theme === 'dark' ? Sun : Moon, title: theme === 'dark' ? '切換成亮色' : '切換成深色',
      alias: 'theme dark light 主題', run: toggleTheme,
    },
  ];
}
