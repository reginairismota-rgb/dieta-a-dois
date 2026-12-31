const CACHE = "dieta-a-dois-v65";
const SHELL = [
  "./", "index.html", "styles.css", "config.js", "exercises.js", "manifest.webmanifest", "icon-192.png", "icon-512.png",
  "js/capacitor.js", "js/nucleo.js", "js/treino-local.js", "js/telas.js", "js/folha.js", "js/gestos.js", "js/agenda.js", "js/treino.js", "js/voltar.js", "js/dados.js", "js/alimentos.js", "js/codigo.js", "js/precos.js", "js/ofx.js", "js/financas.js", "js/relatorio.js", "js/push.js", "js/captura.js", "js/offline.js", "js/inicio.js"
];

/* arquivos de fora que nunca mudam no mesmo endereço (versão fixa): ficam guardados entre versões do app */
const EXTRA = "dieta-a-dois-extras";
/* igual ao endereço no index.html (um teste confere) */
const LIB = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.1/dist/umd/supabase.js";
const EXTRA_HOSTS = ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com", "raw.githubusercontent.com"];

self.addEventListener("install", (e) => {
  /* cache: "reload" pula o cache do navegador: a versão nova guarda os arquivos novos de verdade.
     Se algum arquivo falhar (internet caiu no meio), a instalação falha e a versão anterior, completa, continua valendo. */
  e.waitUntil(Promise.all([
    caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))),
    /* sem a biblioteca o app não abre: guarda já na primeira visita */
    caches.open(EXTRA).then(async (c) => { if (!(await c.match(LIB, { ignoreVary: true }))) await c.add(new Request(LIB, { mode: "cors", credentials: "omit" })); }).catch(() => {})
  ]));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== EXTRA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Cópia guardada primeiro: o app abre na hora, mesmo com internet lenta. Uma versão nova chega pelo sw.js
   (aumente o CACHE), que guarda todos os arquivos de novo e mostra o aviso "Saiu uma versão nova".
   Os dados (Supabase) nunca passam pelo cache. */
const put = (name, r, res) => {
  if (res && (res.ok || res.type === "opaque")) { const copy = res.clone(); caches.open(name).then((c) => c.put(r, copy)); }
  return res;
};
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  const own = u.origin === location.origin;
  if (!own && !EXTRA_HOSTS.includes(u.hostname)) return;
  const name = own ? CACHE : EXTRA;
  e.respondWith(
    caches.open(name)
      .then((c) => c.match(r, { ignoreSearch: own, ignoreVary: true }))
      .then((hit) => hit || fetch(own ? r : new Request(r.url, { mode: "cors", credentials: "omit" })).then((res) => put(name, r, res)))
      .catch(() => (r.mode === "navigate" ? caches.match("index.html") : Response.error()))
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
