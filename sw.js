const CACHE_NAME = "zeroera-archive-v1";
const SHELL_URLS = [
  "./",
  "./index.html",
  "./story-bg/AVG_SCENE_023.webp",
  "./sprites/fight-head/Fight_Role_Head_Zero_1.png",
  "./chibi-idle/Zero_idle.webp?header=1"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const path = url.pathname;
  const isThumbOrSmallUi =
    path.includes("/thumbs/") ||
    path.includes("/sprites/fight-head/") ||
    path.includes("/gifts/") ||
    path.includes("/chibi-idle/");

  const isManifestOrShell =
    path.endsWith("/assets.json") ||
    path.endsWith("/index.html") ||
    path.endsWith("/");

  if (isThumbOrSmallUi) {
    // Cache-first for lightweight thumbnails and portraits
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
  } else if (isManifestOrShell) {
    // Network-first with cache fallback so updates arrive immediately
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
  }
});
