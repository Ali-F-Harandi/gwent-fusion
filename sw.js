/* ==========================================================================
   sw.js — offline support for the installed app.

   The app shell (markup, styles, scripts, card data, fonts, icons) is stored
   on first visit, so the game opens and plays with no connection. Card art is
   cached the first time each image is actually shown — nothing is
   pre-downloaded. Premium animations are left to the network because they are
   streamed with range requests.
   ========================================================================== */
const VERSION = 'gwent-fusion-v5';

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/fonts.css',
  './css/tokens.css',
  './css/base.css',
  './css/layout.css',
  './css/components.css',
  './css/views.css',
  './js/core.js',
  './js/store.js',
  './js/ui.js',
  './js/modal.js',
  './js/workshop.js',
  './js/collection.js',
  './js/book.js',
  './js/stats.js',
  './js/app.js',
  './js/pwa.js',
  './js/data/cards-data.js',
  './js/data/media-manifest.js',
  './js/data/recipes-data.js',
  './js/data/lore-data.js',
  './js/data/voices-data.js',
  './js/data/voices-fa-data.js',
  './js/voice.js',
  './assets/fonts/cinzel-latin.woff2',
  './assets/fonts/cinzel-latin-ext.woff2',
  './assets/fonts/inter-latin.woff2',
  './assets/fonts/inter-latin-ext.woff2',
  './assets/fonts/vazirmatn-arabic.woff2',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // one by one, so a single missing file cannot block the whole install
    await Promise.all(SHELL.map(async url => {
      try { await cache.add(new Request(url, { cache: 'reload' })); }
      catch (e) { /* optional file */ }
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

/* ---------- storage ----------
   Card art arrives from another site without CORS headers, so the browser
   stores it as an opaque response — and counts each one as several megabytes
   against this origin's storage. Browsing hundreds of cards can therefore fill
   the quota, so art is trimmed to the most recent ART_LIMIT files and a full
   disk only means "not kept for offline", never an error for the player. */
const ART_LIMIT = 500;
let artWrites = 0;

function isArt(url) {
  return url.indexOf(self.location.origin) !== 0;
}

async function trimArt(cache) {
  const keys = (await cache.keys()).filter(r => isArt(r.url));   // oldest first
  if (keys.length <= ART_LIMIT) return;
  const drop = keys.slice(0, keys.length - ART_LIMIT);
  await Promise.all(drop.map(r => cache.delete(r)));
}

async function store(cache, request, res) {
  const art = isArt(typeof request === 'string' ? request : request.url);
  try {
    await cache.put(request, res);
  } catch (e) {
    if (!art) return;                       // shell files: nothing sensible to drop
    try {
      const keys = (await cache.keys()).filter(r => isArt(r.url));
      const drop = keys.slice(0, Math.max(25, Math.ceil(keys.length / 4)));
      await Promise.all(drop.map(r => cache.delete(r)));
      await cache.put(request, res);
    } catch (e2) { /* still full: this image is simply not kept offline */ }
    return;
  }
  if (art && (++artWrites % 20 === 0)) {
    try { await trimArt(cache); } catch (e) { /* ignore */ }
  }
}

async function cacheFirst(request, event, allowOpaque) {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(request);
  if (cached) {
    // refresh in the background, but never block the player on the network
    if (event) {
      event.waitUntil(
        fetch(request)
          .then(res => {
            if (res && (res.ok || (allowOpaque && res.type === 'opaque'))) return store(cache, request, res.clone());
          })
          .catch(() => {})
      );
    }
    return cached;
  }
  const res = await fetch(request);
  if (res && (res.ok || (allowOpaque && res.type === 'opaque'))) {
    event.waitUntil(store(cache, request, res.clone()));
  }
  return res;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (request.headers.has('range')) return;            // streamed video: leave it to the browser

  const url = new URL(request.url);

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const cached = await cache.match('./index.html');
      if (cached) {
        event.waitUntil(
          fetch(request)
            .then(res => { if (res && res.ok) return store(cache, './index.html', res.clone()); })
            .catch(() => {})
        );
        return cached;
      }
      try { return await fetch(request); }
      catch (e) { return new Response('Offline', { status: 503, statusText: 'Offline' }); }
    })());
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      try { return await cacheFirst(request, event, false); }
      catch (e) { return new Response('Offline', { status: 503, statusText: 'Offline' }); }
    })());
    return;
  }

  // card art and voice lines come from another site without CORS headers: an
  // opaque response is still fine for <img>/<audio>, and can be replayed offline
  if (request.destination === 'image' || request.destination === 'audio') {
    event.respondWith((async () => {
      try { return await cacheFirst(request, event, true); }
      catch (e) { return Response.error(); }
    })());
  }
  // everything else (animations, anything else remote) goes straight to the network
});
