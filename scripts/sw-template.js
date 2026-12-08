/* wXp service worker. Generated into /sw.js at build time (see scripts/vite-sw-plugin.ts). */
const BUILD = __BUILD__;
const PRECACHE = __PRECACHE__;
const CHANNEL = __CHANNEL__;
// Beta and stable can live on the same web address: each keeps (and only cleans) its own cache and database.
// A PR preview (…/preview/pr-N/) shares the beta's test data but keeps its own cache.
const PREVIEW = __PREVIEW__;
const PREFIX = PREVIEW ? 'wxp-' + PREVIEW + '-app-' : CHANNEL === 'beta' ? 'wxp-beta-app-' : 'wxp-app-';
const DB = CHANNEL === 'beta' ? 'wxp-beta' : 'wxp';
const CACHE = PREFIX + BUILD;
const FILES_SEG = 'wxp-files/';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(PRECACHE.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))));
  // NOT skipWaiting here: the page shows "Update available" and the user decides (SKIP_WAITING message).
});
self.addEventListener('message', e => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
  else if (e.data === 'GET_BUILD' && e.source) e.source.postMessage({ type: 'BUILD', build: BUILD });
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

function openDb() {
  return new Promise((res, rej) => { const r = indexedDB.open(DB); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function serveFile(id) {
  try {
    const db = await openDb();
    const rec = await new Promise((res, rej) => { const q = db.transaction('files', 'readonly').objectStore('files').get(id); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    db.close();
    if (!rec) return new Response('Not found', { status: 404 });
    return new Response(rec.blob, { headers: { 'Content-Type': rec.type || 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Disposition': 'inline; filename="' + encodeURIComponent(rec.name || id) + '"' } });
  } catch { return new Response('Storage unavailable', { status: 500 }); }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const i = url.pathname.indexOf('/' + FILES_SEG);
  if (i !== -1) { e.respondWith(serveFile(decodeURIComponent(url.pathname.slice(i + 1 + FILES_SEG.length)))); return; }
  if (req.mode === 'navigate') {
    // offline-first app shell
    e.respondWith(caches.match(new URL('./', self.registration.scope).href).then(r => r || fetch(req)).catch(() => fetch(req)));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok && BUILD !== 'dev') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
