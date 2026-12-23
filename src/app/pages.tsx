import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { NAV, TAB_PATHS, type NavItem } from './nav';
import { useTheme, type Theme } from './theme';

/** 尚未完成的頁面：說明之後會有什麼、在哪一步開放 */
export function ComingPage({ item }: { item: NavItem }) {
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">{item.label}</h1>
      <p className="mt-3 text-muted">{item.about}</p>
      <p className="mt-6 inline-block rounded-lg bg-raised px-3 py-2 text-sm">
        尚未開放，預計在 {item.ready}
      </p>
    </div>
  );
}

/** 手機的「更多」：列出底部導覽放不下的頁面 */
export function MorePage() {
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">更多</h1>
      {NAV.map((group) => (
        <section key={group.title} className="mt-6">
          <h2 className="text-sm text-muted">{group.title}</h2>
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface">
            {group.items
              .filter((item) => !TAB_PATHS.includes(item.path))
              .map((item) => (
                <li key={item.path}>
                  <Link to={item.path} className="flex min-h-12 items-center gap-3 px-4">
                    <item.icon size={20} aria-hidden className="shrink-0 text-muted" />
                    <span className="flex-1">{item.label}</span>
                    <ChevronRight size={18} aria-hidden className="shrink-0 text-muted" />
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const THEMES: { value: Theme; label: string }[] = [
  { value: 'dark', label: '深色' },
  { value: 'light', label: '亮色' },
];

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">設定</h1>
      <fieldset className="mt-6">
        <legend className="text-lg font-semibold">主題</legend>
        <div className="mt-3 flex gap-3">
          {THEMES.map((t) => (
            <label
              key={t.value}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line-strong px-4 has-checked:border-accent has-checked:bg-raised"
            >
              <input
                type="radio"
                name="theme"
                checked={theme === t.value}
                onChange={() => setTheme(t.value)}
                className="size-4 accent-accent"
              />
              {t.label}
            </label>
          ))}
        </div>
      </fieldset>
      <section className="mt-8">
        <h2 className="text-lg font-semibold">設計基準</h2>
        <Link to="/style-guide" className="mt-1 inline-flex min-h-11 items-center text-accent underline underline-offset-4">
          查看色彩與元件樣式
        </Link>
      </section>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">找不到這個頁面</h1>
      <Link to="/" className="mt-3 inline-flex min-h-11 items-center text-accent underline underline-offset-4">
        回到今日
      </Link>
    </div>
  );
}
