import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { format } from 'date-fns';
import { countItems, createBackup, parseBackup, restoreBackup, type Backup } from '@/core/backup';
import { listSnapshots, readSnapshot } from '@/core/backup/snapshots';
import { COLLECTIONS } from '@/core/store';

const LAST_EXPORT_KEY = 'growth-os:lastExport';
const formatTime = (iso: string) => format(new Date(iso), 'yyyy/MM/dd HH:mm');
const messageOf = (error: unknown) => (error instanceof Error ? error.message : '發生未知錯誤。');

const secondary =
  'min-h-11 rounded-lg border border-line-strong px-4 hover:bg-raised disabled:opacity-50';

interface Pending {
  backup: Backup;
  rows: { label: string; now: number; next: number }[];
}

export function BackupSection() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [snapshots, setSnapshots] = useState<string[]>([]);
  const [lastExport, setLastExport] = useState(() => localStorage.getItem(LAST_EXPORT_KEY));

  const refreshSnapshots = () => listSnapshots().then(setSnapshots, () => setSnapshots([]));
  useEffect(() => void refreshSnapshots(), []);

  /** 統一處理「執行中」與錯誤訊息 */
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setNotice(null);
    try {
      await action();
    } catch (error) {
      setNotice({ tone: 'error', text: messageOf(error) });
    } finally {
      setBusy(false);
    }
  };

  const exportFile = () =>
    run(async () => {
      const backup = await createBackup();
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `growth-os-${format(new Date(backup.exportedAt), 'yyyyMMdd-HHmm')}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setLastExport(backup.exportedAt);
      setNotice({ tone: 'ok', text: '已產生備份檔，請確認檔案有出現在下載項目中。' });
      try {
        localStorage.setItem(LAST_EXPORT_KEY, backup.exportedAt);
      } catch {
        // 空間滿時記不下時間，但備份檔已經產生，不算失敗
      }
    });

  const preview = async (backup: Backup) => {
    const now = countItems((await createBackup()).collections);
    const next = countItems(backup.collections);
    setPending({
      backup,
      rows: COLLECTIONS.map(({ name, label }) => ({
        label, now: now[name] ?? 0, next: next[name] ?? 0,
      })).filter((row) => row.now > 0 || row.next > 0),
    });
  };

  const chooseFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // 讓同一個檔案可以再選一次
    if (!file) return;
    setPending(null);
    void run(async () => preview(parseBackup(await file.text())));
  };

  const chooseSnapshot = (time: string) =>
    run(async () => {
      const snapshot = await readSnapshot(time);
      if (!snapshot) throw new Error('找不到這份自動備份。');
      await preview(snapshot);
    });

  const confirm = (backup: Backup) =>
    run(async () => {
      try {
        await restoreBackup(backup);
        setPending(null);
        setNotice({ tone: 'ok', text: '匯入完成。原本的資料已保留在下方的自動備份。' });
      } finally {
        await refreshSnapshots();
      }
    });

  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">備份</h2>
      <p className="mt-1 text-sm text-muted">
        {lastExport ? `上次匯出：${formatTime(lastExport)}` : '還沒有匯出過備份'}
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={exportFile}
          className="min-h-11 rounded-lg bg-accent px-4 font-medium text-on-accent hover:opacity-90 disabled:opacity-50"
        >
          匯出全部資料
        </button>
        <button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className={secondary}>
          從檔案匯入
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          aria-label="選擇備份檔"
          onChange={chooseFile}
          className="hidden"
        />
      </div>

      <div aria-live="polite">
        {busy && <p className="mt-3 text-sm text-muted">處理中…</p>}
        {notice && (
          <p className={`mt-3 text-sm ${notice.tone === 'ok' ? 'text-success' : 'text-danger'}`}>{notice.text}</p>
        )}
      </div>

      {pending && (
        <div className="mt-4 rounded-xl border border-line-strong bg-surface p-4">
          <h3 className="font-semibold">用 {formatTime(pending.backup.exportedAt)} 的備份取代目前資料？</h3>
          {pending.rows.length === 0 ? (
            <p className="mt-2 text-sm text-muted">目前和備份裡都沒有資料。</p>
          ) : (
            <table className="mt-3 w-full text-sm">
              <thead className="text-muted">
                <tr>
                  <th className="py-1 text-left font-normal">項目</th>
                  <th className="py-1 text-right font-normal">目前</th>
                  <th className="py-1 text-right font-normal">匯入後</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {pending.rows.map((row) => (
                  <tr key={row.label} className="border-t border-line">
                    <td className="py-2">{row.label}</td>
                    <td className="py-2 text-right">{row.now}</td>
                    <td className={`py-2 text-right ${row.next < row.now ? 'text-warning' : ''}`}>{row.next}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-3 text-sm text-muted">匯入前會先自動備份目前的資料。</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => confirm(pending.backup)}
              className="min-h-11 rounded-lg bg-accent px-4 font-medium text-on-accent hover:opacity-90 disabled:opacity-50"
            >
              取代目前資料
            </button>
            <button type="button" disabled={busy} onClick={() => setPending(null)} className={secondary}>
              取消
            </button>
          </div>
        </div>
      )}

      {snapshots.length > 0 && (
        <div className="mt-6">
          <h3 className="font-medium">自動備份</h3>
          <p className="mt-1 text-sm text-muted">每次匯入前的資料，保留最近 3 份</p>
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface">
            {snapshots.map((time) => (
              <li key={time} className="flex min-h-12 items-center justify-between gap-3 pl-4">
                <span className="text-sm tabular-nums">{formatTime(time)}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => chooseSnapshot(time)}
                  aria-label={`還原 ${formatTime(time)} 的自動備份`}
                  className="min-h-12 px-4 text-sm text-accent disabled:opacity-50"
                >
                  還原
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
