// Service worker di Phantom Trophy: app installabile, funziona anche senza internet, riceve le notifiche.
const CACHE = "platini-ab2691a7";
const SHELL = ["/", "/manifest.webmanifest", "/app.css", "/js/base.js", "/js/strada.js", "/js/traduzioni.js", "/js/giochi.js", "/js/community.js", "/js/app.js", "/js/piattaforme.js", "/js/catalogo.js", "/js/desideri.js", "/js/admin.js", "/js/azioni.js", "/icon-192.png", "/intro-logo.webp", "/intro-fantasma.webp", "/logo-mark.png", "/logo-top.png", "/apple-touch-icon.png",
  "/fonts/saira-condensed-latin-600-normal.woff2", "/fonts/saira-condensed-latin-700-normal.woff2",
  "/fonts/figtree-latin-400-normal.woff2", "/fonts/figtree-latin-600-normal.woff2", "/fonts/figtree-latin-700-normal.woff2"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => null));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return; // dati sempre dal server
  if (req.mode === "navigate") {
    // pagina: prima internet (così arrivano subito le novità), se manca la copia salvata
    e.respondWith(
      fetch(req)
        .then((r) => {
          if (r.ok && url.pathname === "/") {
            const copy = r.clone();
            caches.open(CACHE).then((c) => c.put("/", copy));
          }
          return r;
        })
        .catch(() => caches.match("/").then((r) => r || caches.match(req)))
    );
    return;
  }
  // file (caratteri, icone, catalogo giochi): copia salvata subito, aggiornata in sottofondo
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((r) => {
          if (r.ok) {
            const copy = r.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return r;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { title: "Phantom Trophy", body: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    self.registration.showNotification(d.title || "Phantom Trophy", {
      body: d.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: d.tag || undefined,
      renotify: !!d.tag,
      data: { url: d.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          c.postMessage({ type: "open", url });
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
