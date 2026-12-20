/* Pulse: service worker. Funciona sem conexão para páginas já vistas e para o "pacote de voo". */
const VERSION = "v1";
const SHELL = `pulse-shell-${VERSION}`;
const PAGES = "pulse-pages";
const AUDIO = "pulse-audio";
const IMAGES = "pulse-images";
const KNOWN = [SHELL, PAGES, AUDIO, IMAGES];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(["/offline", "/icons/icon-192.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !KNOWN.includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// Áudio guardado: responde também a pedidos parciais (Range), que o <audio> usa para avançar.
async function fromAudioCache(request) {
  const cache = await caches.open(AUDIO);
  const hit = await cache.match(request.url);
  if (!hit) return null;
  const range = request.headers.get("range");
  if (!range) return hit;
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  const buf = await hit.arrayBuffer();
  const start = m && m[1] ? Number(m[1]) : 0;
  const end = m && m[2] ? Math.min(Number(m[2]), buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      "Content-Type": hit.headers.get("Content-Type") || "audio/mpeg",
      "Content-Range": `bytes ${start}-${end}/${buf.byteLength}`,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
    },
  });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (request.destination === "audio" || request.destination === "video") {
    event.respondWith(fromAudioCache(request).then((r) => r || fetch(request)));
    return;
  }

  if (url.origin !== self.location.origin) {
    if (request.destination === "image") {
      event.respondWith(
        caches.open(IMAGES).then(async (c) => {
          const hit = await c.match(request);
          const net = fetch(request).then((res) => {
            if (res.ok || res.type === "opaque") c.put(request, res.clone());
            return res;
          }).catch(() => hit);
          return hit || net;
        }),
      );
    }
    return;
  }

  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.open(SHELL).then(async (c) => {
        const hit = await c.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok) c.put(request, res.clone());
        return res;
      }),
    );
    return;
  }

  // Páginas e dados de navegação: rede primeiro; sem rede, a última cópia; senão, a tela offline.
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(PAGES).then((c) => c.put(request, copy));
        }
        return res;
      })
      .catch(async () => {
        const pages = await caches.open(PAGES);
        const hit = await pages.match(request, { ignoreVary: true });
        if (hit) return hit;
        if (request.mode === "navigate") return (await caches.open(SHELL)).match("/offline");
        return Response.error();
      }),
  );
});
