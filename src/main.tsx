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

void loadAll().then(receiveShare).then(startAutoSync);
enableOffline();
watchForUpdate();
// 清理失敗不影響使用，下次啟動會再試
purgeExpiredImages().catch(() => {});
// 請瀏覽器不要在空間不足時自動清掉資料；不支援或被拒絕時照常使用
navigator.storage?.persist?.().catch(() => {});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
