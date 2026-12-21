/* Offline support: the app works with no signal (e.g. in the gym or at the pool).
   Files come from the network when it answers quickly and from the cache otherwise.
   Bump the version in js/version.js to force-clear old caches. */
importScripts('js/version.js');
const VERSION = 'tempo-v' + self.APP_VERSION;
const SHELL = ['./', 'index.html', 'css/app.css', 'js/version.js', 'js/library.js', 'js/engine.js', 'js/store.js', 'js/sync.js', 'js/ui.js', 'manifest.webmanifest', 'icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Account data is never cached: an old copy must not pass for the current one.
  if (new URL(e.request.url).hostname.endsWith('.supabase.co')) return;
  // Network first (always fresh when online), cache when offline or the network takes over 3 s.
  e.respondWith(caches.open(VERSION).then(async cache => {
    const net = fetch(e.request).then(res => { if (res.ok || res.type === 'opaque') cache.put(e.request, res.clone()); return res; });
    const slow = new Promise(r => setTimeout(r, 3000)).then(() => cache.match(e.request, { ignoreSearch: true }));
    try { return await Promise.race([net, slow.then(hit => hit || net)]); }
    catch (err) { return (await cache.match(e.request, { ignoreSearch: true })) || Response.error(); }
  }));
});
