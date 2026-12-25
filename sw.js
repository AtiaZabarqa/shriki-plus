/* שריקי פלוס — service worker of the installed app.
   No customer data and no program files are kept: every file is checked with the server on each load,
   so the app is always the live version. The only thing stored is the "no connection" page. */
const CACHE = 'shriki-offline-1', OFFLINE = 'offline.html';
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.add(new Request(OFFLINE, { cache: 'reload' }))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('shriki-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== location.origin) return;
  if (q.mode === 'navigate') return e.respondWith(fetch(q).catch(async () => (await caches.match(OFFLINE)) || Response.error()));
  if (/\.(js|css|webmanifest)$/.test(u.pathname)) e.respondWith(fetch(q, { cache: 'no-cache' }));
});
