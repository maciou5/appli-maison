// Service worker minimal : garde l'écran en cache pour un démarrage rapide.
// Les idées passent toujours par le réseau.
var CACHE = 'idees-v1';
var FICHIERS = ['./', 'index.html', 'appli.js', 'albert.woff2', 'gabarito.woff2', 'manifest.json', 'icone-180.png', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FICHIERS); })); self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('idees-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }));
  self.clients.claim();
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  // Réseau d'abord (pour recevoir les mises à jour), cache si hors ligne.
  e.respondWith(fetch(e.request).then(function (r) {
    var copie = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copie); }); return r;
  }).catch(function () { return caches.match(e.request); }));
});
