/* =============================================================
   My Chatbot — Service Worker
   Scope: /chat-bot-2026/
   Strategy: Cache-first for static assets, network-first for
              the Q&A JSON database, offline fallback for all.
   ============================================================= */

const CACHE_NAME = 'my-chatbot-v2';
const BASE = '/chat-bot-2026/';

// All static files that must be cached on first install
const STATIC_ASSETS = [
  BASE,
  BASE + 'index.html',
  BASE + 'styles.css',
  BASE + 'matcher.js',
  BASE + 'app.js',
  BASE + 'manifest.json',
  BASE + 'icons/icon-192.png',
  BASE + 'icons/icon-512.png',
  BASE + 'data/qa-database.json'
];

// ── Install: pre-cache every static asset ────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  // Activate immediately without waiting for existing tabs to close
  self.skipWaiting();
});

// ── Activate: delete any old caches ──────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  // Take control of all pages in scope immediately
  self.clients.claim();
});

// ── Fetch: cache-first with network fallback ─────────────────
self.addEventListener('fetch', (event) => {
  // Only handle GET requests within our scope
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (!url.pathname.startsWith(BASE)) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;

      // Not in cache: fetch from network, then cache for next time
      return fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) =>
              cache.put(event.request, clone)
            );
          }
          return response;
        })
        .catch(() => {
          // Completely offline and not cached — return a minimal offline page
          if (event.request.headers.get('accept') &&
              event.request.headers.get('accept').includes('text/html')) {
            return caches.match(BASE + 'index.html');
          }
        });
    })
  );
});
