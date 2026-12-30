const CACHE_NAME = 'twinsfire-v35';
const MEDIA_CACHE = 'twinsfire-media-v1';
const MAX_MEDIA_ENTRIES = 80;

const SHELL = [
  './',
  './index.html',
  './styles.css',
  './styles/tokens.css',
  './styles/notion-override.css',
  './styles/splash.css',
  './manifest.json',
  './assets/logo.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './assets/mascots/cooper-avatar.png',
  './assets/mascots/cooper-full.png',
  './assets/mascots/cooper-coffee.png',
  './assets/mascots/cooper-run.png',
  './assets/mascots/harry-avatar.png',
  './assets/mascots/harry-full.png',
  './assets/mascots/harry-run.png',
  './assets/mascots/bob-avatar.png',
  './assets/mascots/bob-warn.png',
  './assets/mascots/bob-deadlift.png',
  './assets/mascots/bob-run.png',
  './data/foods.js',
  './data/exercises-es.js',
  './data/exercise-media.json',
  './data/evidence-index.json',
  './js/db.js',
  './js/domain.js',
  './js/feedback.js',
  './js/sync-queue.js',
  './js/timer.js',
  './js/diagrams.js',
  './js/mascots.js',
  './js/routine-engine.js',
  './js/nutrition-engine.js',
  './js/charts.js',
  './js/body-map.js',
  './js/voice-wizard.js',
  './js/views-v2.js',
  './js/views/doubts.js',
  './js/machine-lens.js',
  './js/auth-admin.js',
  './js/onboarding.js',
  './js/evidence/provider.js',
  './js/voice/evidence-rag.js',
  './js/voice/coach-prompt.js',
  './js/voice/coach-tools.js',
  './js/voice/audio-worklet-pcm.js',
  './js/voice/live-client.js',
  './js/voice/voice-orb-ui.js',
  './js/cloud.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== MEDIA_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

async function trimMediaCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_MEDIA_ENTRIES) return;
  const excess = keys.slice(0, keys.length - MAX_MEDIA_ENTRIES);
  await Promise.all(excess.map((req) => cache.delete(req)));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Caché dedicada LRU para GIFs/imágenes de ejercicios (offline en el gym)
  if (url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'raw.githubusercontent.com') {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res && res.ok) {
            cache.put(req, res.clone()).then(() => trimMediaCache(cache)).catch(() => {});
          }
          return res;
        } catch {
          return hit || Response.error();
        }
      })
    );
    return;
  }

  if (url.origin !== location.origin) {
    event.respondWith(fetch(req).catch(() => caches.match(req)));
    return;
  }

  if (url.pathname.startsWith('/api/')) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req).then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
        }
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
