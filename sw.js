// Service worker de V.I.E.R.N.E.S: funciona sin red con los últimos datos
// y recibe los avisos (Web Push) que manda el vigilante.
const CACHE = "viernes-v2";
const BASE = ["./", "index.html", "estilo.css", "app.js", "nucleo.js", "manifest.webmanifest",
  "iconos/icono-180.png", "iconos/icono-192.png", "iconos/icono-512.png"];
const SIEMPRE_RED = ["datos.enc", "config.json"];

self.addEventListener("install", (e) => {
  // cache: "reload" -> versión recién descargada, no la de la caché HTTP.
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(BASE.map((u) => new Request(u, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const red = SIEMPRE_RED.some((n) => url.pathname.endsWith(n));
  if (red) {
    // Red primero; sin red, la última copia (sin la marca ?t=).
    const clave = url.origin + url.pathname;
    e.respondWith(fetch(e.request).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(clave, copia)); }
      return r;
    }).catch(() => caches.match(clave)));
    return;
  }
  // Interfaz: caché primero y se actualiza por detrás.
  e.respondWith(caches.match(e.request).then((cacheada) => {
    const nueva = fetch(e.request).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); }
      return r;
    }).catch(() => cacheada);
    return cacheada || nueva;
  }));
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { cuerpo: e.data && e.data.text() }; }
  const titulo = d.titulo || "V.I.E.R.N.E.S";
  e.waitUntil(self.registration.showNotification(titulo, {
    body: d.cuerpo || "",
    icon: "iconos/icono-192.png",
    badge: "iconos/icono-192.png",
    tag: d.seccion || "viernes",
    renotify: d.prioridad === "alta",
    data: { seccion: d.seccion || "", url: d.url || "" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const destino = new URL(`./#${e.notification.data?.seccion || ""}`, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
    for (const v of ventanas) {
      if (v.url.startsWith(self.registration.scope)) { v.navigate(destino); return v.focus(); }
    }
    return self.clients.openWindow(destino);
  }));
});
