import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { callApi, type BackupStatus } from '@/core/sync/api';
import { readConfig, useSync } from '@/core/sync/config';
import { Button } from '@/ui/Button';

/** 超過這麼久沒有新的備份，代表自動執行可能失敗了 */
const LATE_MS = 9 * 86_400_000;

/** 由試算表的 Apps Script 執行，不用打開這個網站也會備份 */
export function WeeklyBackup() {
  const url = useSync((s) => s.config?.url);
  return (
    <div className="mt-6">
      <h3 className="font-medium">每週自動備份</h3>
      {url ? <Controls key={url} /> : (
        <p className="mt-1 text-sm text-muted">連接同步後，可以每週自動存一份到你的 Google 雲端硬碟。</p>
      )}
    </div>
  );
}

function Controls() {
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [busy, setBusy] = useState<'load' | 'on' | 'off' | 'now' | null>('load');
  const [error, setError] = useState('');

  const run = useCallback(async (command: 'status' | 'on' | 'off' | 'now') => {
    setBusy(command === 'status' ? 'load' : command);
    setError('');
    try {
      const config = readConfig();
      if (config) setStatus(await callApi(config, 'weeklyBackup', { command }));
    } catch (e) {
      setError((e as Error).message.replace('，稍後會自動重試', '')); // 這裡要自己再按一次
    }
    setBusy(null);
  }, []);
  useEffect(() => void run('status'), [run]);

  const late = status?.enabled && (!status.lastAt || Date.now() - Date.parse(status.lastAt) > LATE_MS);
  return (
    <>
      <p className="mt-1 text-sm text-muted">
        每週日凌晨把試算表上的全部文字資料存成一個檔案，放在 Google 雲端硬碟，保留最近 8 份。圖片已經另外存在雲端硬碟，不會重複備份。
      </p>
      <div aria-live="polite">
        {busy === 'load' && <p className="mt-3 text-sm text-muted">讀取狀態中…</p>}
        {(busy === 'on' || busy === 'now') && <p className="mt-3 text-sm text-muted">備份中，可能需要一分鐘…</p>}
        {status && !busy && (
          <p className="mt-3 text-sm">
            {status.enabled ? '已開啟' : '還沒開啟'}
            {status.lastAt && `，上次備份：${format(new Date(status.lastAt), 'yyyy/MM/dd HH:mm')}`}
          </p>
        )}
        {late && !busy && <p className="mt-1 text-sm text-warning">已經超過一週沒有新的備份，請按「立即備份」試試。</p>}
      </div>
      {error && (
        <div role="alert" className="mt-3 text-sm text-danger">
          <p>{error}</p>
          <p className="mt-1 text-muted">更新程式的步驟在上方「同步」的「更新試算表的程式」。</p>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {error && !status && <Button disabled={busy !== null} onClick={() => void run('status')}>再試一次</Button>}
        {status && !status.enabled && <Button disabled={busy !== null} onClick={() => void run('on')}>開啟每週備份</Button>}
        {status?.enabled && (
          <>
            <Button disabled={busy !== null} onClick={() => void run('now')}>立即備份</Button>
            <Button disabled={busy !== null} onClick={() => void run('off')}>關閉</Button>
          </>
        )}
        {status?.folderUrl && (
          <a href={status.folderUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-accent">
            打開備份資料夾
          </a>
        )}
      </div>
      {status?.lastAt && <p className="mt-2 text-sm text-muted">要還原時，從資料夾下載檔案，再按上方的「從檔案匯入」。</p>}
    </>
  );
}
