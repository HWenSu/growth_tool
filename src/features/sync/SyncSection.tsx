import { useState, type FormEvent } from 'react';
import script from '../../../gas/Code.gs?raw';
import { checkUrl, parseConnectCode, toConnectCode, useSync, type SyncConfig } from '@/core/sync/config';
import { connect, disconnect, resumeSync, syncNow } from '@/core/sync/engine';
import { formatWhen } from '@/core/utils/date';
import { Button, inputClass } from '@/ui/Button';
import { showToast } from '@/ui/toast';

const copy = (text: string, message: string) =>
  navigator.clipboard.writeText(text).then(
    () => showToast(message),
    () => showToast('瀏覽器不允許複製，請改用電腦的瀏覽器操作。'),
  );

export function SyncSection() {
  const config = useSync((s) => s.config);
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">同步</h2>
      {!config ? <Connect /> : config.paused ? <Paused /> : <Connected config={config} />}
    </section>
  );
}

function Connected({ config }: { config: SyncConfig }) {
  const { phase, error, lastSyncedAt } = useSync();
  const [confirming, setConfirming] = useState(false);
  const syncing = phase === 'syncing';
  return (
    <>
      <p className="mt-1 text-sm text-muted" role="status">
        {syncing ? '同步中…' : lastSyncedAt ? `上次同步：${formatWhen(lastSyncedAt)}` : '還沒有完成過同步'}
      </p>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        <Button variant="primary" disabled={syncing} onClick={() => void syncNow()}>立即同步</Button>
        <Button onClick={() => copy(toConnectCode(config), '已複製連線碼，請在另一台裝置貼上')}>複製連線碼</Button>
        <Button variant="danger" onClick={() => setConfirming(true)}>中斷連線</Button>
      </div>
      <p className="mt-3 text-sm text-muted">
        編輯後會自動同步。要連接另一台裝置，在那台的設定頁貼上連線碼。連線碼等同密碼，請不要給別人。
      </p>
      {confirming && (
        <div className="mt-4 rounded-xl border border-line-strong bg-surface p-4">
          <p>中斷後，這台裝置不再同步。這台與試算表上的資料都會保留。</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button variant="danger" onClick={disconnect}>中斷連線</Button>
            <Button onClick={() => setConfirming(false)}>取消</Button>
          </div>
        </div>
      )}
    </>
  );
}

function Paused() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const resume = (mode: 'merge' | 'overwrite') => {
    setBusy(true);
    setError('');
    resumeSync(mode).catch((e: Error) => setError(e.message)).finally(() => setBusy(false));
  };
  return (
    <div className="mt-3 rounded-xl border border-line-strong bg-surface p-4">
      <h3 className="font-semibold">匯入備份後，同步已暫停</h3>
      <p className="mt-2 text-sm text-muted">
        合併會保留兩邊的資料，同一筆以較新的為準。以這台為準則會把其他裝置也變成這份備份的內容。
      </p>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        <Button variant="primary" disabled={busy} onClick={() => resume('merge')}>合併兩邊</Button>
        <Button disabled={busy} onClick={() => resume('overwrite')}>以這台為準</Button>
        <Button variant="danger" disabled={busy} onClick={disconnect}>中斷連線</Button>
      </div>
      {busy && <p role="status" className="mt-3 text-sm text-muted">處理中…</p>}
    </div>
  );
}

function Connect() {
  const [address, setAddress] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const code = parseConnectCode(address);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const target = code ?? { url: address.trim(), key: key.trim() };
    const problem = checkUrl(target.url) ?? (target.key ? null : '請貼上同步金鑰。');
    if (problem) return setError(problem);
    setBusy(true);
    setError('');
    try {
      await connect(target.url, target.key);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <>
      <p className="mt-1 text-sm text-muted">用你自己的 Google 試算表，讓手機和電腦的資料保持一致。</p>
      <details className="mt-3 rounded-xl border border-line bg-surface">
        <summary className="cursor-pointer px-4 py-3">第一次設定（請用電腦，約 5 分鐘）</summary>
        <ol className="list-decimal space-y-3 pr-4 pb-4 pl-9">
          <li>開啟一份 Google 試算表，可以是新的，也可以是現有的。程式只會新增自己的分頁。</li>
          <li>
            從選單選「擴充功能 → Apps Script」，刪掉原本的內容，貼上程式碼後儲存。如果裡面已經有你自己的程式，請改用一份新的試算表。
            <Button className="mt-2 block" onClick={() => copy(script, '已複製程式碼')}>複製程式碼</Button>
          </li>
          <li>
            上方的函式選單選 setup，按「執行」並同意授權。因為是你自己的程式，Google 會顯示「未經驗證」，選「進階 → 前往」即可繼續。
          </li>
          <li>從下方的執行記錄複製同步金鑰。</li>
          <li>
            按「部署 → 新增部署作業」，類型選「網頁應用程式」，執行身分選「我」，誰可以存取選「所有人」，部署後複製網址。
          </li>
        </ol>
      </details>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <label className="block text-sm">
          部署網址，或另一台裝置的連線碼
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className={`mt-2 ${inputClass}`}
          />
        </label>
        {!code && (
          <label className="block text-sm">
            同步金鑰
            <input
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              autoComplete="off"
              className={`mt-2 ${inputClass}`}
            />
          </label>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button type="submit" variant="primary" disabled={busy}>{busy ? '連線中…' : '連線並同步'}</Button>
      </form>
    </>
  );
}
