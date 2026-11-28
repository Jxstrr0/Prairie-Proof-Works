// The service worker: it keeps a copy of the game on the phone so it
// opens and plays with no signal (out past the grid roads).
//
// This file is a template. At build time, vite.config.ts fills in the
// two blanks below (the version and the list of built files) and writes
// the result to dist/sw.js. It isn't used while developing.
//
// Rules (studio catalogue, section 5):
// - Our caches are named `ppw-<version>`. On an update we delete only
//   old `ppw-` caches, never another game's or the studio site's.
// - A new version waits until the player taps "Reload" on the update
//   bar (src/pwa/register.ts), so a match is never cut off mid-stage.

const VERSION = '__PPW_VERSION__';
const FILES = __PPW_FILES__;
const CACHE = `ppw-${VERSION}`;

// Install: download every file of this version into its own cache.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

// The update bar's Reload button asks the waiting version to take over.
self.addEventListener('message', (event) => {
  if (event.data === 'ppw-update') self.skipWaiting();
});

// Activate: delete our own older copies, then look after open pages.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('ppw-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  // Opening the game: try the network first so a new version shows up,
  // and fall back to the saved page when there's no signal.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('./index.html', { cacheName: CACHE }).then((r) => r || Response.error())),
    );
    return;
  }

  // Everything else (scripts, styles, fonts, icons): the saved copy if we
  // have one, otherwise the network, keeping a copy for next time.
  event.respondWith(
    caches.match(request, { cacheName: CACHE }).then(
      (saved) =>
        saved ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
