/*
 * 離線開啟：把程式檔案存在裝置上，沒有網路也能打開。
 * 使用者的資料在 localStorage，不經過這裡；同步與更新檢查一律走網路。
 * __ASSETS__ 與 __ENTRY__ 由 vite.config.ts 在打包時填入。
 */
const ASSETS = __ASSETS__;
const ENTRY = '__ENTRY__';
const PREFIX = 'growth-os-app:';
const CACHE = PREFIX + ENTRY;
const HOME = new URL('./', self.location.href).href;
const URLS = new Set(ASSETS.map((path) => new URL(path, HOME).href));
/** 訊號很差時不要一直等，先用上次的版本 */
const WAIT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const home = await fetch(HOME, { cache: 'reload' });
      // 部署途中可能拿到舊的首頁，和這批檔案對不上就放棄，下次再裝
      const html = await home.clone().text();
      const main = ASSETS.filter((path) => path.startsWith('assets/index-'));
      if (!home.ok || !main.every((path) => html.includes(path))) throw new Error('首頁版本不符');
      const cache = await caches.open(CACHE);
      await cache.addAll([...URLS]);
      await cache.put(HOME, home);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // 多留一個舊版本：還開著的舊畫面可能還要載入它的檔案
      const old = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE);
      await Promise.all(old.slice(0, -1).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

async function openHome(request) {
  const saved = await (await caches.open(CACHE)).match(HOME);
  const network = fetch(request);
  if (!saved) return network;
  const timeout = new Promise((resolve) => setTimeout(resolve, WAIT_MS, saved));
  return Promise.race([network.then((res) => (res.ok ? res : saved), () => saved), timeout]);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = request.url.split(/[?#]/)[0];
  if (request.mode === 'navigate' && url === HOME) event.respondWith(openHome(request));
  else if (URLS.has(url) || url.startsWith(`${HOME}assets/`)) {
    event.respondWith(caches.match(url).then((saved) => saved ?? fetch(request)));
  }
});
