import { showToast } from '@/ui/toast';

const CHECK_MS = 10 * 60_000;
const entryOf = (html: string) => /assets\/index-[\w-]+\.js/.exec(html)?.[0];

/**
 * 加到主畫面的程式可能好幾天都沒有重新載入，一直停在舊版。
 * 切回來時比對網站上的版本，不同就提示重新整理。
 */
export function watchForUpdate(): void {
  const current = entryOf(document.documentElement.innerHTML);
  if (!current) return; // 開發環境沒有打包過的檔案
  let checkedAt = 0;
  let announced = '';
  const check = async () => {
    if (document.hidden || Date.now() - checkedAt < CHECK_MS) return;
    checkedAt = Date.now();
    try {
      const latest = entryOf(await (await fetch('./', { cache: 'no-store' })).text());
      if (!latest || latest === current || latest === announced) return;
      announced = latest;
      showToast('有新版本可以使用', { label: '更新', run: async () => location.reload() });
    } catch {
      // 離線時下次再檢查
    }
  };
  document.addEventListener('visibilitychange', () => void check());
  void check();
}
