// Offline-Betrieb: App-Dateien werden zwischengespeichert. Daten laufen nie über diesen Cache.
const CACHE = 'leitung-msj-1.1.0';
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest',
  'js/app.js', 'js/util.js', 'js/store.js', 'js/sync.js', 'js/config.js', 'js/tasks.js', 'js/time.js', 'js/editor.js',
  'js/views/common.js', 'js/views/heute.js', 'js/views/planer.js', 'js/views/zeit.js', 'js/views/einstellungen.js', 'js/views/projekte.js', 'js/views/gespraeche.js', 'js/views/kontakte.js',
  'js/crypto.js', 'js/docx.js', 'js/projekte.js', 'js/kontakte.js',
  'vendor/msal-browser.min.js', 'vendor/xlsx.full.min.js', 'assets/annapurna-rail.svg', 'assets/stein.png', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Microsoft-Anmeldung und OneDrive nie zwischenspeichern
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(cc => cc.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
