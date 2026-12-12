/**
 * Service Worker — офлайн-доступ к оболочке приложения.
 *
 * Важно: пути в APP_SHELL ниже — ПРИМЕР. Подставьте реальные пути к вашим
 * собранным файлам после сборки через Capacitor/Bubblewrap (обычно это
 * index.html, /assets/*.js, /assets/*.css — точные имена появятся после
 * `npm run build`, у них обычно есть хэш в имени файла).
 *
 * Стратегия:
 *  - Оболочка приложения (HTML/JS/CSS/иконки) — cache-first, чтобы приложение
 *    открывалось офлайн.
 *  - Запросы к api.anthropic.com (ИИ-фигура, ИИ-невролог) — ВСЕГДА идут в
 *    сеть напрямую, никогда не кешируются. ИИ-функции не могут работать
 *    офлайн — это ожидаемо и не должно тихо отдавать протухший кеш.
 */

const CACHE_VERSION = "neuroatlas-v1";
const APP_SHELL = [
  "/",
  "/index.html",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  // Добавьте сюда реальные пути к собранным JS/CSS-файлам после сборки,
  // например: "/assets/index-a1b2c3.js", "/assets/index-a1b2c3.css"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key)) // чистим кеш от предыдущих версий приложения
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // ИИ-запросы (фигура, невролог) — никогда не кешируем, всегда только сеть.
  // Если сети нет — пусть приложение честно покажет свой собственный откат
  // на заготовленный текст (он уже встроен в саму симуляцию), а не получит
  // от service worker протухший или пустой ответ.
  if (url.hostname === "api.anthropic.com") {
    event.respondWith(fetch(event.request));
    return;
  }

  // Оболочка приложения — сначала кеш, сеть только если в кеше нет
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        // не кешируем ошибочные ответы и запросы не-GET
        if (event.request.method !== "GET" || !response.ok) return response;
        const responseClone = response.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, responseClone));
        return response;
      }).catch(() => caches.match("/index.html")); // офлайн и не в кеше — отдаём хотя бы оболочку
    })
  );
});
