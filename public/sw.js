// Lumen Deep offline worker. Relative paths so it works at / or at /play/lumen-deep/.
const CACHE = "lumen-deep-v1";
const SCOPE = new URL("./", self.location).pathname;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const c = await caches.open(CACHE);
      const urls = new Set(["./", "./index.html", "./manifest.webmanifest", "./favicon.svg", "./icon-192.png", "./icon-512.png"]);
      try {
        const html = await (await fetch("./index.html", { cache: "reload" })).text();
        for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
          const u = new URL(m[1], self.location.href);
          if (u.origin === self.location.origin) urls.add(u.href);
        }
      } catch (e) {}
      for (const u of urls) { try { await c.add(u); } catch (e) {} }
      // fonts referenced from the stylesheet
      try {
        for (const req of await c.keys()) {
          if (!req.url.endsWith(".css")) continue;
          const css = await (await c.match(req)).text();
          for (const m of css.matchAll(/url\(([^)]+)\)/g)) {
            const u = new URL(m[1].replace(/["']/g, ""), req.url);
            if (u.origin === self.location.origin) { try { await c.add(u.href); } catch (e) {} }
          }
        }
      } catch (e) {}
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("lumen-deep-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("./index.html", copy)); return res; }).catch(() => caches.match("./index.html"))
    );
    return;
  }
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; }))
  );
});
