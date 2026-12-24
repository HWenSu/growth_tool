import { CloudOff, RefreshCw } from 'lucide-react';
import { Link } from 'react-router';
import { useSync } from '@/core/sync/config';
import { syncNow } from '@/core/sync/engine';
import { formatWhen } from '@/core/utils/date';

/**
 * 顯示上次同步的時間，點一下立即更新。
 * 沒有連接時也要說明，否則會以為資料已經同步；點了前往設定。
 * 背景同步時只轉動圖示、不換文字，避免一直閃動。
 */
export function SyncButton() {
  const { config, phase, error, lastSyncedAt } = useSync();
  if (!config) {
    return (
      <Link to="/settings" className="flex min-h-11 shrink-0 items-center gap-2 px-2 text-sm text-accent">
        <CloudOff size={16} aria-hidden />
        尚未連接同步
      </Link>
    );
  }
  const syncing = phase === 'syncing';
  const text =
    config.paused ? '同步已暫停'
    : error ? '同步失敗'
    : lastSyncedAt ? `已同步 ${formatWhen(lastSyncedAt).replace('今天 ', '')}`
    : syncing ? '同步中…'
    : '尚未同步';
  return (
    <button
      type="button"
      onClick={() => void syncNow()}
      disabled={syncing || config.paused}
      aria-label={`${text}，立即同步`}
      className={`flex min-h-11 shrink-0 items-center gap-2 px-2 text-sm tabular-nums ${error ? 'text-warning' : 'text-muted hover:text-text'}`}
    >
      <RefreshCw size={16} aria-hidden className={syncing ? 'animate-spin' : ''} />
      {text}
    </button>
  );
}
