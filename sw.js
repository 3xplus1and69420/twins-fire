const CACHE_NAME = 'twinsfire-v27';
const SHELL = [
  './',
  './index.html',
  './styles/tokens.css',
  './styles.css',
  './styles/notion-override.css',
  './manifest.json',
  './assets/logo.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './data/foods.js',
  './data/exercises-es.js',
  './data/exercises-db.json',
  './data/evidence-index.json',
  './js/db.js',
  './js/domain.js',
  './js/timer.js',
  './js/diagrams.js',
  './js/routine-engine.js',
  './js/nutrition-engine.js',
  './js/charts.js',
  './js/body-map.js',
  './js/poster.js',
  './js/voice-wizard.js',
  './js/views-v2.js',
  './js/machine-lens.js',
  './js/auth-admin.js',
  './js/onboarding.js',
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
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin !== location.origin) {
    event.respondWith(
      fetch(req).catch(() => caches.match(req))
    );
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
