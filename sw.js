// Tonnetz Pad service worker v3 — robust offline app shell.
// v2 bug: cache.addAll(ASSETS) is atomic — one missing asset aborted the whole install,
// so the app was never cached and offline launch failed. v3 caches each asset
// individually and adds a navigation fallback to the cached index.html.
const CACHE = 'tonnetz-pad-v3';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-512-maskable.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(ASSETS.map(function (u) {
        return c.add(u).catch(function (err) { console.warn('[sw] precache skipped:', u, err); });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { if (k !== CACHE) return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== self.location.origin) return;

  if (e.request.mode === 'navigate') {
    // network-first for the app shell, so updates propagate; offline → cached page
    e.respondWith(
      fetch(e.request).then(function (resp) {
        if (resp.ok) {
          var copy = resp.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return resp;
      }).catch(function () {
        return caches.match(e.request).then(function (hit) {
          return hit || caches.match('./index.html') || caches.match('./') || Response.error();
        });
      })
    );
    return;
  }

  // cache-first for same-origin assets, runtime-cached on miss, cached copy if offline
  e.respondWith(
    caches.match(e.request).then(function (hit) {
      if (hit) return hit;
      return fetch(e.request).then(function (resp) {
        if (resp.ok) {
          var copy = resp.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return resp;
      }).catch(function () { return caches.match(e.request); });
    })
  );
});
