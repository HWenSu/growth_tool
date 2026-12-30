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
      <Extras config={config} />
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

/** 需要更新試算表程式的選用功能 */
function Extras({ config }: { config: SyncConfig }) {
  return (
    <div className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
      <details>
        <summary className="cursor-pointer px-4 py-3">更新試算表的程式（請用電腦）</summary>
        <p className="px-4 pb-3 text-sm text-muted">更新後，收藏網址會自動帶入標題，也能使用每週自動備份與下方的選用功能。請依照順序，先重新授權再部署，同步才不會中斷。</p>
        <ol className="list-decimal space-y-3 pr-4 pb-4 pl-9">
          <li>
            打開連接的試算表，選「擴充功能 → Apps Script」，把原本的程式碼全部換成新的，然後儲存。
            <Button className="mt-2 block" onClick={() => copy(script, '已複製程式碼')}>複製新的程式碼</Button>
          </li>
          <li>上方的函式選單選 setup，按「執行」並重新授權。新版會多要求幾項權限：連到外部網站（讀取標題）、寄信、日曆與排程。金鑰不會改變。</li>
          <li>按「部署 → 管理部署作業」，點鉛筆圖示，版本選「新版本」後部署。網址不會改變，其他裝置不用重新連線。</li>
        </ol>
      </details>
      <details>
        <summary className="cursor-pointer px-4 py-3">每日摘要 Email 與 Google 日曆（請用電腦）</summary>
        <ol className="list-decimal space-y-3 pr-4 pb-4 pl-9">
          <li>先完成上方「更新試算表的程式」。</li>
          <li>想要每日摘要，就在函式選單選 enableDailyEmail 並執行。之後每天早上 7 點多會寄到你自己的 Google 信箱。</li>
          <li>想要日曆，就執行 enableCalendar。截止日與里程碑會放進新的「成長 OS」日曆，每小時更新一次。</li>
        </ol>
        <p className="px-4 pb-4 text-sm text-muted">不想用時，執行 disableDailyEmail 或 disableCalendar。日曆只會顯示，在日曆上修改不會傳回這裡。</p>
      </details>
      <details>
        <summary className="cursor-pointer px-4 py-3">從手機的分享選單存進來</summary>
        <div className="space-y-3 px-4 pb-4">
          <p>有網址的會收進待讀，其他的存到收件匣。</p>
          <h3 className="font-semibold">Android</h3>
          <p>用 Chrome 把這個網站「加到主畫面」並安裝，分享選單就會出現「成長 OS」。之前已經安裝過的，可能要移除圖示再安裝一次。</p>
          <h3 className="font-semibold">iPhone</h3>
          <ol className="list-decimal space-y-3 pl-5">
            <li>先完成上方「更新試算表的程式」。</li>
            <li>打開「捷徑」App 建立新捷徑，加入「取得 URL 內容」這個動作。</li>
            <li>
              網址貼上部署網址。
              <Button className="mt-2 block" onClick={() => copy(config.url, '已複製部署網址')}>複製部署網址</Button>
            </li>
            <li>
              展開動作，方法選 POST，要求內文選 JSON，新增三個文字欄位：action 填 capture，text 選「捷徑輸入」，key 貼上金鑰。
              <Button className="mt-2 block" onClick={() => copy(config.key, '已複製金鑰，請只貼在自己的捷徑裡')}>複製金鑰</Button>
            </li>
            <li>在捷徑的詳細資訊打開「在分享表單中顯示」，之後分享時就能選它。下次同步時內容會出現在這裡。</li>
          </ol>
          <p className="text-sm text-muted">金鑰等同密碼，請不要把這個捷徑分享給別人。</p>
        </div>
      </details>
    </div>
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
