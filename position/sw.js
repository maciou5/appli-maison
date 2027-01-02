// Écran : réseau d'abord, en redemandant toujours à GitHub (sinon le téléphone garde 10 minutes l'ancienne version). Gros fichiers de ia/ : gardés sur le téléphone, ils ne changent qu'avec IA.
const CACHE = 'position-v14', IA = 'position-ia-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('position-') && n !== CACHE && n !== IA).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (u.origin !== location.origin || e.request.method !== 'GET') return;
  const garde = (n, r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(n).then(x => x.put(e.request, c))); } return r; };
  e.respondWith(u.pathname.includes('/ia/')
    ? caches.match(e.request).then(r => r || fetch(e.request).then(x => garde(IA, x)))
    : fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(r => garde(CACHE, r)).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
