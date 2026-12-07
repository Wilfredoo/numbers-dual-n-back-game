// Offline support: cache the whole app on first visit, serve it from the cache after.
// Bump VERSION whenever any file changes so installed apps pick up the update.
const VERSION = 'v11';
const CACHE = `numbers-${VERSION}`;
const ASSETS = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'js/app.js',
  'js/ui.js',
  'js/listen.js',
  'js/storage.js',
  'js/speech.js',
  'js/games/digits.js',
  'js/games/nback.js',
  'apple-touch-icon.png',
  'icons/orca-64.png',
  'icons/orca-180.png',
  'icons/orca-192.png',
  'icons/orca-512.png',
  'icons/orca-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('numbers-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('index.html') : Response.error()));
    }),
  );
});
