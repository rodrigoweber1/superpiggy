/* SuperPiggy: guarda uma cópia do app para abrir sem internet.
   Com internet, a página vem sempre do servidor; a cópia só entra se a rede falhar ou demorar. */
const CACHE = "superpiggy-v1";
const PAGE = new URL("./", self.location).href;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.add(PAGE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(self.clients.claim());
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  const isApp = url.pathname === new URL(PAGE).pathname || url.pathname === new URL("index.html", PAGE).pathname;
  if (e.request.mode !== "navigate" || url.origin !== self.location.origin || !isApp) return;
  const network = fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(PAGE, copy))); }
    return r;
  });
  const saved = () => caches.match(PAGE);
  const slow = new Promise(done => setTimeout(done, 4000)).then(saved);
  e.respondWith(
    Promise.race([network, slow.then(r => r || network)])
      .catch(() => saved().then(r => r || Response.error()))
  );
});
