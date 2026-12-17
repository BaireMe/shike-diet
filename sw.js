/* 食刻 PWA service worker: offline shell for the single-file app. */
/* CACHE 由 scripts/build.mjs 按 index.html 内容哈希自动改写，内容一变缓存名就变。 */
const CACHE = 'shike-shell-636876730e';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './vendor/workbuddy-cloud-sdk.js',
  './icons/favicon-32.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.allSettled(SHELL.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Cross-origin requests (Cloud SDK CDN, auth, database, LLM) always go straight to the network.
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        // no-store：绕过浏览器 HTTP 缓存，确保拿到最新部署的页面
        const fresh = await fetch(req, { cache: 'no-store' });
        if (fresh && fresh.ok) {
          try {
            const cache = await caches.open(CACHE);
            await cache.put('./index.html', fresh.clone());
          } catch (e) { /* ignore cache write errors */ }
        }
        return fresh;
      } catch (e) {
        const cache = await caches.open(CACHE);
        const cached = (await cache.match('./index.html')) || (await cache.match('./'));
        return cached || new Response('<h1>食刻暂时离线</h1><p>请联网后刷新页面。</p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) {
      fetch(req).then((res) => {
        if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
      }).catch(() => {});
      return cached;
    }
    try {
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch (e) {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
