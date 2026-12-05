// MoneyFlow — Service Worker
// รุ่น cache ให้บัมพ์ทุกครั้งที่เปลี่ยน UI สำคัญ
const CACHE_VERSION = 'moneyflow-v2.2';
const CACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  'https://fonts.googleapis.com/css2?family=Prompt:wght@300;400;500;600;700;800&family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;0,9..144,700;0,9..144,800&display=swap',
  'https://cdn.tailwindcss.com',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js'
];

// Install — pre-cache assets
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_VERSION)
      .then(cache => cache.addAll(CACHE_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

// Activate — ลบ cache เก่า
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fetch — Network-first for API, Cache-first for static
self.addEventListener('fetch', e => {
  const url = e.request.url;

  // API calls (Apps Script) — ไม่ cache
  if (url.indexOf('script.google.com') >= 0 ||
      url.indexOf('googleusercontent.com') >= 0 ||
      url.indexOf('drive.google.com') >= 0) {
    return;  // ให้ browser จัดการตามปกติ
  }

  // Static files — Cache-first
  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) return cached;
      return fetch(e.request).then(response => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_VERSION).then(cache => cache.put(e.request, clone).catch(() => {}));
        }
        return response;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
