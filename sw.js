// CelStock Ponto — Service Worker
const CACHE = 'celstock-ponto-v1';
const ASSETS = ['./ponto.html', './manifest.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  // Sempre tenta a rede primeiro; cai no cache se offline
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request))
  );
});
