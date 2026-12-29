/* Apoio dos testes: servidor estático do app, Supabase simulado em memória e abertura do app já logado.
   Nada aqui acessa o Supabase de verdade: todo pedido para *.supabase.co é respondido pelo simulador. */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const CDN = /https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[^"]+\/dist\/umd\/supabase\.js/;
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml" };

/* ---------- servidor estático ---------- */
function startServer() {
  const override = {}; // caminho -> conteúdo, para simular uma versão nova publicada
  const umd = require.resolve("@supabase/supabase-js/dist/umd/supabase.js");
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p === "/") p = "/index.html";
    if (p === "/__supabase.js") { res.writeHead(200, { "content-type": TYPES[".js"] }); return fs.createReadStream(umd).pipe(res); }
    if (override[p] != null) { res.writeHead(200, { "content-type": TYPES[path.extname(p)] || "text/plain" }); return res.end(override[p]); }
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    let body = fs.readFileSync(file);
    /* a biblioteca do Supabase vem do pacote do npm, e não do CDN */
    if (p === "/index.html") body = body.toString("utf8").replace(CDN, "/__supabase.js");
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
    res.end(body);
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${server.address().port}`, override, close: () => server.close() })));
}

/* ---------- Supabase simulado ---------- */
/* db: { tabela: [linhas] }. Entende os filtros eq, gte, lte, is.null, as faixas offset/limit, upsert (on_conflict),
   select depois de insert/delete e .single(). Guarda cada gravação em `writes`. */
function mockSupabase(db, opts = {}) {
  const state = { online: opts.online !== false, writes: [], nextId: 1000 };
  const filters = (u) => [...u.searchParams].filter(([k]) => !["select", "order", "offset", "limit", "on_conflict", "columns"].includes(k));
  const test = (row, [k, v]) => {
    const val = row[k];
    if (v === "is.null") return val == null;
    const [op, ...rest] = v.split("."), arg = rest.join(".");
    if (op === "eq") return String(val) === arg;
    if (op === "neq") return String(val) !== arg;
    if (op === "gte") return String(val) >= arg;
    if (op === "lte") return String(val) <= arg;
    if (op === "in") return arg.replace(/^\(|\)$/g, "").split(",").includes(String(val));
    return true;
  };
  const handler = async (route) => {
    if (!state.online) return route.abort("internetdisconnected");
    if (state.hold && route.request().method() !== "GET") await state.hold; // internet lenta: segura as gravações
    const req = route.request(), u = new URL(req.url()), m = req.method();
    const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (!u.pathname.startsWith("/rest/v1/")) return json(200, {});
    const t = u.pathname.slice(9);
    if (t.startsWith("rpc/")) { // funções do banco: responde o que o teste definir (padrão: true)
      const args = JSON.parse(req.postData() || "{}");
      state.writes.push({ method: "RPC", table: t.slice(4), args });
      return json(200, opts.rpc && opts.rpc[t.slice(4)] ? opts.rpc[t.slice(4)](args) : true);
    }
    if (t === "couples" && !db.couples) return json(404, { code: "PGRST205", message: "Could not find the table in the schema cache" });
    if (opts.missing && opts.missing.includes(t)) return json(404, { code: "PGRST205", message: "Could not find the table in the schema cache" });
    const rows = (db[t] = db[t] || []);
    const f = filters(u), match = (r) => f.every((x) => test(r, x));
    const one = /vnd\.pgrst\.object/.test(req.headers()["accept"] || "");
    const out = (list) => json(m === "GET" || m === "DELETE" || /return=representation/.test(req.headers()["prefer"] || "") ? 200 : 201, one ? list[0] || null : list);
    if (m === "GET") {
      let list = rows.filter(match);
      const off = +(u.searchParams.get("offset") || 0), lim = u.searchParams.get("limit");
      list = list.slice(off, lim ? off + +lim : undefined);
      return out(list);
    }
    if (m === "POST") {
      const body = [].concat(JSON.parse(req.postData() || "[]"));
      const conflict = u.searchParams.get("on_conflict");
      const saved = body.map((r0) => {
        const r = { ...r0 };
        if (conflict) {
          const keys = conflict.split(","), i = rows.findIndex((x) => keys.every((k) => String(x[k]) === String(r[k])));
          if (i >= 0) { if (/ignore-duplicates/.test(req.headers()["prefer"] || "")) return rows[i]; rows[i] = { ...rows[i], ...r }; return rows[i]; }
        }
        if (r.id == null) r.id = /^(workout_plans|plan_exercises)$/.test(t) ? "u" + state.nextId++ : state.nextId++; // no banco, essas duas usam id de texto
        rows.push(r); return r;
      });
      state.writes.push({ method: "POST", table: t, rows: body, query: u.search });
      if (state.loseReply) { state.loseReply = false; return route.abort("connectionreset"); } // gravou, mas a resposta se perdeu
      return out(saved);
    }
    if (m === "PATCH") {
      const patch = JSON.parse(req.postData() || "{}"), hit = rows.filter(match);
      hit.forEach((r) => Object.assign(r, patch));
      state.writes.push({ method: "PATCH", table: t, patch, query: u.search });
      return out(hit);
    }
    if (m === "DELETE") {
      const gone = rows.filter(match);
      db[t] = rows.filter((r) => !match(r));
      state.writes.push({ method: "DELETE", table: t, query: u.search, count: gone.length });
      return out(gone);
    }
    return json(405, {});
  };
  return { state, handler };
}

/* ---------- abrir o app ---------- */
const AUTH_KEY = "sb-xkxqlfqitbhyyesbasii-auth-token";
async function openApp(server, { db = {}, storage = {}, online = true, missing, rpc, init, viewport = { width: 390, height: 844 }, serviceWorkers = "block" } = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport, serviceWorkers });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const mock = mockSupabase(db, { online, missing, rpc });
  await page.route(/supabase\.co/, mock.handler);
  await page.routeWebSocket(/supabase\.co/, () => {}); // tempo real: aceita e fica quieto
  const now = Math.floor(Date.now() / 1000);
  const seed = { [AUTH_KEY]: JSON.stringify({ access_token: "teste", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token: "r", user: { id: "u1", aud: "authenticated" } }), "dad-me": "a", ...storage };
  /* só na primeira carga: recarregar a página não apaga o que o app guardou */
  await page.addInitScript((s) => { if (sessionStorage.getItem("__seeded")) return; sessionStorage.setItem("__seeded", "1"); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, seed);
  if (init) await page.addInitScript(init);
  await page.goto(server.url + "/index.html");
  await page.waitForFunction(() => !document.getElementById("boot") || document.getElementById("boot").hidden || /Sem internet|Não consegui/.test(document.getElementById("boot").textContent), null, { timeout: 15000 });
  return { browser, page, errors, mock, close: () => browser.close() };
}

/* ---------- dados de exemplo ---------- */
const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const baseDb = () => ({
  people: [{ id: "a", name: "Ana", avoid: [], goal_kg: 60, kcal: 1800, protein: 120 }, { id: "b", name: "Beto", avoid: [] }],
  meals: [{ id: 10, person: "a", name: "Café da manhã", default_time: "07:00:00", remind: true, position: 1 },
          { id: 20, person: "a", name: "Almoço", default_time: "12:30:00", remind: true, position: 2 },
          { id: 30, person: "a", name: "Jantar", default_time: "19:30:00", remind: true, position: 3 }],
});
const snapshot = (extra = {}) => JSON.stringify({ t: Date.now() - 3600e3,
  people: { a: { name: "Ana", avoid: [], topic: "" }, b: { name: "Beto", avoid: [], topic: "" } },
  weights: [], meals: { a: [], b: [] }, logAll: [], shop: {}, dayTypes: { a: [], b: [] }, mealTimes: {}, week: { a: {}, b: {} }, over: { a: {}, b: {} },
  plans: { a: [], b: [] }, wsched: { a: [], b: [] }, sets: [], sessions: [], custom: [], diet: { a: [], b: [] }, dietOk: true,
  fin: { ok: true, month: day(0).slice(0, 7), income: [], cats: [], exp: [], setl: [], bills: [], pays: [], goals: [], moves: [] }, histFrom: day(120), ...extra });

module.exports = { startServer, mockSupabase, openApp, day, baseDb, snapshot };
