/* New BIM 5D · keeps the app working without internet once it has been opened, and lets the browser install it.
   Pages: network first, the saved copy when offline, so a new version shows at once. Scripts, styles, wasm and the
   sample (this site and cdn.jsdelivr.net): the saved copy first; refreshed in the background for the next visit
   only when the address has no version.
   Everything else (Hugging Face, whose model files transformers.js keeps on its own; AI providers; Supabase) goes
   straight to the network. */
const C = 'nb5d-2';
const SHELL = ['/apps/new-bim-5d/', '/apps/new-bim-5d/manifest.webmanifest', '/apps/icons/new-bim-5d.svg?v=2'];
// what the model readers load inside their own workers, which this browser may fetch without asking this worker:
// saved in the background on install so a model can still be opened offline (about 15 MB)
const READERS = ['/apps/new-ifc/worker.js?v=3', '/apps/new-ifc/wasm/newbim.js?v=2', '/apps/new-ifc/wasm/newbim_bg.wasm?v=2',
  '/apps/new-bim-5d/ifc-worker.js?v=2', '/apps/new-bim-5d/ifcread.js?v=1', '/apps/new-bim-5d/measure.js?v=1',
  'https://cdn.jsdelivr.net/npm/web-ifc@0.0.81/web-ifc-api.js', 'https://cdn.jsdelivr.net/npm/web-ifc@0.0.81/web-ifc.wasm'];
const put = (r, res) => caches.open(C).then((c) => c.put(r, res)).catch(() => {});

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL).then(() => Promise.all(READERS.map((u) => c.add(new Request(u, { mode: u.startsWith('http') ? 'cors' : 'same-origin' })).catch(() => {}))))).catch(() => {}));
});
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((k) => Promise.all(k.filter((n) => n.startsWith('nb5d-') && n !== C).map((n) => caches.delete(n))))
  .then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || r.headers.has('range')) return;
  const u = new URL(r.url);
  if (u.origin !== location.origin && u.hostname !== 'cdn.jsdelivr.net') return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then((res) => { if (res.ok) put(r, res.clone()); return res; })
      .catch(() => caches.match(r, { ignoreSearch: true }).then((m) => m || caches.match('/apps/new-bim-5d/'))));
    return;
  }
  // a file whose address carries its version (?v=, a CDN package@version) or a sample never changes: no refresh
  const fixed = u.searchParams.has('v') || u.hostname === 'cdn.jsdelivr.net' || u.pathname.includes('/samples/');
  e.respondWith(caches.match(r).then((m) => {
    if (m && fixed) return m;
    const net = fetch(r).then((res) => { if (res.ok) put(r, res.clone()); return res; });
    if (m) { e.waitUntil(net.catch(() => {})); return m; }
    return net;
  }));
});
