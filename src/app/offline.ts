/** 讓網站在沒有網路時也能打開。開發環境與直接開啟檔案時不啟用 */
export function enableOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  // 等畫面載入完再開始，不和第一次開啟搶網路；失敗時只是不能離線開啟
  const register = () => void navigator.serviceWorker.register('./sw.js').catch(() => {});
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
