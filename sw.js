// Service worker: lets the app open offline.
// Network first, so updates show up right away; the cache is only the fallback.
// Raise the version number whenever any file changes.

const CACHE = 'dotbudget-v22';

const FILES = [
  './',
  'index.html',
  'styles.css',
  'js/util.js',
  'js/state.js',
  'js/theme.js',
  'js/dialogs.js',
  'js/editors.js',
  'js/home.js',
  'js/categories.js',
  'js/orbit.js',
  'js/mascot.js',
  'js/backup.js',
  'js/main.js',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'fonts/source-serif-4-latin-500-normal.woff2',
  'fonts/exo-2-latin-400-normal.woff2',
  'fonts/exo-2-latin-500-normal.woff2',
  'fonts/inter-latin-400-normal.woff2',
  'fonts/inter-latin-500-normal.woff2',
  'fonts/inter-latin-600-normal.woff2',
  'fonts/texgyreheros-regular.otf',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});

// Remove caches left by older versions
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((n) => n.startsWith('dotbudget-') && n !== CACHE).map((n) => caches.delete(n)),
        ),
      )
      .then(() => clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Only handle this app's own files; anything from another site is never cached
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;

  event.respondWith(
    fetch(request, { cache: 'no-cache' })
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request)),
  );
});
