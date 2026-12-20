const cacheName = "hebli-espresso-v1";
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll([
          "/",
          "/mark.png",
          "/cappuccino.jpg",
          "/iced.jpg",
          "/espresso.jpg",
          ...Array.from({ length: 16 }, (_, i) => `/p${i + 1}.webp`),
        ]),
      )
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (
    req.method !== "GET" ||
    url.origin !== location.origin ||
    url.pathname.startsWith("/api/") ||
    !(req.mode === "navigate" || req.destination === "image")
  )
    return;
  const key = req.mode === "navigate" ? "/" : req;
  event.respondWith(
    caches.open(cacheName).then(async (cache) => {
      try {
        const response = await fetch(req);
        if (response.ok) await cache.put(key, response.clone());
        return response;
      } catch {
        return (await cache.match(key)) || Response.error();
      }
    }),
  );
});
