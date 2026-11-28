/* 우리집 가계부 — keeps the app on the phone so it opens without internet.
   The page itself: newest from the internet when it answers within 3 seconds, otherwise the saved copy.
   Library, fonts, icon: the saved copy at once, refreshed in the background. */
const CACHE = 'gagyebu-r2';
const ROOT = new URL('./', self.registration.scope).pathname; // /gagyebu/ — v1/ and v2/ below it are left alone
const CORE = ['./', './index.html', './icon.png?v=2', './manifest.webmanifest',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('gagyebu-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

function pageFirstFromNetwork(req) {
  return caches.open(CACHE).then(cache => {
    const net = fetch(req, { cache: 'no-store' }).then(res => { if (res && res.ok) cache.put('./index.html', res.clone()); return res; });
    const saved = () => cache.match('./index.html').then(r => r || cache.match('./'));
    const timer = new Promise(res => setTimeout(() => res('timeout'), 3000));
    return Promise.race([net.catch(() => 'offline'), timer]).then(r => {
      if (r !== 'timeout' && r !== 'offline' && r.ok) return r;
      return saved().then(s => s || fetch(req)); // nothing saved yet: try the internet once more
    });
  });
}
function savedFirst(req) {
  return caches.open(CACHE).then(cache => cache.match(req).then(hit => {
    const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const here = url.origin === location.origin;
  const inRoot = here && url.pathname.startsWith(ROOT) && !url.pathname.slice(ROOT.length).includes('/');
  if (here && !inRoot) return; // the old v1 page and the retired v2 address go straight to the internet
  const isPage = inRoot && (url.pathname === ROOT || url.pathname === ROOT + 'index.html');
  if (isPage) { e.respondWith(pageFirstFromNetwork(req)); return; }
  if (req.mode === 'navigate') return;
  const mine = inRoot || /(^|\.)cdnjs\.cloudflare\.com$|(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (mine) e.respondWith(savedFirst(req));
});
