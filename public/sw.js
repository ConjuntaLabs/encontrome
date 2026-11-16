/* encontro.me — service worker mínimo (habilita instalação + cache de estáticos). */
const CACHE = 'encontrome-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // só estáticos: css/js/img + favicon. HTML e /api sempre da rede (sem conteúdo velho).
  if (/^\/(css|js|img)\//.test(u.pathname) || u.pathname === '/favicon.svg') {
    e.respondWith(
      caches.open(CACHE).then(c => c.match(e.request).then(r =>
        r || fetch(e.request).then(res => { if (res.ok) c.put(e.request, res.clone()); return res; })
      ))
    );
  }
});
