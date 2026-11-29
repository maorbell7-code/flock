// service worker: האפליקציה נפתחת גם בלי קליטה (בדיר, בשטח).
// קבצי האפליקציה: קודם מהרשת (כך שעדכון נכנס מיד), ובלי חיבור מהמטמון. הנתונים עצמם ב-localStorage, לא כאן.
const SHELL = 'shell';
const FONTS = 'fonts';
const SHELL_FILES = ['./', 'index.html', 'app.js', 'notify.js', 'i18n.js', 'xlsx.js', 'app.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/sheep-logo.png', 'icons/maor-bell-logo.svg', 'icons/maor-bell-logo-on-dark.svg'];

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => ev.waitUntil(self.clients.claim()));

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') ev.respondWith(staleWhileRevalidate(req, FONTS));
  else if (url.origin === location.origin) ev.respondWith(networkFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req, { cache: 'no-cache' });
    if (res.ok) await cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' && await cache.match('index.html'));
    if (!hit) throw err;
    return hit;
  }
}

async function staleWhileRevalidate(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') cache.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}
