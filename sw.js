// Offline support: cache the whole app on first visit, serve it from the cache after.
// VERSION is set by tools/bump-version.sh. A new version means a new cache, so installed apps
// download the new files.
const VERSION = '1.14';
const CACHE = `numbers-${VERSION}`;
const ASSETS = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'js/app.js',
  'js/ui.js',
  'js/version.js',
  'js/listen.js',
  'js/storage.js',
  'js/speech.js',
  'js/games/digits.js',
  'js/games/nback.js',
  'js/games/learn.js',
  'js/numbers.js',
  'js/sounds.js',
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
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/version.json')) return; // always ask the network: it says if there's a newer version
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('index.html') : Response.error()));
    }),
  );
});
