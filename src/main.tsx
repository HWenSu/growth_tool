import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { enableOffline } from '@/app/offline';
import { receiveShare } from '@/app/share';
import { watchForUpdate } from '@/app/update';
import { purgeExpiredImages } from '@/core/images/purge';
import { loadAll } from '@/core/store';
import { startAutoSync } from '@/core/sync/engine';
import '@/styles/index.css';

const container = document.getElementById('root')!;
// 平常一瞬間就讀完；真的比較久時才說明，避免看起來像沒有資料
const slow = setTimeout(() => (container.textContent = '資料載入中…'), 800);

void loadAll()
  .then(() => {
    clearTimeout(slow);
    container.textContent = '';
    createRoot(container).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    // 清理失敗不影響使用，下次啟動會再試
    purgeExpiredImages().catch(() => {});
    return receiveShare();
  })
  .then(startAutoSync);
enableOffline();
watchForUpdate();
// 請瀏覽器不要在空間不足時自動清掉資料；不支援或被拒絕時照常使用
navigator.storage?.persist?.().catch(() => {});
