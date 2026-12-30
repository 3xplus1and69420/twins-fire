const CACHE_NAME = 'twinfire-v44';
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
  './data/foods.js',
  './data/foods-latam.js',
  './data/exercises-es.js',
  './data/exercise-media.json',
  './data/evidence-index.json',
  './js/platform.js',
  './js/clinical-calc.js',
  './js/ui/icons.js',
  './js/ui/source-popover.js',
  './js/views/analytics.js',
  './js/views/doubts.js',
  './js/app.js',
  './js/db.js',
  './js/domain.js',
  './js/timer.js',
  './js/feedback.js',
  './js/sync-queue.js',
  './js/mascots.js',
  './js/diagrams.js',
  './js/routine-engine.js',
  './js/routine-wizard.js',
  './js/tutorial-coach.js',
  './js/media-observer.js',
  './js/food-parser.js',
  './js/nutrition-engine.js',
  './js/charts.js',
  './js/body-map.js',
  './js/views-v2.js',
  './js/voice-wizard.js',
  './js/machine-lens.js',
  './js/cloud.js',
  './js/auth-admin.js',
  './js/onboarding.js',
  './js/evidence/provider.js',
  './js/voice/coach-prompt.js',
  './js/voice/coach-tools.js',
  './js/voice/evidence-rag.js',
  './js/voice/audio-worklet-pcm.js',
  './js/voice/live-client.js',
  './js/voice/voice-orb-ui.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== MEDIA_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trimMediaCache() {
  const cache = await caches.open(MEDIA_CACHE);
  const keys = await cache.keys();
  if (keys.length > MAX_MEDIA_ENTRIES) {
    const excess = keys.length - MAX_MEDIA_ENTRIES;
    await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
  }
}

function isMediaRequest(url) {
  return (
    url.hostname === 'cdn.jsdelivr.net'
    || url.hostname === 'raw.githubusercontent.com'
    || /\.(gif|webp|png|jpg|jpeg)$/i.test(url.pathname)
  );
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return;
  if (url.hostname.includes('supabase.co') || url.hostname.includes('openfoodfacts.org') || url.hostname.includes('esm.sh')) return;

  if (url.origin !== self.location.origin && isMediaRequest(url)) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res && (res.ok || res.type === 'opaque')) {
            cache.put(req, res.clone()).then(trimMediaCache).catch(() => {});
          }
          return res;
        } catch {
          return hit || new Response('', { status: 504 });
        }
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});
