// AvtoHisob: ilova qobig'i (HTML, JS, CSS, shrift, logo) internetsiz ham ochilsin.
// API so'rovlari keshlanmaydi: ma'lumotning oxirgi nusxasi ilovaning o'zida (IndexedDB) saqlanadi.
// Qoidalar:
//  - sahifa (index.html) va nomi o'zgarmaydigan fayllar (logo, manifest, ikonkalar) — avval internet, bo'lmasa kesh:
//    yangi versiya yoki yangi logo chiqqanda eskisi qolib ketmaydi;
//  - /assets/ ichidagi hash'li JS/CSS — avval kesh (nomi har buildda o'zgaradi);
//  - yangi index.html olinganda unda ishlatilmaydigan eski /assets/ fayllari keshdan o'chiriladi.
const CACHE = 'avtohisob-shell-v3';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add('/')).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Yangi index.html da ko'rsatilmagan eski build fayllarini o'chiradi. */
async function pruneAssets(html) {
  const used = new Set(Array.from(html.matchAll(/\/assets\/[^"'\s)]+/g), (m) => m[0]));
  if (!used.size) return;
  const cache = await caches.open(CACHE);
  for (const req of await cache.keys()) {
    const path = new URL(req.url).pathname;
    // Faqat JS/CSS: shrift va rasmlar CSS ichidan chaqiriladi, index.html da ko'rinmaydi.
    if (path.startsWith('/assets/') && /\.(js|css)$/.test(path) && !used.has(path)) await cache.delete(req);
  }
}

/** Avval internet (muvaffaqiyatli javob keshga yoziladi), bo'lmasa kesh. */
function networkFirst(req, key) {
  return fetch(req)
    .then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(key, copy));
      }
      return res;
    })
    .catch(() => caches.match(key).then((r) => r || Response.error()));
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/') || url.pathname === '/health') return;
  // Admin panel (/admin) va ochiq qarz sahifasi (/q/) — boshqa HTML: ular ilova qobig'i o'rniga keshlanmasin.
  if (url.pathname === '/admin' || url.pathname.startsWith('/admin/') || url.pathname.startsWith('/q/')) return;

  // Sahifa ochish (har qanday manzil — SPA): avval internet, bo'lmasa saqlangan qobiq.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && (res.headers.get('content-type') || '').includes('text/html')) {
            const copy = res.clone();
            e.waitUntil(
              res
                .clone()
                .text()
                .then((html) => caches.open(CACHE).then((c) => c.put('/', copy)).then(() => pruneAssets(html)))
                .catch(() => undefined),
            );
          }
          return res;
        })
        .catch(() => caches.match('/').then((r) => r || Response.error())),
    );
    return;
  }

  // Hash'li build fayllari: avval kesh, bo'lmasa internet va keshga yozish.
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Qolgan fayllar (logo, manifest, ikonkalar, shrift): avval internet, internetsiz — kesh.
  e.respondWith(networkFirst(req, req));
});
