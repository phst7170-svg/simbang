// 화면은 새 버전을 먼저 받아 보여 주고, 인터넷이 없거나 3초 넘게 걸리면 저장해 둔 화면을 쓴다
// 나머지 파일은 저장해 둔 것을 먼저 쓰고, 뒤에서 새로 받아 둔다
const C = 'simbang-share-v1';
const FILES = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'fonts/PretendardVariable.woff2'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(C), key = u.origin + u.pathname, hit = await c.match(key);
    if (hit && /\/(fonts|ocr\/(?!scan))/.test(u.pathname)) return hit;
    const net = fetch(key, { cache: 'no-cache' }).then(r => { if (r.ok) return c.put(key, r.clone()).then(() => r); return r; });
    if (!hit) return net;
    e.waitUntil(net.catch(() => {}));
    if (e.request.mode === 'navigate') return Promise.race([net.then(r => r.ok ? r : hit, () => hit), new Promise(k => setTimeout(k, 3000, hit))]);
    return hit;
  })());
});
