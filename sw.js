const CACHE_NAME = "eixut-cache-v0.5.2-rc";
const urlsToCache = [
  "./css/style.css",
  "./icon.PNG",
  "./index.html",
  "./js/enemies/BaseEnemy.js",
  "./js/enemies/BossEnemy.js",
  "./js/enemies/ConeEnemy.js",
  "./js/enemies/ObeliskEnemy.js",
  "./js/enemies/SphereEnemy.js",
  "./js/enemies/StalkerEnemy.js",
  "./js/game.js",
  "./js/main.js",
  "./js/map.js",
  "./js/modules/arena.js",
  "./js/modules/audio.js",
  "./js/modules/blessings.js",
  "./js/modules/bullet.js",
  "./js/modules/constants.js",
  "./js/modules/controls.js",
  "./js/modules/item.js",
  "./js/modules/particles.js",
  "./js/modules/player.js",
  "./js/modules/rng.js",
  "./js/modules/roomCatalog.js",
  "./js/modules/state.js",
  "./js/modules/textureGenerator.js",
  "./js/modules/ui.js",
  "./js/modules/utils.js",
  "./js/modules/weapons.js",
  "./libs/three.min.js",
  "./manifest.json",
];

// Install event: opens a cache and adds the core files to it.
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        console.log("Cache opened. Caching files...");

        for (const url of urlsToCache) {
          try {
            await cache.add(new Request(url, { cache: "reload" }));
          } catch (error) {
            console.error(`Failed to cache: ${url}`, error);
            // If one file fails, you might want the whole installation to fail.
            // Re-throwing the error will cause the service worker installation to fail.
            throw error;
          }
        }

        console.log("All files cached successfully.");
        self.skipWaiting();
      } catch (error) {
        console.error("Service worker installation failed:", error);
      }
    })(),
  );
});

// Fetch event: network-first on local dev hosts so edits apply immediately; cache-first in production.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  const isLocal =
    url.hostname === "localhost" ||
    url.hostname.startsWith("127.") ||
    url.hostname.startsWith("192.");

  if (isLocal) {
    event.respondWith(
      fetch(event.request, { cache: "no-store" }).catch(() =>
        caches.match(event.request),
      ),
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((response) => {
      if (response) {
        return response;
      }
      return fetch(event.request);
    }),
  );
});

// Activate event: cleans up old caches.
self.addEventListener("activate", (event) => {
  const cacheWhitelist = [CACHE_NAME];
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheWhitelist.indexOf(cacheName) === -1) {
              return caches.delete(cacheName);
            }
          }),
        );
      })
      .then(() => self.clients.claim()),
  );
});
