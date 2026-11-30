/* LumiPlan hors ligne — version f9f7d1bce6 (régénéré par tools/build-autonome.js) */
const CACHE = 'lumiplan-f9f7d1bce6';
const FILES = ["./","index.html","Atelier.html","manifest.webmanifest","icon-180.png","icon-512.png"];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Hors ligne d'abord ; une nouvelle version publiée est prise au lancement suivant
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
