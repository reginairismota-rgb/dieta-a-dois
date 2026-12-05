const CACHE = "dieta-a-dois-v41";
const SHELL = [
  "./", "index.html", "styles.css", "config.js", "exercises.js", "manifest.webmanifest", "icon-192.png", "icon-512.png",
  "js/nucleo.js", "js/telas.js", "js/folha.js", "js/gestos.js", "js/agenda.js", "js/treino.js", "js/voltar.js", "js/dados.js", "js/alimentos.js", "js/financas.js", "js/relatorio.js", "js/push.js", "js/captura.js", "js/inicio.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Rede primeiro, cache como reserva. Os dados (Supabase) nunca passam pelo cache.
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  const ok = u.origin === location.origin || ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com", "raw.githubusercontent.com"].includes(u.hostname);
  if (!ok) return;
  e.respondWith(
    fetch(r)
      .then((res) => {
        if (res && (res.ok || res.type === "opaque")) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(r, copy));
        }
        return res;
      })
      .catch(() => caches.match(r).then((m) => m || caches.match("index.html")))
  );
});

// Notificação direta (Web Push): mostra o aviso mesmo com o app fechado
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "A Dois", {
    body: d.body || "", icon: "icon-192.png", badge: "icon-192.png", tag: d.tag || undefined, data: { url: d.url || "./" }
  }));
});

// Toque na notificação: abre o app (ou traz para a frente, se já estiver aberto)
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => {
    for (const w of ws) if ("focus" in w) return w.focus();
    return self.clients.openWindow(url);
  }));
});
