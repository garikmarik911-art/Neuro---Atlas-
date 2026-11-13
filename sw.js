/* NEURO ATLAS CORE · service worker (офлайн).
   Страница — сеть первой (новая версия видна сразу после перезагрузки), шрифты и значки — кэш первым.
   Имя кэша содержит хеш сборки: новая сборка → новый кэш, старые удаляются при активации. */
const VERSION = "neuro-atlas-b550911682";
const PRECACHE = ["./manifest.webmanifest","./assets/fonts/geologica-cyrillic-wght-normal.woff2","./assets/fonts/geologica-greek-wght-normal.woff2","./assets/fonts/geologica-latin-ext-wght-normal.woff2","./assets/fonts/geologica-latin-wght-normal.woff2","./assets/fonts/jetbrains-mono-cyrillic-wght-normal.woff2","./assets/fonts/jetbrains-mono-greek-wght-normal.woff2","./assets/fonts/jetbrains-mono-latin-ext-wght-normal.woff2","./assets/fonts/jetbrains-mono-latin-wght-normal.woff2","./assets/icons/apple-touch-icon.png","./assets/icons/favicon-32.png","./assets/icons/icon.svg"];

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.add(new Request("./", { cache: "reload" }));                                   // страница обязательна
    await Promise.allSettled(PRECACHE.map(u => cache.add(new Request(u, { cache: "reload" })))); // остальное — по возможности
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("neuro-atlas-") && k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (req.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const res = await fetch(req.url, { cache: "no-cache" });                               // проверка на сервере, не из HTTP-кэша
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put("./", copy)); }
        return res;
      } catch (err) {
        return (await caches.match("./")) || Response.error();                                // офлайн
      }
    })());
    return;
  }

  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && res.type === "basic") cache.put(req, res.clone());
    return res;
  })());
});
