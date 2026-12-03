/* Vada Web Service Worker：应用壳缓存（只缓存静态资源，不缓存 /api/*） */
const VERSION = "vada-web-v2.35.0-2";
const CACHE = VERSION;

const PRECACHE = [
  "/",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/favicon.png",
  "/assets/styles/tokens.css",
  "/assets/styles/layout.css",
  "/assets/styles/components.css",
  "/assets/icons.js",
  "/assets/ui.js",
  "/assets/api.js",
  "/assets/store.js",
  "/assets/router.js",
  "/assets/app.js",
  "/assets/utils/date.js",
  "/assets/utils/task.js",
  "/assets/components/task-row.js",
  "/assets/components/task-detail.js",
  "/assets/components/quick-add.js",
  "/assets/components/filter-sheet.js",
  "/assets/views/auth.js",
  "/assets/views/today.js",
  "/assets/views/tasks.js",
  "/assets/views/projects.js",
  "/assets/views/me.js",
  "/assets/views/search.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // 接口不缓存：避免把登录态数据写进缓存；离线数据由页面 localStorage 快照负责
  if (url.pathname.startsWith("/api/")) return;

  // 导航请求：network-first，失败回退应用壳
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put("/", copy));
          return res;
        })
        .catch(() => caches.match("/")),
    );
    return;
  }

  // 静态资源：cache-first + 后台更新
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
