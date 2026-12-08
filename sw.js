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
  const network = fetch(e.request);
  const saved = () => caches.match(PAGE);
  /* pedido logo no começo: assim a cópia é gravada mesmo que a resposta chegue depois de a antiga já ter sido entregue */
  e.waitUntil(network.then(r => {
    if (!r.ok) return;
    const copy = r.clone();
    return caches.open(CACHE).then(c => c.put(PAGE, copy));
  }).catch(() => {}));
  /* servidor com erro: vale a cópia guardada, se houver */
  const answer = network.then(r => r.status >= 400 ? saved().then(c => c || r) : r);
  const slow = new Promise(done => setTimeout(done, 4000)).then(saved);
  e.respondWith(
    Promise.race([answer, slow.then(r => r || answer)])
      .catch(() => saved().then(r => r || Response.error()))
  );
});
