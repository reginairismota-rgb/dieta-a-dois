/* Testes do A Dois no navegador (Chromium, sem interface), com o Supabase simulado.
   Rodar: npm test */
"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startServer, openApp, day, baseDb, snapshot } = require("./helpers.cjs");

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

test("abre e mostra todas as abas sem erro", async () => {
  const db = { ...baseDb(),
    weights: [{ person: "a", date: day(10), kg: 65 }, { person: "a", date: day(2), kg: 64 }],
    workout_plans: [{ id: "p1", person: "a", name: "Treino A", position: 1 }],
    plan_exercises: [{ id: "e1", plan_id: "p1", position: 1, ex_key: null, ex_name: "Supino", sets: 3, reps: 10, rest_s: 60 }],
    workout_sets: [{ id: 1, person: "a", date: day(3), plan_id: "p1", ex_key: null, ex_name: "Supino", set_no: 1, reps: 10, kg: 40, created_at: day(3) + "T10:00:00Z" }],
    fin_categories: [{ id: 1, name: "Mercado", position: 1 }],
    fin_expenses: [{ id: 1, date: day(0), description: "Feira", amount: 80, category_id: 1, paid_by: "a", scope: "casal" }] };
  const app = await openApp(server, { db });
  try {
    const { page } = app;
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgb(9, 9, 11)", "o CSS carregou");
    const tabs = ["hoje", "refeicoes", "dieta", "receitas", "compras", "planos", "historico", "sttreinos", "peso", "fgastos", "forc", "fcontas", "fmetas", "agenda", "nos", "ajustes", "backup"];
    for (const t of tabs) {
      const ok = await page.evaluate((x) => { S.tab = x; S.exv = null; renderAll(); const e = document.getElementById("tab-" + x); return e.classList.contains("on") && e.offsetHeight > 50; }, t);
      assert.ok(ok, "a aba " + t + " abriu");
    }
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("abas: Corpo fica no Treino, abre de onde parou e cabe em 360 px", async () => {
  const db = { ...baseDb(), weights: [{ id: 1, person: "a", date: day(7), kg: 64.2 }, { id: 2, person: "a", date: day(1), kg: 63.9 }] };
  const app = await openApp(server, { db, viewport: { width: 360, height: 780 }, storage: { "dad-ui": '{"tab":"peso"}' } });
  try {
    const { page } = app;
    assert.deepEqual(await page.evaluate(() => ({ dieta: GROUPS.dieta.map((x) => x[1]), treino: GROUPS.treino.map((x) => x[1]) })),
      { dieta: ["Refeições", "Plano", "Receitas", "Compras"], treino: ["Treinos", "Histórico", "Estatísticas", "Corpo"] });
    assert.equal(await page.evaluate(() => S.tab), "peso", "a última aba salva (Corpo) continua abrindo");
    assert.equal(await page.getAttribute("nav.tabs [data-g=treino]", "aria-current"), "page", "dentro do Treino");
    assert.deepEqual(await page.evaluate(() => [subNeighbor(-1), subNeighbor(1)]), ["sttreinos", null], "deslizar segue a nova ordem");
    await page.evaluate(() => goTab("compras"));
    assert.equal(await page.evaluate(() => subNeighbor(1)), null, "Compras é a última da Dieta");
    await page.evaluate(() => goTab("hoje"));
    await page.click("#hoje-top [data-tab=peso]");
    assert.equal(await page.evaluate(() => S.tab), "peso", "Ver evolução abre o Corpo");
    assert.equal(await page.getAttribute("nav.tabs [data-g=treino]", "aria-current"), "page");
    for (const t of ["refeicoes", "planos"]) {
      await page.evaluate((x) => goTab(x), t);
      /* espera o sublinhado terminar de deslizar: no caminho ele passa um pouco da borda */
      await page.evaluate(() => Promise.all(document.getElementById("subnav").getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))));
      const fit = await page.$$eval("#subnav button", (bs) => { const sn = document.getElementById("subnav"), r = sn.getBoundingClientRect();
        return { n: bs.length, strip: sn.scrollWidth <= sn.clientWidth, cut: bs.filter((b) => { const q = b.getBoundingClientRect(); return q.left < r.left - 0.5 || q.right > r.right + 0.5 || b.scrollWidth > b.clientWidth; }).map((b) => b.textContent) }; });
      assert.deepEqual(fit, { n: 4, strip: true, cut: [] }, "as 4 abas cabem em 360 px (" + t + ")");
    }
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("sem internet: abre com a cópia local e guarda os registros na fila", async () => {
  const app = await openApp(server, { online: false, storage: {
    "dad-couple-info": JSON.stringify({ multi: false, couple: null }),
    "dad-snap-single": snapshot({ weights: [{ person: "a", date: day(7), kg: 64.2 }], shop: { leite: { name: "Leite", qty: "2 L", cat: "Laticínios", note: "", bought: false } } }) } });
  try {
    const { page } = app;
    assert.ok(await page.isVisible("#app"), "o app abriu");
    assert.match(await page.textContent("#banner"), /Sem internet: mostrando os dados salvos/);
    await page.click('#hoje-peso [data-act=sheet]'); // atalho "Hora de se pesar" abre a folha do peso
    await page.fill("#wf-kg", "63,8");
    await page.click("#wf button[type=submit]");
    await page.waitForSelector("#sh-peso", { state: "hidden" });
    await page.evaluate(() => { S.tab = "compras"; S.filter = "todos"; renderAll(); });
    await page.check("[data-shop=leite]");
    await page.waitForFunction(() => OQ.length === 2);
    assert.deepEqual(await page.evaluate(() => OQ.map((o) => o.table + ":" + o.op)), ["weights:upsert", "shopping:update"]);
    assert.equal(await page.textContent("#netpill"), "2 para enviar");
    await page.reload();
    await page.waitForSelector("#app:not([hidden])");
    assert.deepEqual(await page.evaluate(() => S.weights.filter((w) => w.pend).map((w) => w.kg)), [63.8], "a fila sobrevive a recarregar");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

/* o login do Supabase vence em 1 h: sem internet, renovar ficava tentando por até 30 s com a tela parada,
   e depois ia para o login se o celular achasse que tinha rede (Wi-Fi sem internet) */
for (const onLine of [false, true]) {
  test("sem internet com o login vencido: abre na hora com a cópia local" + (onLine ? " (celular acha que tem rede)" : ""), async () => {
    const past = Math.floor(Date.now() / 1000) - 7200;
    const t0 = Date.now();
    const app = await openApp(server, { online: false,
      init: onLine ? () => { Object.defineProperty(Navigator.prototype, "onLine", { get: () => true }); } : undefined,
      storage: {
        "sb-xkxqlfqitbhyyesbasii-auth-token": JSON.stringify({ access_token: "velho", token_type: "bearer", expires_in: 3600, expires_at: past, refresh_token: "r", user: { id: "u1", aud: "authenticated" } }),
        "dad-couple-info": JSON.stringify({ multi: false, couple: null }),
        "dad-snap-single": snapshot({ weights: [{ person: "a", date: day(7), kg: 64.2 }] }) } });
    try {
      const { page } = app;
      assert.ok(await page.isVisible("#app"), "o app abriu");
      assert.ok(Date.now() - t0 < 8000, "abriu sem esperar a renovação do login");
      await page.waitForFunction(() => /Sem internet/.test(document.getElementById("banner").textContent), null, { timeout: 40000 });
      assert.ok(await page.isVisible("#app"), "continua no app (não foi para o login)");
      assert.ok(!(await page.isVisible("#auth")), "sem tela de login");
      assert.deepEqual(app.errors, []);
    } finally { await app.close(); }
  });
}

test("abertura rápida: mostra a cópia local na hora e troca pelos dados do banco quando chegam", async () => {
  const db = { ...baseDb(), weights: [{ person: "a", date: day(1), kg: 62.5 }] };
  /* segura as leituras do banco até o teste liberar: o app precisa abrir antes delas */
  const init = () => { const f = window.fetch; let go; window.__go = new Promise((r) => { go = r; }); window.__release = () => go();
    window.fetch = (u, o) => (/supabase\.co/.test(String(u && u.url || u)) ? window.__go.then(() => f(u, o)) : f(u, o)); };
  const app = await openApp(server, { db, init, storage: {
    "dad-couple-info": JSON.stringify({ multi: false, couple: null }),
    "dad-snap-single": snapshot({ weights: [{ person: "a", date: day(7), kg: 64.2 }] }) } });
  try {
    const { page } = app;
    assert.ok(await page.isVisible("#app"), "o app abriu sem esperar o banco");
    assert.deepEqual(await page.evaluate(() => S.weights.map((w) => w.kg)), [64.2], "com a cópia local");
    await page.evaluate(() => window.__release());
    await page.waitForFunction(() => S.weights.length === 1 && S.weights[0].kg === 62.5);
    assert.equal((await page.textContent("#banner")).trim(), "", "sem aviso de internet");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("quando a internet volta, envia a fila na ordem", async () => {
  const db = { ...baseDb(), workout_plans: [{ id: "p1", person: "a", name: "Treino A", position: 1 }],
    plan_exercises: [{ id: "e1", plan_id: "p1", position: 1, ex_key: null, ex_name: "Supino", sets: 3, reps: 10, rest_s: 60 }] };
  const app = await openApp(server, { db });
  try {
    const { page, mock } = app;
    mock.state.online = false;
    await page.evaluate(async () => { await ACT.trstart({ dataset: { id: "p1" } }); S.tr.plan = "p1"; S.tab = "planos"; renderAll();
      document.getElementById("kg-e1").value = "40"; document.getElementById("rp-e1").value = "10"; await ACT.addset({ dataset: { id: "e1" } }); await ACT.trfinish(); });
    assert.deepEqual(await page.evaluate(() => OQ.map((o) => o.table + ":" + o.op)), ["workout_sessions:insert", "workout_sets:insert"], "o fim do treino entra no início, que ainda não foi enviado");
    mock.state.online = true;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.waitForFunction(() => OQ.length === 0);
    assert.deepEqual(mock.state.writes.map((w) => w.method + " " + w.table), ["POST workout_sessions", "POST workout_sets"]);
    assert.ok(mock.state.writes[0].rows[0].ended_at, "com a hora do fim");
    assert.equal(mock.state.writes[1].rows[0].kg, 40);
    assert.ok(await page.evaluate(() => document.getElementById("netpill").hidden), "a pílula some");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("compras: preço de cada item soma o total, e tudo funciona sem internet", async () => {
  const db = { ...baseDb(), shopping: [
    { id: "leite", name: "Leite", qty: "2 L", cat: "Laticínios", note: "", bought: false, price: 8.5 },
    { id: "arroz", name: "Arroz", qty: "5 kg", cat: "Grãos e massas", note: "", bought: true, bought_by: "b", price: null },
    { id: "cafe", name: "Café", qty: "500 g", cat: "Outros", note: "", bought: false, price: null }] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"compras"}' } });
  try {
    const { page, mock } = app;
    await page.evaluate(() => { S.filter = "todos"; renderCompras(); });
    assert.match(await page.textContent("#shop-all"), /8,50/);
    assert.match(await page.textContent("#shop-cart"), /0,00/);
    assert.match(await page.textContent("#shop-total"), /2 itens ainda sem preço/);
    await page.fill("[data-price=arroz]", "25,90");
    assert.match(await page.textContent("#shop-all"), /34,40/, "soma enquanto digita");
    await page.press("[data-price=arroz]", "Enter");
    await page.waitForFunction(() => S.shop.arroz.price === 25.9);
    assert.equal(db.shopping.find((r) => r.id === "arroz").price, 25.9, "o preço foi para o banco");
    assert.match(await page.textContent("#shop-cart"), /25,90/);

    mock.state.online = false;
    await page.evaluate(() => openSheet("sh-shop"));
    await page.fill("#sf-name", "Feijão");
    await page.fill("#sf-price", "7");
    await page.click("#sf button[type=submit]");
    await page.waitForSelector("#sh-shop", { state: "hidden" });
    assert.equal(await page.evaluate(() => S.shop.feijao && S.shop.feijao.price), 7, "o item novo aparece na hora");
    await page.check("[data-shop=leite]");
    await page.waitForFunction(() => S.shop.leite.bought && !pend); // sem internet a tela é redesenhada no quadro seguinte (sched)
    assert.match(await page.textContent("#shop-cart"), /34,40/);
    await page.click("[data-act=delitem][data-id=cafe]");
    await page.waitForFunction(() => !S.shop.cafe);
    await page.click("#newweek"); await page.click("#newweek");
    await page.waitForFunction(() => Object.values(S.shop).every((i) => !i.bought));
    assert.deepEqual(await page.evaluate(() => OQ.filter((o) => o.table !== "shop_prices").map((o) => o.table + ":" + o.op)), ["shopping:upsert", "shopping:update", "shopping:delete", "shopping:update"]);

    await page.reload();
    await page.waitForSelector("#app:not([hidden])");
    assert.deepEqual(await page.evaluate(() => Object.keys(S.shop).sort()), ["arroz", "feijao", "leite"], "a fila vale depois de recarregar sem internet");

    mock.state.online = true;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.waitForFunction(() => OQ.length === 0);
    await page.waitForFunction(() => S.shop.feijao && !S.offline);
    assert.deepEqual(db.shopping.map((r) => r.id + (r.bought ? "+" : "-") + (r.price ?? "")).sort(), ["arroz-25.9", "feijao-7", "leite-8.5"]);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("compras: sem a coluna de preço no banco, o preço fica no celular", async () => {
  const db = { ...baseDb(), shopping: [{ id: "leite", name: "Leite", qty: "2 L", cat: "Laticínios", note: "", bought: false }] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"compras"}' } });
  try {
    const { page, mock } = app;
    await page.fill("[data-price=leite]", "9");
    await page.press("[data-price=leite]", "Enter");
    await page.waitForFunction(() => S.shop.leite.price === 9);
    assert.ok(!mock.state.writes.some((w) => w.table === "shopping"), "não tenta gravar uma coluna que não existe");
    assert.match(await page.textContent("#shop-total"), /compras_preco\.sql/);
    await page.reload();
    await page.waitForSelector("#app:not([hidden])");
    await page.waitForFunction(() => S.shop.leite && S.shop.leite.price === 9);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("registro rápido: igual a ontem e comer de novo", async () => {
  const db = { ...baseDb(), meal_log: [
    { id: 1, person: "a", date: day(1), slot_id: 10, name: "Pão com ovo", kcal: 320, protein: 18, carbs: 30, fat: 12, eaten_at: "07:10" },
    { id: 2, person: "a", date: day(1), slot_id: 10, name: "Café com leite", kcal: 90, protein: 5, carbs: 8, fat: 3, eaten_at: "07:12" },
    { id: 3, person: "a", date: day(3), slot_id: 20, name: "Marmita", kcal: 550, protein: 42, carbs: 55, fat: 14, eaten_at: "12:40" },
    { id: 4, person: "a", date: day(5), slot_id: 20, name: "Marmita", kcal: 550, protein: 42, carbs: 55, fat: 14, eaten_at: "12:30" }] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"refeicoes"}' } });
  try {
    const { page, mock } = app;
    assert.equal(await page.textContent('#slots [data-act=repslot][data-id="10"]'), "Igual a ontem");
    assert.equal(await page.textContent("#recent .pill >> nth=0"), "Marmita550 kcal · P 42", "a mais frequente vem primeiro");
    await page.click('#slots [data-act=repslot][data-id="10"]');
    await page.waitForFunction(() => S.log.length === 2);
    assert.deepEqual(mock.state.writes.map((w) => w.rows[0].name), ["Pão com ovo", "Café com leite"]);
    await page.click('#recent .pill:has-text("Marmita")');
    await page.waitForFunction(() => S.log.length === 3);
    assert.equal(mock.state.writes[2].rows[0].slot_id, 20, "entra no almoço, a refeição de origem");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("apagar com Desfazer e segundo toque no que leva outras coisas junto", async () => {
  const db = { ...baseDb(), meal_log: [{ id: 1, person: "a", date: day(0), slot_id: 20, name: "Marmita", kcal: 550, protein: 40, carbs: 50, fat: 12, eaten_at: "12:40" }],
    day_types: [{ id: "t1", person: "a", name: "Faculdade", position: 1 }] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"refeicoes"}' } });
  try {
    const { page } = app;
    await page.click("[data-act=dellog]");
    await page.waitForSelector("#toast .undo");
    assert.equal(await page.evaluate(() => S.log.length), 0);
    await page.click("#toast .undo");
    await page.waitForFunction(() => S.log.length === 1);
    assert.equal(await page.evaluate(() => S.log[0].name), "Marmita", "voltou igual");
    await page.evaluate(() => { S.tab = "ajustes"; renderAll(); });
    await page.click("[data-act=ajgo][data-to=dias]");
    await page.click("[data-act=deltype]");
    assert.equal(await page.textContent("[data-act=deltype]"), "Toque de novo para apagar");
    assert.equal(await page.evaluate(() => S.dayTypes.a.length), 1, "o primeiro toque não apaga");
    await page.click("[data-act=deltype]");
    await page.waitForFunction(() => S.dayTypes.a.length === 0);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("cálculos: dinheiro, CSV, 1RM e gráficos acessíveis", async () => {
  const db = { ...baseDb(), weights: [{ person: "a", date: day(20), kg: 66 }, { person: "a", date: day(1), kg: 64.2 }] };
  const app = await openApp(server, { db });
  try {
    const { page } = app;
    const r = await page.evaluate(() => ({
      money: [money("1.234,56"), money("R$ 87,90"), money("12.5"), money("")],
      csv: parseCSV('data;exercício;peso\n2026-01-02;"Supino, reto";40'),
      kind: analyseCSV("data,exercicio,peso,repeticoes\n2026-01-02,Supino,40,10").kind,
      rm: Math.round(e1rm(100, 5)),
      label: (S.tab = "peso", renderAll(), document.querySelector("#chart svg").getAttribute("aria-label")) }));
    assert.deepEqual(r.money, [1234.56, 87.9, 12.5, null]);
    assert.deepEqual(r.csv[1], ["2026-01-02", "Supino, reto", "40"]);
    assert.equal(r.kind, "treino", "histórico de treinos");
    assert.equal(r.rm, 113);
    assert.match(r.label, /Ana: 2 registros de peso, de 66,0 kg .* a 64,2 kg .*menos 1,8 kg/);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("avisa quando sai uma versão nova", async () => {
  const app = await openApp(server, { db: baseDb(), serviceWorkers: "allow" });
  try {
    const { page } = app;
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 });
    assert.ok(await page.evaluate(() => document.getElementById("update").hidden), "na primeira instalação não avisa");
    const fs = require("fs"), path = require("path");
    server.override["/sw.js"] = fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8") + "\n// versão nova\n";
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await page.waitForSelector("#update:not([hidden])", { timeout: 10000 });
    assert.match(await page.textContent("#update"), /versão nova/);
    assert.deepEqual(app.errors, []);
  } finally { delete server.override["/sw.js"]; await app.close(); }
});

test("alimentos e calculadora: envia o que estava no celular para o banco", async () => {
  const db = baseDb();
  db.people.forEach((p) => { p.calc = null; }); // coluna calc existe (alimentos_e_meta.sql rodado)
  db.foods_custom = [{ id: 1, name: "Tapioca", kcal: 240, protein: 0, carbs: 60, fat: 0, liquid: false }];
  const app = await openApp(server, { db, storage: {
    "dad-foods2": JSON.stringify([["Tapioca", 240, 0, 60, 0, "Meus alimentos", 100, 0], ["Kefir", 60, 3.5, 4, 3, "Meus alimentos", 100, 1]]),
    "dad-calc-a": JSON.stringify({ age: "31", sex: "f", act: "1.55", def: "500" }) } });
  try {
    const { page } = app;
    await page.waitForFunction(() => !localStorage.getItem("dad-foods2") && !localStorage.getItem("dad-calc-a"));
    assert.deepEqual(db.foods_custom.map((f) => f.name).sort(), ["Kefir", "Tapioca"], "só o que faltava foi enviado");
    assert.equal(db.foods_custom.find((f) => f.name === "Kefir").liquid, true);
    assert.deepEqual(db.people.find((p) => p.id === "a").calc, { age: "31", sex: "f", act: "1.55", def: "500" });
    // alimento novo vai para o banco e aparece na busca
    await page.evaluate(async () => { document.getElementById("plc-n").value = "Cuscuz"; document.getElementById("plc-k").value = "112"; await ACT.plcustom(); });
    assert.ok(db.foods_custom.some((f) => f.name === "Cuscuz" && Number(f.kcal) === 112));
    assert.ok(await page.evaluate(() => foodSearch("cusc").some((f) => f[0] === "Cuscuz")));
    // a calculadora salva no banco
    await page.evaluate(() => { S.tab = "ajustes"; S.aj = "perfil"; renderAll(); calcInit(); });
    assert.equal(await page.inputValue("#cf-age"), "31");
    await page.fill("#cf-age", "32");
    await new Promise((r) => setTimeout(r, 1200));
    assert.equal(db.people.find((p) => p.id === "a").calc.age, "32");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("alimentos e calculadora: sem o script novo, continuam no celular", async () => {
  const app = await openApp(server, { db: baseDb(), missing: ["foods_custom"] });
  try {
    const { page } = app;
    await page.evaluate(async () => { document.getElementById("plc-n").value = "Cuscuz"; document.getElementById("plc-k").value = "112"; await ACT.plcustom(); });
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("dad-foods2"))[0][0]), "Cuscuz");
    assert.match(await page.textContent("#toast"), /neste celular/);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("alimentos: farofa caseira aparece na busca e soma no prato", async () => {
  const app = await openApp(server, { db: baseDb() });
  try {
    const { page } = app;
    const r = await page.evaluate(() => {
      const f = foodSearch("farofa")[0];
      S.plate = [{ n: f[0], k: f[1], p: f[2], c: f[3], f: f[4], g: f[6], u: "gramas" }];
      return { name: f[0], total: plTotText() };
    });
    assert.deepEqual(r, { name: "Farofa caseira", total: "116 kcal · P 0,5 g · C 17,9 g · G 4,8 g" });
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("lista de compras montada pela dieta padrão", async () => {
  const D = (id, person, meal, food, qty) => ({ id, person, meal, food, qty, kcal: 100, protein: 1, carbs: 1, fat: 1, position: id });
  const db = { ...baseDb(),
    diet_plan: [D(1, "a", "Almoço", "Arroz branco cozido", "100 g"), D(2, "a", "Jantar", "Arroz branco cozido", "80 g"),
      D(3, "a", "Café da manhã", "Ovo cozido", "2 unidades"), D(4, "a", "Café da manhã", "Pão de forma", "2 fatias"),
      D(5, "b", "Almoço", "Peito de frango grelhado", "0,2 kg"), D(6, "b", "Lanche", "Leite", "200 ml"), D(7, "b", "Lanche", "Banana", "1")],
    shopping: [{ id: "leite", name: "Leite", qty: "2 L", cat: "Laticínios", note: "", bought: false },
               { id: "banana", name: "Banana", qty: "6", cat: "Frutas", note: "", bought: true, bought_by: "a" }] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"compras"}' } });
  try {
    const { page, mock } = app;
    const rows = () => page.evaluate(() => [...document.querySelectorAll("#fd-body .item")].map((e) => e.querySelector(".nm").textContent + " | " + e.querySelector(".q").textContent + " | " + (e.querySelector("input").checked ? "x" : " ")));
    assert.deepEqual(await rows(), [
      "Ovo | 14 unidades · Proteínas | x",
      "Peito de frango | 1,4 kg · Proteínas | x",
      "Leite | 1,4 L · Laticínios · já está na lista |  ",
      "Arroz branco | 1,3 kg · Grãos e massas | x",
      "Pão de forma | 14 fatias · Grãos e massas | x",
      "Banana | 7 unidades · Frutas · comprado antes, volta para a lista | x"]);
    await page.click('[data-act=fddays][data-d="3"]');
    await page.click('[data-act=fdwho][data-w="eu"]');
    assert.deepEqual((await rows()).map((r) => r.split(" | ")[0] + " " + r.split(" | ")[1].split(" · ")[0]), ["Ovo 6 unidades", "Arroz branco 540 g", "Pão de forma 6 fatias"]);
    await page.uncheck("#fd-ovo");
    assert.equal(await page.textContent("[data-act=fdadd]"), "Adicionar 2 itens à lista");
    await page.click("[data-act=fdadd]");
    await page.waitForFunction(() => S.shop["arroz-branco"]);
    assert.deepEqual(mock.state.writes.at(-1).rows.map((r) => r.name + " " + r.qty), ["Arroz branco 540 g", "Pão de forma 6 fatias"]);
    assert.equal(db.shopping.find((r) => r.id === "arroz-branco").note, "Pela dieta, 3 dias");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("relatório mensal do casal", async () => {
  const m = day(0).slice(0, 7), prev = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); })();
  const db = { ...baseDb(),
    weights: [{ person: "a", date: prev + "-28", kg: 66 }, { person: "a", date: m + "-01", kg: 65.5 }, { person: "a", date: m + "-02", kg: 64.9 }],
    meal_log: [ // Ana, meta 1800 kcal e 120 g de proteína: dia 1 na meta (1500), dia 2 acima (2000)
      { id: 1, person: "a", date: m + "-01", slot_id: 10, name: "x", kcal: 900, protein: 70, carbs: 0, fat: 0, eaten_at: "08:00" },
      { id: 2, person: "a", date: m + "-01", slot_id: 20, name: "y", kcal: 600, protein: 55, carbs: 0, fat: 0, eaten_at: "12:00" },
      { id: 3, person: "a", date: m + "-02", slot_id: 20, name: "z", kcal: 2000, protein: 60, carbs: 0, fat: 0, eaten_at: "12:00" }],
    workout_sets: [{ id: 1, person: "b", date: m + "-01", plan_id: "p", ex_key: null, ex_name: "Supino", set_no: 1, reps: 10, kg: 50, created_at: m + "-01T10:00:00Z" },
                   { id: 2, person: "b", date: m + "-02", plan_id: "p", ex_key: null, ex_name: "Supino", set_no: 1, reps: 8, kg: 60, created_at: m + "-02T10:00:00Z" }],
    fin_categories: [{ id: 1, name: "Mercado", position: 1 }, { id: 2, name: "Lazer", position: 2 }],
    fin_expenses: [{ id: 1, date: m + "-01", description: "Feira", amount: 300, category_id: 1, paid_by: "a", scope: "casal" },
                   { id: 2, date: m + "-02", description: "Cinema", amount: 100, category_id: 2, paid_by: "b", scope: "casal" },
                   { id: 3, date: m + "-02", description: "Livro", amount: 50, category_id: 2, paid_by: "b", scope: "b" },
                   { id: 4, date: prev + "-10", description: "Feira", amount: 500, category_id: 1, paid_by: "a", scope: "casal" }],
    fin_goals: [{ id: 1, name: "Viagem", target: 5000, archived: false }], fin_goal_moves: [{ id: 1, goal_id: 1, person: "a", date: m + "-02", amount: 200 }] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"nos"}' } });
  try {
    const { page } = app;
    const text = (await page.evaluate(() => S.repText)).replace(/\u00a0/g, " "); // a moeda usa espaço não separável
    const lines = text.split("\n");
    assert.match(lines[0], /^A Dois · relatório de /);
    assert.equal(lines[1], "Ana: peso 66,0 → 64,9 kg (−1,1 kg); sem treinos registrados; registrou refeições em 2 dias (média de 1.750 kcal, 1 dia na meta).");
    assert.equal(lines[2], "Beto: treinou 2 dias (2 séries).");
    assert.equal(lines[3], "Casal: gastou R$ 400,00 em gastos do casal (−20% que o mês anterior); mais gasto: Mercado (R$ 300,00); guardaram R$ 200,00 nas metas.");
    assert.match(await page.textContent("#rep-body"), /Dias com a proteína da meta1 de 2/);
    await page.click("[data-act=repm][data-d='-1']");
    const prevText = (await page.evaluate(() => S.repText)).replace(/\u00a0/g, " ");
    assert.match(prevText, /Ana: peso 66,0 kg \(uma pesagem\)/);
    assert.match(prevText, /Casal: gastou R\$ 500,00/);
    assert.ok(await page.isDisabled("[data-act=repm][data-d='1']") === false);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("notificação direta: ativar, testar e desativar neste celular", async () => {
  const fs = require("fs"), path = require("path");
  const cfg = fs.readFileSync(path.join(__dirname, "..", "config.js"), "utf8");
  const key = "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";
  // celular simulado: permissão concedida e um serviço de push falso
  const init = () => {
    Notification.requestPermission = async () => "granted";
    Object.defineProperty(Notification, "permission", { get: () => "granted" });
    let sub = null;
    PushManager.prototype.getSubscription = async () => sub;
    PushManager.prototype.subscribe = async (o) => { sub = { endpoint: "https://push.exemplo/celular-1", options: { applicationServerKey: o.applicationServerKey.buffer },
      toJSON: () => ({ endpoint: sub.endpoint, keys: { p256dh: "chave-p256dh", auth: "chave-auth" } }), unsubscribe: async () => { sub = null; return true; } }; return sub; };
  };
  // sem a chave em config.js: explica que falta configurar
  let app = await openApp(server, { db: baseDb(), init, serviceWorkers: "allow", storage: { "dad-ui": '{"tab":"ajustes","aj":"avisos"}' } });
  try {
    await app.page.waitForSelector("#push-box h3");
    assert.match(await app.page.textContent("#push-box"), /ainda não foi configurada/);
  } finally { await app.close(); }
  server.override["/config.js"] = cfg.replace('VAPID_PUBLIC_KEY: ""', 'VAPID_PUBLIC_KEY: "' + key + '"');
  const db = baseDb();
  app = await openApp(server, { db, init, serviceWorkers: "allow", storage: { "dad-ui": '{"tab":"ajustes","aj":"avisos"}' } });
  try {
    const { page, mock } = app;
    await page.waitForSelector("[data-act=pushon]");
    await page.click("[data-act=pushon]");
    await page.waitForSelector("[data-act=pushoff]");
    assert.deepEqual(db.push_subscriptions.map((s) => [s.person, s.endpoint, s.p256dh, s.auth]), [["a", "https://push.exemplo/celular-1", "chave-p256dh", "chave-auth"]]);
    await page.click("[data-act=pushtest]");
    await page.waitForFunction(() => /Enviado/.test(document.getElementById("toast").textContent));
    assert.deepEqual(mock.state.writes.find((w) => w.method === "RPC").args, { p_person: "a" });
    await page.click("[data-act=pushoff]");
    await page.waitForSelector("[data-act=pushon]");
    assert.equal(db.push_subscriptions.length, 0, "a inscrição saiu do banco");
    assert.deepEqual(app.errors, []);
  } finally { delete server.override["/config.js"]; await app.close(); }
});

test("treino em andamento: o menu ⋯ do exercício abre e muda as séries", async () => {
  const db = { ...baseDb(), workout_plans: [{ id: "p1", person: "a", name: "Treino A", position: 1 }],
    plan_exercises: [{ id: "e1", plan_id: "p1", position: 1, ex_key: null, ex_name: "Supino", sets: 3, reps: 10, rest_s: 60 },
      { id: "e2", plan_id: "p1", position: 2, ex_key: null, ex_name: "Remada", sets: 3, reps: 10, rest_s: 60 }],
    workout_sets: [{ id: 1, person: "a", date: day(0), plan_id: "p1", ex_key: null, ex_name: "Supino", set_no: 1, reps: 10, kg: 40, created_at: day(0) + "T10:00:00Z" }] };
  const app = await openApp(server, { db });
  try {
    const { page } = app;
    await page.evaluate(() => { S.tab = "planos"; S.exv = null; S.tr.plan = "p1"; renderAll(); });
    await page.click("[data-act=trstart]");
    await page.focus("#kg-e1"); // com o teclado aberto no peso
    await page.click("[data-act=exmenu][data-id=e1]");
    await page.waitForSelector(".exedit");
    assert.match(await page.textContent(".exedit"), /já feita hoje continua no histórico/);
    assert.ok(await page.isVisible("[data-act=exswap][data-id=e1]"), "o botão Trocar aparece");
    await page.click("[data-act=exstep][data-f=sets][data-d='1']");
    await page.waitForFunction(() => trPl().exs[0].sets === 4 && S.plans[S.sel][0].exs[0].sets === 3);
    await page.click("[data-act=exmenu][data-id=e2]");
    assert.equal(await page.locator(".exedit").count(), 1, "abrir outro fecha o primeiro");
    assert.ok(await page.isVisible("[data-act=exswap][data-id=e2]"));
    assert.equal(await page.textContent("[data-act=exmenu][data-id=e1]"), "⋯");
    await page.click("[data-act=exmenu][data-id=e2]");
    assert.equal(await page.locator(".exedit").count(), 0, "tocar de novo fecha");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("editar treino: × remove o exercício com Desfazer e apaga o treino com segundo toque", async () => {
  const ex = (id, pos, name) => ({ id, plan_id: "p1", position: pos, ex_key: null, ex_name: name, sets: 3, reps: 10, rest_s: 60 });
  const db = { ...baseDb(), workout_plans: [{ id: "p1", person: "a", name: "Treino A", position: 1 }],
    plan_exercises: [ex("e1", 1, "Supino"), ex("e2", 2, "Elevação lateral com halteres sentado no banco inclinado")] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"planos"}' } });
  try {
    const { page } = app;
    await page.setViewportSize({ width: 360, height: 740 });
    await page.click("[data-act=plmenu][data-id=p1]");
    await page.click("[data-act=pledit]");
    const rm = page.getByRole("button", { name: "Remover Supino do treino", exact: true });
    const del = page.getByRole("button", { name: "Apagar o treino Treino A", exact: true });
    const bad = await page.evaluate(() => { const i = document.createElement("i"); i.style.color = "var(--bad)"; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; });
    for (const b of [rm, del]) {
      assert.equal(await b.textContent(), "×");
      assert.equal(await b.evaluate((e) => getComputedStyle(e).color), bad, "vermelho sem toque");
      const r = await b.boundingBox();
      assert.ok(r.width >= 44 && r.height >= 44, "área de toque de 44 px");
    }
    const inp = await page.locator("#plname").boundingBox(), dx = await del.boundingBox();
    assert.ok(dx.x >= inp.x + inp.width && Math.abs(dx.y + dx.height / 2 - inp.y - inp.height / 2) < 2, "× ao lado do nome do treino");
    /* mede os dois no mesmo instante: uma imagem que carrega no meio desloca a tela */
    for (const [h, r] of await page.$$eval(".exhd", (l) => l.map((e) => [e, e.querySelector("[data-act=exdel]")].map((x) => { const b = x.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width }; })))) {
      assert.ok(Math.abs(r.x + r.width - h.x - h.width) < 1 && r.y - h.y < 2, "× no canto direito do cabeçalho");
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "cabe em 360 px");
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "/editar.png" });

    await rm.click();
    await page.waitForFunction(() => document.querySelectorAll("[data-act=exdel]").length === 1);
    await page.click("#toast .undo");
    await rm.waitFor();

    const arm = page.locator("#treino-body [data-act=delplan]");
    await del.click();
    assert.equal(await arm.textContent(), "Apagar?");
    assert.equal(await arm.evaluate((e) => getComputedStyle(e).color), bad);
    assert.equal(db.workout_plans.length, 1, "o primeiro toque não apaga");
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "/armado.png" });
    await del.waitFor({ timeout: 6000 });
    assert.equal(await arm.textContent(), "×", "volta a ser × depois dos 4 segundos");

    await del.click();
    await arm.click();
    await page.waitForFunction(() => !document.querySelector("#plname") && !document.querySelector(".plancard"));
    await page.waitForFunction(() => OQ.length === 0);
    assert.ok(app.mock.state.writes.some((w) => w.table === "workout_plans" && w.method === "DELETE"), "o segundo toque apaga");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("treino: arrastar pela alça muda a ordem e grava; no treino o topo fica compacto", async () => {
  const db = { ...baseDb(), workout_plans: [{ id: "p1", person: "a", name: "Treino A", position: 1 }],
    plan_exercises: ["Supino", "Remada", "Agachamento", "Rosca"].map((n, i) => ({ id: "e" + (i + 1), plan_id: "p1", position: i + 1, ex_key: null, ex_name: n, sets: 3, reps: 10, rest_s: 60 })) };
  const app = await openApp(server, { db });
  try {
    const { page } = app;
    const order = () => page.$$eval("#treino-body [data-exid]", (l) => l.map((e) => e.dataset.exid).join());
    const saved = () => [...db.plan_exercises].sort((a, b) => a.position - b.position).map((e) => e.id).join();
    const grab = async (id) => { const g = page.locator(`[data-exid=${id}] .exgrip`); await g.scrollIntoViewIfNeeded(); const b = await g.boundingBox();
      await page.mouse.move(b.x + 22, b.y + 22); await page.mouse.down(); await page.mouse.move(b.x + 22, b.y + 30); await page.waitForSelector(".sorting"); };
    const dropOn = async (id, dy) => { const b = await page.locator(`[data-exid=${id}]`).boundingBox(); await page.mouse.move(b.x + 30, b.y + b.height / 2 + dy, { steps: 5 });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await page.mouse.up(); };
    /* o simulador não ordena: o app recebe as linhas já na ordem do banco */
    const sortDb = () => db.plan_exercises.sort((a, b) => a.position - b.position);
    await page.evaluate(() => { S.tab = "planos"; S.tr.plan = "p1"; renderAll(); });
    await grab("e1"); await dropOn("e3", 8);
    assert.equal(await order(), "e2,e3,e1,e4", "na lista do treino");
    await page.evaluate(() => exSaving); sortDb(); await page.evaluate(() => load("plans"));
    assert.equal(saved(), "e2,e3,e1,e4", "gravou no banco");

    await page.click("[data-act=trstart]");
    await page.waitForSelector(".treinando .trbar");
    assert.equal(await page.isVisible("header.top"), false, "o logo some durante o treino");
    assert.equal(await page.isVisible("#subnav"), false);
    assert.ok((await page.locator(".trbar").boundingBox()).height <= 64, "barra compacta");
    await page.click("[data-act=excur][data-id=e4]"); await page.fill("#kg-e4", "55");
    await grab("e4"); await dropOn("e2", -8);
    assert.equal(await order(), "e4,e2,e3,e1", "durante o treino");
    assert.equal(await page.inputValue("#kg-e4"), "55", "o peso digitado continua");
    await page.evaluate(() => exSaving); sortDb();
    assert.equal(saved(), "e2,e3,e1,e4", "a ordem de hoje não muda o treino salvo");
    await page.click("[data-act=trpause]");
    assert.ok(await page.isVisible("header.top"), "o topo volta ao sair do treino");
    assert.ok(await page.isVisible("#subnav"));
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("botão voltar do celular: volta para a aba anterior", async () => {
  const app = await openApp(server, { db: baseDb() });
  try {
    const { page } = app;
    await page.click("nav.tabs [data-g=dieta]");
    const dieta = await page.evaluate(() => S.tab);
    await page.click("nav.tabs [data-g=treino]");
    const treino = await page.evaluate(() => S.tab);
    await page.evaluate(() => { const b = document.querySelectorAll("#subnav button")[1]; if (b) b.click(); });
    const sub = await page.evaluate(() => S.tab);
    assert.notEqual(sub, treino, "trocou de subaba");
    await page.goBack();
    await page.waitForFunction((t) => S.tab === t, treino);
    await page.goBack();
    await page.waitForFunction((t) => S.tab === t, dieta);
    await page.goBack();
    await page.waitForFunction(() => S.tab === "hoje");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("botão voltar do celular: fecha um nível por vez e só sai do app no Início", async () => {
  const db = { ...baseDb(), workout_plans: [{ id: "p1", person: "a", name: "Treino A", position: 1 }],
    plan_exercises: [{ id: "e1", plan_id: "p1", position: 1, ex_key: null, ex_name: "Supino", sets: 3, reps: 10, rest_s: 60 }] };
  const app = await openApp(server, { db });
  try {
    const { page } = app;
    await page.click("nav.tabs [data-g=dieta]");
    assert.notEqual(await page.evaluate(() => S.tab), "hoje");
    await page.goBack();
    await page.waitForFunction(() => S.tab === "hoje");
    assert.ok(await page.isVisible("#app"), "o app continua aberto");

    await page.click("nav.tabs [data-g=treino]");
    await page.evaluate(() => { S.tab = "planos"; renderAll(); });
    await page.evaluate(() => ACT.openplan({ dataset: { id: "p1" } }));
    await page.click("[data-act=trstart]");
    await page.focus("#kg-e1"); // com o teclado aberto no peso
    await page.click("[data-act=exmenu][data-id=e1]");
    await page.waitForSelector(".exedit");
    await page.goBack();
    await page.waitForFunction(() => !S.tr.open && S.tr.plan === "p1");
    await page.goBack();
    await page.waitForFunction(() => S.tr.plan === null && S.tab === "planos");
    await page.goBack();
    await page.waitForFunction(() => S.tab === "hoje");
    await page.click("nav.tabs [data-g=treino]");
    await page.goBack();
    await page.waitForFunction(() => S.tab === "hoje");

    await page.goBack();
    await page.waitForFunction(() => /voltar de novo para sair/.test(document.querySelector("#toast").textContent));
    assert.ok(await page.isVisible("#app"));
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("mostra a versão do app em Ajustes, igual à do service worker", async () => {
  const fs = require("fs"), path = require("path");
  const sw = fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8");
  const cache = sw.match(/dieta-a-dois-v(\d+)/)[1];
  const app = await openApp(server, { db: baseDb() });
  try {
    const { page } = app;
    await page.evaluate(() => { S.tab = "ajustes"; renderAll(); });
    assert.equal(await page.textContent("#appver"), cache, "APP_VERSION (js/nucleo.js) igual ao CACHE do sw.js");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("erro num botão aparece na tela em vez de sumir", async () => {
  const app = await openApp(server, { db: baseDb() });
  try {
    const { page } = app;
    await page.evaluate(() => { ACT.zzfalha = () => { throw new Error("falhou de propósito"); };
      const b = document.createElement("button"); b.dataset.act = "zzfalha"; b.id = "zz"; document.body.appendChild(b); });
    await page.click("#zz");
    assert.match(await page.textContent("#toast"), /Erro \(zzfalha\): falhou de propósito/);
  } finally { await app.close(); }
});

test("voltar do celular na tela de Trocar exercício volta para o treino", async () => {
  const db = { ...baseDb(), workout_plans: [{ id: "p1", person: "a", name: "Treino A", position: 1 }],
    plan_exercises: [{ id: "e1", plan_id: "p1", position: 1, ex_key: null, ex_name: "Supino", sets: 3, reps: 10, rest_s: 60 }] };
  const app = await openApp(server, { db });
  try {
    const { page } = app;
    await page.click("nav.tabs [data-g=treino]");
    await page.evaluate(() => { S.tab = "planos"; renderAll(); });
    await page.click("[data-act=openplan]");
    await page.click("[data-act=trstart]");
    await page.click("[data-act=exmenu][data-id=e1]");
    await page.click("[data-act=exswap][data-id=e1]");
    await page.waitForSelector("[data-act=pkback]");
    await page.goBack();
    await page.waitForSelector("[data-act=exmenu][data-id=e1]");
    assert.equal(await page.evaluate(() => S.tr.pick || !!S.tr.swap), false, "saiu da troca");
    assert.ok(await page.isVisible("#app"), "o app continua aberto");
    assert.equal(await page.evaluate(() => S.tr.plan), "p1", "continua no treino");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("botão + abre a folha da aba, salva, fecha e o voltar do celular fecha a folha", async () => {
  const db = { ...baseDb(), fin_categories: [{ id: 1, name: "Mercado", position: 1 }] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"compras"}' } });
  try {
    const { page, mock } = app;
    assert.equal(await page.textContent("#fab-t"), "Adicionar item");
    await page.click("#fab");
    assert.ok(await page.isVisible("#sh-shop"), "a folha de compras abriu");
    assert.ok(await page.isHidden("#fab"), "o botão some com a folha aberta");
    await page.fill("#sf-name", "Café");
    await page.click("#sf button[type=submit]");
    await page.waitForSelector("#sh-shop", { state: "hidden" });
    assert.ok(mock.state.writes.some((w) => w.table === "shopping" && w.rows && w.rows[0].name === "Café"));
    // registrar refeição pelo + e fechar com o voltar
    await page.click("[data-act=tab][data-tab=refeicoes]");
    assert.equal(await page.textContent("#fab-t"), "Registrar");
    await page.click("#fab");
    assert.ok(await page.isVisible("#lf-name"));
    await page.goBack();
    await page.waitForSelector("#sh-meal", { state: "hidden" });
    assert.equal(await page.evaluate(() => S.tab), "refeicoes", "o voltar fechou só a folha");
    // "Outra coisa" de uma refeição abre a folha já com a refeição escolhida
    await page.click('#slots [data-act=regslot][data-id="20"]');
    assert.ok(await page.isVisible("#sh-meal"));
    assert.equal(await page.inputValue("#lf-slot"), "20");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("ajustes em seções: abre uma, volta para a lista e Dados volta aos Ajustes", async () => {
  const app = await openApp(server, { db: baseDb(), storage: { "dad-ui": '{"tab":"ajustes"}' } });
  try {
    const { page } = app;
    assert.ok(await page.isVisible("#aj-menu"));
    assert.ok(await page.isHidden("#aj-perfil"), "as seções começam fechadas");
    await page.click("[data-act=ajgo][data-to=perfil]");
    assert.ok(await page.isVisible("#pf-name"));
    assert.ok(await page.isHidden("#aj-menu"));
    await page.goBack();
    await page.waitForSelector("#aj-menu");
    assert.equal(await page.evaluate(() => S.tab), "ajustes");
    await page.click("[data-act=ajgo][data-to=dados]");
    assert.equal(await page.evaluate(() => S.tab), "backup");
    assert.equal(await page.getAttribute('#subnav [data-tab=ajustes]', "aria-pressed"), "true", "Dados fica sob Ajustes");
    await page.click("#tab-backup [data-act=ajback]");
    assert.equal(await page.evaluate(() => S.tab), "ajustes");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("Início com anéis do dia e telas vazias com botão que resolve", async () => {
  const db = { ...baseDb(), meal_log: [{ id: 1, person: "a", date: day(0), slot_id: 10, name: "Pão", kcal: 450, protein: 30, carbs: 40, fat: 10, eaten_at: "07:10" }] };
  const app = await openApp(server, { db });
  try {
    const { page } = app;
    assert.equal(await page.getAttribute("#hoje-day .ring.rk", "aria-label"), "Calorias: 450 de 1800 kcal");
    assert.match(await page.textContent("#hoje-day"), /Faltam 1350 kcal/);
    assert.ok(await page.isHidden("#hoje-top"), "sem pesagem, o cartão de peso some (fica o atalho)");
    await page.click("#hoje-day [data-act=ajopen]");
    assert.equal(await page.evaluate(() => S.tab + ":" + S.aj), "ajustes:perfil");
    assert.ok(await page.isVisible("#pf-carb"));
    await page.evaluate(() => { S.tab = "fmetas"; renderAll(); });
    await page.click("#fm-list .emptybox [data-act=sheet]");
    assert.ok(await page.isVisible("#fgf-name"), "o botão da tela vazia abre a folha da meta");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("gestos: arrastar apaga com Desfazer, troca de aba e puxar atualiza", async () => {
  const db = { ...baseDb(), meal_log: [{ id: 1, person: "a", date: day(0), slot_id: 20, name: "Marmita", kcal: 550, protein: 40, carbs: 50, fat: 12, eaten_at: "12:40" }] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"refeicoes"}' } });
  try {
    const { page, mock } = app;
    /* arrasta de (x0,y0) por (dx,dy) com eventos de toque de verdade */
    const swipe = (sel, dx, dy) => page.evaluate(([sel, dx, dy]) => {
      const el = document.querySelector(sel), r = el.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + Math.min(20, r.height / 2);
      const tp = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
      el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [tp(x0, y0)], changedTouches: [tp(x0, y0)] }));
      for (let i = 1; i <= 5; i++) el.dispatchEvent(new TouchEvent("touchmove", { bubbles: true, touches: [tp(x0 + dx * i / 5, y0 + dy * i / 5)], changedTouches: [tp(x0 + dx * i / 5, y0 + dy * i / 5)] }));
      el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, touches: [], changedTouches: [tp(x0 + dx, y0 + dy)] }));
    }, [sel, dx, dy]);
    await swipe(".ate", -130, 0);
    await page.waitForSelector("#toast .undo");
    assert.equal(await page.evaluate(() => S.log.length), 0, "arrastar para a esquerda apagou");
    await page.click("#toast .undo");
    await page.waitForFunction(() => S.log.length === 1);
    await swipe("#tab-refeicoes > .card", -150, 4);
    assert.equal(await page.evaluate(() => S.tab), "dieta", "arrastar para a esquerda vai para a próxima sub-aba");
    await swipe("#tab-dieta .card h2", 150, 4);
    assert.equal(await page.evaluate(() => S.tab), "refeicoes", "e para a direita volta");
    await page.evaluate(() => scrollTo(0, 0));
    await page.evaluate(() => { window.__refreshed = 0; const f = refreshAll; refreshAll = async () => { window.__refreshed++; return f(); }; });
    await swipe("#tab-refeicoes > .card", 0, 160);
    await page.waitForFunction(() => window.__refreshed === 1);
    await page.waitForFunction(() => /Atualizado/.test(document.getElementById("toast").textContent));
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("aparência: tema claro escolhido em Ajustes fica salvo neste celular", async () => {
  const app = await openApp(server, { db: baseDb(), storage: { "dad-ui": '{"tab":"ajustes","aj":"celular"}' } });
  try {
    const { page } = app;
    assert.equal(await page.getAttribute("#theme-seg [data-t=dark]", "aria-pressed"), "true", "escuro é o padrão");
    await page.click("#theme-seg [data-t=light]");
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgb(246, 244, 245)");
    assert.equal(await page.getAttribute('meta[name="theme-color"]', "content"), "#F6F4F5");
    await page.reload();
    await page.waitForSelector("#app:not([hidden])");
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "light", "continua claro depois de abrir de novo");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("cards de treino: grupos musculares, último treino e o próximo da vez", async () => {
  const ex = (id, plan, pos, key, name) => ({ id, plan_id: plan, position: pos, ex_key: key, ex_name: name, sets: 3, reps: 10, rest_s: 60 });
  const db = { ...baseDb(),
    workout_plans: [{ id: "p1", person: "a", name: "Pull", position: 1 }, { id: "p2", person: "a", name: "Push", position: 2 }, { id: "p3", person: "a", name: "Legs", position: 3 }],
    plan_exercises: [ex("e1", "p1", 1, "ex027", "Levantamento terra"), ex("e2", "p1", 2, "ex059", "Rosca direta"), ex("e3", "p2", 1, "ex031", "Supino"), ex("e4", "p3", 1, "ex001", "Agachamento")],
    workout_sets: [{ id: 1, person: "a", date: day(3), plan_id: "p1", ex_key: "ex027", ex_name: "Levantamento terra", set_no: 1, reps: 8, kg: 80, created_at: day(3) + "T10:00:00Z" }] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"planos"}' } });
  try {
    const { page } = app;
    const card = (id) => `.plancard[data-id=${id}]`;
    assert.match(await page.textContent(card("p1")), /Costas.*Bíceps/, "grupos do treino");
    assert.match(await page.textContent(card("p1")), /2 exercícios\s*há 3 dias/);
    assert.match(await page.textContent(card("p3")), /nunca feito/);
    assert.ok(await page.$eval(card("p2"), (e) => e.classList.contains("next")), "o seguinte ao último feito é o próximo");
    assert.match(await page.textContent(card("p2")), /Próximo/);
    assert.equal(await page.$$eval(".plancard.next", (l) => l.length), 1);
    await page.click("[data-act=plmenu][data-id=p1]");
    assert.ok(await page.isVisible(".pcmenu [data-act=pledit]"), "o menu ⋮ continua abrindo");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("importa extrato .ofx: prévia, fin_import e os gastos na caixa de revisão", async () => {
  const ofx = "OFXHEADER:100\nDATA:OFXSGML\n<OFX><SIGNONMSGSRSV1><SONRS><FI><ORG>NU PAGAMENTOS S.A.</ORG></FI></SONRS></SIGNONMSGSRSV1><BANKMSGSRSV1><STMTRS><BANKTRANLIST>"
    + "<DTSTART>20261201000000[-3:BRT]<DTEND>20261207000000[-3:BRT]"
    + "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261201000000[-3:BRT]<TRNAMT>-13.15<FITID>e1<MEMO>Compra no débito - PADARIA DO BAIRRO</STMTTRN>"
    + "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261207000000[-3:BRT]<TRNAMT>-272.50<FITID>e2<MEMO>Transferência enviada pelo Pix - MERCADO GRANDE - 00.000.000/0001-00</STMTTRN>"
    + "<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261207000000[-3:BRT]<TRNAMT>1000.00<FITID>e3<MEMO>Transferência recebida</STMTTRN>"
    + "</BANKTRANLIST></STMTRS></BANKMSGSRSV1></OFX>";
  const db = { ...baseDb(), fin_categories: [], fin_expenses: [], fin_inbox: [], fin_merchant_rules: [] };
  const rpc = { fin_import: ({ p_person, p_rows }) => {
    p_rows.forEach((r, i) => db.fin_inbox.push({ id: 100 + i, person: p_person, amount: r.amount, merchant: r.merchant, source: r.source, detected_at: r.date + "T15:00:00Z", status: "novo", ext_id: r.ext_id }));
    return { novos: p_rows.length, contas: 0, repetidos: 0 }; } };
  const app = await openApp(server, { db, rpc });
  try {
    const { page } = app;
    await page.evaluate(() => { S.tab = "fgastos"; renderAll(); });
    assert.match(await page.textContent("#fg-inbox"), /aparecem aqui para você lançar/, "o card aparece mesmo vazio");
    await page.setInputFiles("#fg-inbox input.ofxin", { name: "extrato.ofx", mimeType: "application/x-ofx", buffer: Buffer.from(ofx, "utf-8") });
    await page.waitForSelector("[data-act=ofxok]");
    const prev = await page.textContent("#fg-inbox");
    assert.match(prev, /Extrato da conta Nubank/);
    assert.match(prev, /2 gastos, R\$\s?285,65/);
    assert.match(prev, /Ficam de fora 1/);
    await page.click("[data-act=ofxok]");
    await page.waitForFunction(() => document.querySelectorAll("#fg-inbox li").length === 2);
    const call = app.mock.state.writes.find((w) => w.table === "fin_import");
    assert.equal(call.args.p_person, "a");
    assert.deepEqual(call.args.p_rows.map((r) => [r.date, r.amount, r.merchant, r.source]), [
      ["2026-12-01", 13.15, "PADARIA DO BAIRRO", "Extrato Nubank"], ["2026-12-07", 272.5, "MERCADO GRANDE", "Extrato Nubank"]]);
    assert.match(await page.textContent("#toast"), /2 gastos para revisar/);
    assert.match(await page.textContent("#fg-inbox"), /MERCADO GRANDE/);

    await page.setInputFiles("#fg-inbox input.ofxin", { name: "x.csv", mimeType: "text/csv", buffer: Buffer.from("data,valor\n1,2") });
    await page.waitForFunction(() => /não é um extrato OFX/.test(document.getElementById("fg-inbox").textContent));
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("gastos detectados: lança pela folha, aprende a loja, lança com um toque e descarta com Desfazer", async () => {
  const at = new Date().toISOString();
  const db = { ...baseDb(), fin_categories: [{ id: 1, name: "Mercado", position: 1 }, { id: 2, name: "Padaria", position: 2 }], fin_expenses: [],
    fin_inbox: [{ id: 1, person: "a", amount: 45.9, merchant: "Padaria X", source: "Nubank", detected_at: at, status: "novo" },
      { id: 2, person: "a", amount: 20, merchant: "PADARIA  X", source: "Nubank", detected_at: at, status: "novo" },
      { id: 3, person: "a", amount: 9.99, merchant: "", source: "Inter", detected_at: at, status: "novo" },
      { id: 4, person: "b", amount: 5, merchant: "Do Beto", source: "", detected_at: at, status: "novo" },
      { id: 5, person: "a", amount: 7, merchant: "Já lançado", source: "", detected_at: at, status: "lancado" }],
    fin_merchant_rules: [] };
  const app = await openApp(server, { db });
  try {
    const { page } = app;
    assert.match(await page.textContent("#hoje-fin"), /3 gastos detectados/, "o Início avisa");
    await page.click("#hoje-fin [data-act=tab][data-tab=fgastos]");
    assert.equal(await page.locator("#fg-inbox li").count(), 3, "só os novos da pessoa");
    assert.match(await page.textContent("#fg-inbox"), /Loja não identificada/);

    await page.click("[data-act=fibok][data-id='1']");
    await page.waitForSelector("#sh-gasto:not([hidden])");
    assert.equal(await page.inputValue("#ff-amt"), "45,90");
    assert.equal(await page.inputValue("#ff-desc"), "Padaria X");
    await page.selectOption("#ff-cat", "2");
    await page.click("#ff button[type=submit]");
    await page.waitForSelector("#sh-gasto", { state: "hidden" });
    const e1 = db.fin_expenses[0];
    assert.deepEqual([e1.amount, e1.description, e1.category_id, e1.scope, e1.paid_by], [45.9, "Padaria X", 2, "casal", "a"]);
    assert.deepEqual([db.fin_inbox[0].status, db.fin_inbox[0].expense_id], ["lancado", e1.id]);
    assert.deepEqual([db.fin_merchant_rules[0].merchant_key, db.fin_merchant_rules[0].category_id, db.fin_merchant_rules[0].casal, db.fin_merchant_rules[0].share_a], ["padaria x", 2, true, null]);

    await page.waitForFunction(() => document.querySelectorAll("#fg-inbox li").length === 2);
    assert.equal(await page.textContent("[data-act=fibok][data-id='2']"), "Lançar como sugerido", "a loja foi reconhecida");
    await page.click("[data-act=fibok][data-id='2']");
    await page.waitForFunction(() => document.querySelectorAll("#fg-inbox li").length === 1);
    assert.equal(await page.evaluate(() => S.sheet), null, "lançou sem abrir a folha");
    assert.deepEqual([db.fin_expenses[1].amount, db.fin_expenses[1].category_id], [20, 2]);

    await page.click("[data-act=fibdel][data-id='3']");
    await page.waitForSelector("#toast .undo");
    assert.equal(db.fin_inbox[2].status, "descartado");
    await page.waitForFunction(() => !document.querySelector("#fg-inbox li") && !!document.querySelector("#fg-inbox input.ofxin")); // a caixa vazia fica, com o botão de importar
    await page.click("#toast .undo");
    await page.waitForFunction(() => document.querySelectorAll("#fg-inbox li").length === 1);
    assert.equal(db.fin_inbox[2].status, "novo");

    // "Mudar" (ou Lançar sem sugestão) liga a folha ao gasto detectado; abrir a folha pelo + depois não liga
    await page.evaluate(() => ACT.fibedit({ dataset: { id: "3" } }));
    assert.equal(await page.evaluate(() => S.fin.inboxId), 3);
    await page.evaluate(() => { closeSheet(); openSheet("sh-gasto"); });
    assert.equal(await page.evaluate(() => S.fin.inboxId), null);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("gasto da outra pessoa que eu paguei: entra só no acerto e nos gastos dela", async () => {
  const db = { ...baseDb(), fin_categories: [{ id: 1, name: "Farmácia", position: 1 }] };
  const app = await openApp(server, { db });
  try {
    const { page, mock } = app;
    await page.evaluate(() => { S.tab = "fgastos"; renderAll(); openSheet("sh-gasto"); });
    await page.waitForSelector("#sh-gasto:not([hidden])");
    /* tocar logo em outro campo: o cursor automático da folha não pode roubar o foco no meio da digitação */
    assert.equal(await page.evaluate(async () => { closeSheet(true); openSheet("sh-gasto"); document.getElementById("ff-desc").focus(); await new Promise((r) => setTimeout(r, 120)); return document.activeElement.id; }), "ff-desc");
    assert.equal(await page.textContent("#ff-scope-other"), "De Beto (eu paguei)");
    await page.fill("#ff-amt", "50");
    await page.fill("#ff-desc", "Remédio do Beto");
    await page.selectOption("#ff-scope", "other");
    assert.ok(await page.isHidden("#ff-paid-l"), "não pergunta quem pagou");
    await page.click("#ff button[type=submit]");
    await page.waitForFunction(() => S.fin.exp.length === 1);
    const w = mock.state.writes.find((x) => x.table === "fin_expenses");
    assert.equal(w.rows[0].scope, "b");
    assert.equal(w.rows[0].paid_by, "a");
    assert.equal(w.rows[0].share_a, null);
    await page.evaluate(() => renderAll());
    assert.match(await page.textContent("#fg-list"), /de Beto\s*você pagou/);
    const top = await page.textContent("#fg-top");
    assert.match(top, /Gastos do casal\s*R\$\s*0,00/);
    assert.match(top, /Sua parte \+ só seus\s*R\$\s*0,00/);
    assert.match(await page.textContent("#fg-acerto"), /Beto deve R\$\s*50,00 para Ana/);
    await page.evaluate(() => { S.me = "b"; renderAll(); });
    assert.match(await page.textContent("#fg-list"), /só seu\s*pago por Ana/);
    assert.match(await page.textContent("#fg-top"), /Sua parte \+ só seus\s*R\$\s*50,00/);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

/* dentro do app Android (Capacitor): ponte nativa falsa com os plugins Gastos e PushNotifications */
const nativeInit = () => {
  window.androidBridge = { postMessage() {} };
  const on = {}, P = (n, ms) => ({ name: n, methods: ms.map((m) => ({ name: m, rtype: m === "addListener" ? "callback" : "promise" })) });
  window.__nat = { calls: [], perm: "prompt", g: { url: "", enderecoOk: false, acesso: false, bateria: false, firebase: true,
    bancos: [{ nome: "Nubank", on: true }, { nome: "Itaú", on: true }], outros: [{ pkg: "br.com.banco.novo", nome: "Banco Novo", on: false }], fila: 0, historico: "" } };
  window.Capacitor = {
    PluginHeaders: [P("Gastos", ["estado", "salvarEndereco", "marcar", "abrirAcesso", "abrirInfo", "liberarBateria"]),
      P("PushNotifications", ["register", "unregister", "checkPermissions", "requestPermissions", "addListener", "removeListener"])],
    nativeCallback: (plugin, m, o, cb) => { (on[o.eventName] = on[o.eventName] || []).push(cb); return String(Math.random()); },
    nativePromise: async (plugin, m, o) => {
      const N = window.__nat; N.calls.push(plugin + "." + m + (o && Object.keys(o).length ? " " + JSON.stringify(o) : ""));
      if (plugin === "Gastos") {
        if (m === "estado") return { ...N.g };
        if (m === "salvarEndereco") { N.g.url = o.url; N.g.enderecoOk = true; return {}; }
        if (m === "marcar") { const b = N.g.bancos.find((x) => x.nome === o.nome) || N.g.outros.find((x) => x.pkg === o.pkg); b.on = o.on; return {}; }
        return {};
      }
      if (m === "checkPermissions") return { receive: N.perm };
      if (m === "requestPermissions") { N.perm = "granted"; return { receive: "granted" }; }
      if (m === "register") { setTimeout(() => (on.registration || []).forEach((cb) => cb({ value: "tok-fcm-1" })), 10); return {}; }
      return {};
    },
  };
};

test("app Android: Gastos automáticos passa o endereço ao leitor e mostra os ajustes do celular", async () => {
  const app = await openApp(server, { db: baseDb(), init: nativeInit, rpc: { fin_capture_key: () => "e".repeat(64) },
    storage: { "dad-ui": '{"tab":"ajustes","aj":"gastos"}' } });
  try {
    const { page } = app;
    assert.ok(await page.evaluate(() => nativo()), "reconhece o app");
    await page.waitForFunction(() => S.cap.nat && S.cap.nat.enderecoOk);
    assert.match(await page.evaluate(() => __nat.g.url), /\/functions\/v1\/gasto\?k=e{64}$/, "o endereço foi para o leitor sozinho");
    const box = await page.textContent("#cap-box");
    assert.match(box, /pronto, os gastos vão para o seu A Dois/);
    assert.match(box, /Acesso às notificações: ainda não permitido/);
    assert.ok(await page.isHidden("#cap-apk"), "dentro do app não manda baixar o app");
    await page.click("[data-act=capacesso]");
    assert.ok(await page.evaluate(() => __nat.calls.includes("Gastos.abrirAcesso")));
    await page.uncheck("[data-capbank='Itaú']");
    await page.check("[data-capapp='br.com.banco.novo']");
    await page.waitForFunction(() => __nat.g.outros[0].on && !__nat.g.bancos[1].on);
    /* voltou das configurações com o acesso permitido */
    await page.evaluate(() => { __nat.g.acesso = true; document.dispatchEvent(new Event("visibilitychange")); });
    await page.waitForFunction(() => /Acesso às notificações: permitido/.test(document.getElementById("cap-box").textContent));
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("app Android: notificação direta pelo Firebase", async () => {
  const app = await openApp(server, { db: baseDb(), init: nativeInit, storage: { "dad-ui": '{"tab":"ajustes","aj":"avisos"}' } });
  try {
    const { page, mock } = app;
    await page.waitForSelector("[data-act=pushon]");
    await page.click("[data-act=pushon]");
    await page.waitForSelector("[data-act=pushoff]");
    const w = mock.state.writes.find((x) => x.table === "push_subscriptions");
    assert.equal(w.method, "POST");
    const row = [].concat(w.rows)[0];
    assert.equal(row.endpoint, "fcm:tok-fcm-1");
    assert.equal(row.person, "a");
    assert.match(await page.textContent("#push-box"), /Ativada neste celular/);
    await page.click("[data-act=pushoff]");
    await page.waitForSelector("[data-act=pushon]");
    assert.ok(mock.state.writes.some((x) => x.method === "DELETE" && x.table === "push_subscriptions"));
    assert.ok(await page.evaluate(() => __nat.calls.includes("PushNotifications.unregister")));
    /* sem o Firebase no APK: explica e não oferece o botão */
    await page.evaluate(() => { __nat.g.firebase = false; S.sigs.push = ""; renderPush(); });
    await page.waitForFunction(() => /falta o Firebase/.test(document.getElementById("push-box").textContent));
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("gastos automáticos em Ajustes: mostra o endereço pessoal, troca com segundo toque e avisa se falta o script", async () => {
  let n = 0;
  const app = await openApp(server, { db: baseDb(), rpc: { fin_capture_key: (a) => (a.p_renew ? "f".repeat(64) : (++n, "e".repeat(64))) } });
  try {
    const { page } = app;
    await page.evaluate(() => { S.tab = "ajustes"; renderAll(); });
    await page.click("[data-act=ajgo][data-to=gastos]");
    await page.waitForSelector("#cap-url");
    assert.match(await page.textContent("#cap-url"), /\/functions\/v1\/gasto\?k=e{64}$/);
    assert.deepEqual(app.mock.state.writes.find((w) => w.table === "fin_capture_key").args, { p_person: "a", p_renew: false });
    const open = await page.getAttribute("#cap-open", "href");
    assert.ok(open.startsWith("adois://gasto?url="), "botão que abre o app de gastos");
    assert.match(decodeURIComponent(open.split("url=")[1]), /\/functions\/v1\/gasto\?k=e{64}$/, "leva o endereço junto");
    assert.match(await page.getAttribute("#cap-apk", "href"), /releases\/download\/gastos-android\/a-dois-gastos\.apk$/);
    await page.click("[data-act=caprenew]");
    assert.match(await page.textContent("#cap-url"), /k=e{64}$/, "o primeiro toque não troca");
    await page.click("[data-act=caprenew]");
    await page.waitForFunction(() => /k=f{64}$/.test(document.getElementById("cap-url").textContent));
    assert.equal(n, 1, "abrir de novo não busca à toa");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
  const sem = await openApp(server, { db: baseDb(), missing: ["fin_inbox", "fin_merchant_rules"] });
  try {
    const { page } = sem;
    await page.evaluate(() => { S.tab = "ajustes"; S.aj = "gastos"; renderAll(); });
    assert.match(await page.textContent("#cap-box"), /gastos_detectados\.sql/);
    await page.evaluate(() => { S.tab = "fgastos"; renderAll(); });
    assert.ok(await page.isHidden("#fg-inbox"));
    assert.deepEqual(sem.errors, []);
  } finally { await sem.close(); }
});

test("orçamento: o que falta gastar do limite (ex.: Mercado) já sai da sobra", async () => {
  const m = day(0).slice(0, 7), prev = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); })();
  const db = { ...baseDb(),
    fin_income: [{ id: 1, person: "a", name: "Salário", amount: 6000, active: true }, { id: 2, person: "b", name: "Salário", amount: 4000, active: true }],
    fin_categories: [{ id: 1, name: "Mercado", position: 1, monthly_limit: 2000 }, { id: 2, name: "Lazer", position: 2 }],
    fin_expenses: [{ id: 1, date: m + "-01", description: "Feira", amount: 500, category_id: 1, paid_by: "a", scope: "casal" },
                   { id: 2, date: prev + "-10", description: "Feira", amount: 500, category_id: 1, paid_by: "a", scope: "casal" }] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"forc"}' } });
  try {
    const { page } = app;
    // Ana ganha 60% da renda: parte dela na feira 300, e dos 1.500 que faltam do Mercado, 900 já ficam separados
    const sm = await page.evaluate((x) => { const s = monthSummary(x); return [s.resvAll, s.myResv, s.myLeft]; }, m);
    assert.deepEqual(sm.map((v) => Math.round(v * 100) / 100), [1500, 900, 4800]);
    const top = (await page.textContent("#fo-top")).replace(/ /g, " ");
    assert.match(top, /Sua sobraR\$ 4\.800,00/);
    assert.match(top, /já sem R\$ 900,00 separados para Mercado/);
    assert.match(top, /sobra do casal R\$ 8\.000,00/);
    assert.match((await page.textContent("#fo-cats")).replace(/ /g, " "), /Restam R\$ 1\.500,00/);
    // mês encerrado não guarda mais nada do limite
    assert.equal(await page.evaluate((x) => monthSummary(x).myResv, prev), 0);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("renda variável: o valor de um mês muda só aquele mês e a divisão do casal", async () => {
  const m = day(0).slice(0, 7), prev = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); })();
  const db = { ...baseDb(),
    fin_income: [{ id: 1, person: "a", name: "Salário", amount: 6000, active: true }, { id: 2, person: "b", name: "Salário", amount: 4000, active: true }],
    fin_income_months: [],
    fin_expenses: [{ id: 1, date: m + "-02", description: "Feira", amount: 100, category_id: null, paid_by: "a", scope: "casal" },
                   { id: 2, date: prev + "-02", description: "Feira", amount: 100, category_id: null, paid_by: "a", scope: "casal" }] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"forc"}' } });
  try {
    const { page } = app;
    const inp = page.locator('[data-chg="fincm"][data-id="1"]');
    assert.equal(await inp.inputValue(), "6.000,00");
    await inp.fill("4.000,00");
    await inp.dispatchEvent("change");
    await page.waitForFunction(() => S.fin.incm.length === 1);
    assert.equal(await page.evaluate((x) => [incomeOf("a", x[0]), incomeOf("a", x[1])].join(), [m, prev]), "4000,6000");
    // a parte de Ana na feira deste mês cai para 50%; a do mês passado continua 60%
    assert.equal(await page.evaluate(() => S.fin.exp.map((e) => shareOf(e, "a")).join()), "0.5,0.6");
    await page.waitForFunction(() => /padrão R\$\s6\.000,00/.test(document.getElementById("fo-inc").textContent));
    assert.match((await page.textContent("#fo-inc")).replace(/ /g, " "), /AnaR\$\s4\.000,00/);
    // voltar ao padrão apaga o valor do mês
    await page.click('[data-act="fincmdef"][data-id="1"]');
    await page.waitForFunction(() => S.fin.incm.length === 0);
    assert.equal(await page.evaluate((x) => incomeOf("a", x), m), 6000);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("metas com prazo: valor por mês, dividido pela renda, sai da sobra", async () => {
  const m = day(0).slice(0, 7), dl = (() => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + 11, 15); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-15"; })();
  const db = { ...baseDb(),
    fin_income: [{ id: 1, person: "a", name: "Salário", amount: 6000, active: true }, { id: 2, person: "b", name: "Salário", amount: 4000, active: true }],
    fin_goals: [{ id: 1, name: "Viagem", target: 12000, deadline: dl, archived: false, scope: "casal" },
                { id: 2, name: "Carro do Beto", target: 5000, deadline: dl, archived: false, scope: "b" }],
    fin_goal_moves: [] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"fmetas"}' } });
  try {
    const { page } = app;
    // 12.000 em 12 meses = 1.000 por mês; Ana ganha 60%: 600. A meta só do Beto não aparece para Ana.
    assert.deepEqual(await page.evaluate((x) => { const s = monthSummary(x); return [s.myGoals, s.myLeft, s.casalGoals]; }, m), [600, 5400, 1000]);
    const txt = (await page.textContent("#fm-list")).replace(/\s/g, " ");
    assert.match(txt, /Guardar por mês: R\$ 1\.000,00/);
    assert.match(txt, /Ana R\$ 600,00 · Beto R\$ 400,00/);
    assert.doesNotMatch(txt, /Carro do Beto/);
    // guardou 800 neste mês: sai o que guardou (maior que o combinado) e o valor por mês do mês que vem é recalculado
    await page.fill('[data-goalamt="1"]', "800");
    await page.click('[data-act="fgoal"][data-id="1"][data-s="1"]');
    await page.waitForFunction(() => S.fin.moves.length === 1);
    assert.equal(await page.evaluate((x) => monthSummary(x).myLeft, m), 5200);
    await page.waitForFunction(() => /Você neste mês: R\$\s800,00 de R\$\s600,00 ✓/.test(document.getElementById("fm-list").textContent));
    // nova meta separada: só de Ana
    await page.evaluate(() => { $("#fgf-name").value = "Curso"; $("#fgf-amt").value = "1200"; $("#fgf-date").value = ""; $("#fgf-scope").value = "me"; });
    await page.evaluate(() => $("#fgf").requestSubmit());
    await page.waitForFunction(() => S.fin.goals.length === 3);
    assert.equal(await page.evaluate(() => S.fin.goals.find((g) => g.name === "Curso").scope), "a");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("Início: Treino de hoje sem lembrete mostra o próximo treino, com Começar e Continuar", async () => {
  const plans = [{ id: "p1", person: "a", name: "Treino A", position: 1 }, { id: "p2", person: "a", name: "Treino B", position: 2 }];
  const exs = [{ id: "e1", plan_id: "p1", position: 1, ex_key: null, ex_name: "Supino", sets: 3, reps: 10, rest_s: 60 },
    { id: "e2", plan_id: "p2", position: 1, ex_key: null, ex_name: "Agachamento", sets: 3, reps: 10, rest_s: 60 }];
  const set = (id, d, plan) => ({ id, person: "a", date: day(d), plan_id: plan, ex_key: null, ex_name: "Supino", set_no: 1, reps: 10, kg: 40, created_at: day(d) + "T10:00:00Z" });
  // sem treinos: o card some
  let app = await openApp(server, { db: baseDb() });
  try { assert.equal(await app.page.evaluate(() => document.getElementById("hoje-treino").hidden), true); } finally { await app.close(); }
  // fez o A ontem: o próximo é o B, com Começar, e o botão abre o B
  app = await openApp(server, { db: { ...baseDb(), workout_plans: plans, plan_exercises: exs, workout_sets: [set(1, 1, "p1")] } });
  try {
    const { page } = app;
    assert.equal(await page.evaluate(() => document.getElementById("hoje-treino").hidden), false);
    assert.match(await page.textContent("#hoje-treino"), /Treino B/);
    assert.equal(await page.textContent("#hoje-treino [data-act=gotreino]"), "Começar");
    await page.click("#hoje-treino [data-act=gotreino]");
    assert.deepEqual(await page.evaluate(() => [S.tab, S.tr.plan]), ["planos", "p2"]);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
  // séries do A hoje: mostra quantas e Continuar no A (não pula para o B)
  app = await openApp(server, { db: { ...baseDb(), workout_plans: plans, plan_exercises: exs, workout_sets: [set(1, 0, "p1"), { ...set(2, 0, "p1"), set_no: 2 }] } });
  try {
    const { page } = app;
    const t = await page.textContent("#hoje-treino");
    assert.match(t, /2 séries registradas/);
    assert.match(t, /Treino A/);
    assert.equal(await page.textContent("#hoje-treino [data-act=gotreino]"), "Continuar");
  } finally { await app.close(); }
});

test("catálogo de exercícios: chaves antigas iguais, ids únicos e apelidos achando a imagem", async () => {
  const app = await openApp(server, { db: baseDb() });
  try {
    const { page } = app;
    const r = await page.evaluate(() => ({
      n: EXC.length, ids: new Set(EXC.map((e) => e.id)).size, keys: new Set(EXC.map((e) => e.k)).size,
      old: [EXC[0].k + EXC[0].id, EXC[30].k + EXC[30].id, EXC[81].k + EXC[81].id],
      g: ["Supino reto com barra", "puxada frente aberta", "Remada baixa triângulo", "Leg 45", "Tríceps corda", "Elevação pélvica", "Abdutora", "Rosca scott", "Panturrilha no leg press", "Tricipes frances unilateral", "Treino de natação"]
        .map((n) => { const e = exGuess(n); return e ? e.k : null; }),
    }));
    assert.ok(r.n > 300, "catálogo ampliado");
    assert.equal(r.ids, r.n, "cada imagem aparece uma vez");
    assert.equal(r.keys, r.n, "chaves únicas");
    assert.deepEqual(r.old, ["ex001Barbell_Squat", "ex031Barbell_Bench_Press_-_Medium_Grip", "ex082Rope_Jumping"]);
    const k = (n) => page.evaluate((x) => EXC.find((e) => e.n === x).k, n);
    assert.deepEqual(r.g.slice(0, 7), ["ex031", "ex041", "ex045", "ex005", "ex065", "ex022", "ex017"]);
    assert.equal(r.g[7], await k("Rosca Scott com barra"));
    assert.equal(r.g[8], await k("Panturrilha no leg press"));
    assert.equal(r.g[10], null, "nome sem nada parecido fica sem imagem");
  } finally { await app.close(); }
});

test("imagem de referência: exercício digitado à mão ganha imagem e dá para escolher outra sem mudar o histórico", async () => {
  const db = { ...baseDb(), workout_plans: [{ id: "p1", person: "a", name: "Treino A", position: 1 }],
    plan_exercises: [{ id: "e1", plan_id: "p1", position: 1, ex_key: null, ex_name: "Puxada frente aberta", sets: 3, reps: 10, rest_s: 60, img_key: null },
      { id: "e2", plan_id: "p1", position: 2, ex_key: null, ex_name: "Movimento do meu professor", sets: 3, reps: 10, rest_s: 60, img_key: null }],
    workout_sets: [{ id: 1, person: "a", date: day(2), plan_id: "p1", ex_key: null, ex_name: "Movimento do meu professor", set_no: 1, reps: 10, kg: 20, created_at: day(2) + "T10:00:00Z" }] };
  const app = await openApp(server, { db });
  try {
    const { page, mock } = app;
    await page.evaluate(() => { S.tab = "planos"; S.exv = null; S.tr.plan = "p1"; renderAll(); });
    await page.click("[data-act=trstart]");
    assert.match(await page.getAttribute("[data-exid=e1] .exim img", "src"), /Wide-Grip_Lat_Pulldown\/0\.jpg$/, "achou pelo apelido");
    assert.equal(await page.locator("[data-exid=e2] .exim").count(), 0);
    await page.click("[data-act=excur][data-id=e2]"); await page.click("[data-exid=e2] [data-act=eximg]");
    assert.equal(await page.inputValue("#pk-q"), "", "nome sem nada parecido: a busca começa vazia");
    await page.fill("#pk-q", "remada cavalinho");
    await page.click("#pk-list .pk >> nth=0");
    await page.waitForSelector("[data-exid=e2] .exim img");
    assert.match(await page.getAttribute("[data-exid=e2] .exim img", "src"), /T-Bar_Row_with_Handle/);
    await page.waitForFunction(() => OQ.length === 0 && !flushing); // a imagem aparece na hora; a gravação vai por trás
    const w = mock.state.writes.filter((x) => x.table === "plan_exercises").pop();
    assert.deepEqual(w.patch, { img_key: await page.evaluate(() => EXC.find((e) => e.id === "T-Bar_Row_with_Handle").k) });
    const ex = await page.evaluate(() => S.plans.a[0].exs[1]);
    assert.equal(ex.name, "Movimento do meu professor", "o nome continua");
    assert.equal(ex.key, null, "a chave do histórico continua");
    assert.match(await page.textContent("[data-exid=e2]"), /Última vez/, "o histórico de antes continua ligado");
    /* tirar a imagem que veio pelo nome */
    await page.click("[data-act=exmenu][data-id=e1]");
    await page.click("[data-act=eximg][data-id=e1]");
    await page.click("[data-act=exnoimg]");
    await page.waitForFunction(() => document.querySelector("[data-exid=e1]:not(.min)") && !document.querySelector("[data-exid=e1] .exim"));
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("imagem de referência: sem o exercicio_imagem.sql, a escolha fica neste celular", async () => {
  const db = { ...baseDb(), workout_plans: [{ id: "p1", person: "a", name: "Treino A", position: 1 }],
    plan_exercises: [{ id: "e1", plan_id: "p1", position: 1, ex_key: null, ex_name: "Movimento do meu professor", sets: 3, reps: 10, rest_s: 60 }] };
  const app = await openApp(server, { db });
  try {
    const { page, mock } = app;
    await page.evaluate(() => { S.tab = "planos"; S.exv = null; S.tr.plan = "p1"; renderAll(); });
    await page.click("[data-act=trstart]");
    await page.click("[data-exid=e1] [data-act=eximg]");
    await page.fill("#pk-q", "prancha");
    await page.click("#pk-list .pk >> nth=0");
    await page.waitForSelector("[data-exid=e1] .exim img");
    assert.match(await page.textContent("#toast"), /só neste celular/);
    assert.equal(mock.state.writes.filter((x) => x.table === "plan_exercises").length, 0, "não tentou gravar a coluna que não existe");
    assert.ok(await page.evaluate(() => Object.keys(localExImgs()).includes("e1")));
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

/* ---------- leitor de código de barras ---------- */
/* câmera simulada: um canvas com o EAN-13 desenhado. O leitor é o zxing-wasm de verdade, vindo do npm em vez do CDN */
const fakeCam = (code) => `
  window.__draw = (code) => { const L=["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"],
    P=["LLLLLL","LLGLGG","LLGGLG","LLGGGL","LGLLGG","LGGLLG","LGGGLL","LGLGLG","LGLGGL","LGGLGL"], inv=(s)=>[...s].map((b)=>b==="1"?"0":"1").join("");
    const d=[...code].map(Number); let b="101"; for(let i=1;i<7;i++){const l=L[d[i]]; b+=P[d[0]][i-1]==="L"?l:[...inv(l)].reverse().join("");}
    b+="01010"; for(let i=7;i<13;i++) b+=inv(L[d[i]]); b+="101";
    const c=document.createElement("canvas"); c.width=640; c.height=480; const x=c.getContext("2d");
    const paint=()=>{x.fillStyle="#ddd";x.fillRect(0,0,640,480);x.fillStyle="#fff";x.fillRect(80,120,480,240);x.fillStyle="#000";[...b].forEach((v,i)=>{if(v==="1")x.fillRect(130+i*4,140,4,200);});};
    paint(); c.__paint=paint; return c; };
  navigator.mediaDevices.getUserMedia = async () => { const c=window.__draw("${code}"); setInterval(c.__paint,60); const s=c.captureStream(15); window.__cam=s; return s; };`;
async function mockScan(page, products) {
  const asked = [], head = { "access-control-allow-origin": "*" };
  await page.route(/cdn\.jsdelivr\.net\/npm\/zxing-wasm@/, (r) => {
    const [, ver, file] = r.request().url().match(/zxing-wasm@([^/]+)\/(.+)$/);
    assert.equal(ver, require("../package.json").devDependencies["zxing-wasm"], "mesma versão em js/codigo.js e package.json");
    return r.fulfill({ path: require("path").join(__dirname, "../node_modules/zxing-wasm", file), headers: { ...head, "content-type": file.endsWith(".wasm") ? "application/wasm" : "application/javascript" } });
  });
  await page.route(/openfoodfacts\.org/, (r) => {
    const code = r.request().url().match(/product\/(\d+)/)[1]; asked.push(code); const p = products[code];
    return p === "erro" ? r.abort() : r.fulfill({ status: p ? 200 : 404, headers: head, contentType: "application/json", body: JSON.stringify(p ? { status: 1, product: p } : { status: 0 }) });
  });
  return asked;
}
const ACHOC = { product_name: "Achocolatado em pó", brands: "Marca X, Outra", serving_quantity: "20", serving_size: "20 g", nutriments: { "energy-kcal_100g": 380, proteins_100g: 4, carbohydrates_100g: 85.25, fat_100g: 2 } };
const typeCode = async (page, c) => { await page.fill("#bc-n", c); await page.click("#bc-f button"); };

test("código de barras: a câmera lê, o produto entra no prato e vai para o registro", async () => {
  const app = await openApp(server, { db: { ...baseDb(), foods_custom: [] }, init: fakeCam("7891000100103") });
  try {
    const { page } = app, asked = await mockScan(page, { "7891000100103": ACHOC });
    await page.evaluate(() => { goTab("refeicoes"); openSheet("sh-meal"); });
    await page.click("[data-act=bcopen]");
    await page.waitForSelector("#bc-found:not([hidden])");
    assert.deepEqual(asked, ["7891000100103"]);
    assert.ok(await page.evaluate(() => __cam.getTracks().every((t) => t.readyState === "ended")), "a câmera desliga depois de ler");
    assert.ok(await page.isHidden("#bc"));
    assert.match(await page.textContent("#pl-tot"), /76 kcal/, "porção de 20 g");
    await page.click("[data-act=plateuse]");
    assert.equal(await page.inputValue("#lf-name"), "achocolatado em pó outra");
    assert.equal(await page.inputValue("#lf-kcal"), "76");
    /* voltar fecha só o leitor e desliga a câmera */
    await page.click("[data-act=bcopen]");
    await page.waitForFunction(() => BC.stream);
    await page.evaluate(() => backStep());
    assert.ok(await page.isHidden("#bc")); assert.ok(await page.isVisible("#sh-meal"));
    assert.ok(await page.evaluate(() => !BC.stream && __cam.getTracks().every((t) => t.readyState === "ended")));
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("código de barras: sem câmera, foto e número; produto novo ou corrigido fica guardado com o código", async () => {
  const db = { ...baseDb(), foods_custom: [{ id: 1, name: "Tapioca", kcal: 240, protein: 0, carbs: 60, fat: 0, liquid: false, barcode: null }] };
  const app = await openApp(server, { db, init: fakeCam("7891000100103") + `;navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException("x","NotAllowedError");};` });
  try {
    const { page } = app, asked = await mockScan(page, { "7891000100103": ACHOC, "96385074": "erro" });
    await page.evaluate(() => { goTab("refeicoes"); openSheet("sh-meal"); });
    await page.click("[data-act=bcopen]");
    await page.waitForFunction(() => /bloqueada/.test(document.getElementById("bc-msg").textContent));
    await typeCode(page, "7891000100104");
    assert.match(await page.textContent("#toast"), /inválido/);
    await typeCode(page, "2000000000008");
    assert.match(await page.textContent("#bc-msg"), /balança/);
    assert.deepEqual(asked, []);
    /* foto */
    const png = await page.evaluate(() => __draw("7891000100103").toDataURL().split(",")[1]);
    await page.setInputFiles("#bc-img", { name: "f.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    await page.waitForSelector("#bc-found:not([hidden])");
    /* corrigir: troca no prato, mantém a quantidade e guarda */
    await page.click("[data-act=bcfix]");
    assert.equal(await page.inputValue("#plc-k"), "380");
    await page.fill("#plc-k", "400"); await page.click("[data-act=plcustom]");
    await page.waitForFunction(() => /80 kcal/.test(document.getElementById("pl-tot").textContent));
    assert.equal(await page.evaluate(() => S.plate.length), 1);
    assert.equal(db.foods_custom.find((f) => f.barcode === "7891000100103").kcal, 400);
    /* fora da base: cadastra num alimento que já existia, e a próxima leitura não consulta a internet */
    await page.click("[data-act=bcopen]"); await typeCode(page, "4006381333931");
    await page.waitForFunction(() => /ainda não está/.test(document.getElementById("bc-msg").textContent));
    await page.fill("#plc-n", "tapioca"); await page.fill("#plc-k", "250"); await page.click("[data-act=plcustom]");
    await page.waitForFunction(() => S.plate.length === 2);
    assert.equal(db.foods_custom.length, 2);
    assert.equal(db.foods_custom[0].barcode, "4006381333931");
    const n = asked.length;
    await page.click("[data-act=bcopen]"); await typeCode(page, "4006381333931");
    await page.waitForFunction(() => S.plate.length === 3);
    assert.equal(asked.length, n);
    /* sem conexão com a base; fechar a folha solta o código */
    await page.click("[data-act=bcopen]"); await typeCode(page, "96385074");
    await page.waitForFunction(() => /Não consegui consultar/.test(document.getElementById("bc-msg").textContent));
    await page.evaluate(() => closeSheet());
    assert.equal(await page.evaluate(() => BC.code), null);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("código de barras: sem o codigo_barras.sql, o código fica neste celular", async () => {
  const db = { ...baseDb(), foods_custom: [] };
  const app = await openApp(server, { db });
  try {
    const { page } = app; await mockScan(page, {});
    await page.route(/foods_custom\?select=barcode/, (r) => r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ code: "42703", message: "column foods_custom.barcode does not exist" }) }));
    await page.evaluate(() => { goTab("refeicoes"); openSheet("sh-meal"); });
    await page.click("[data-act=bcopen]"); await typeCode(page, "4006381333931");
    await page.waitForFunction(() => BC.code);
    await page.fill("#plc-n", "Biscoito"); await page.fill("#plc-k", "450"); await page.click("[data-act=plcustom]");
    await page.waitForFunction(() => S.plate.length === 1);
    assert.ok(!("barcode" in db.foods_custom[0]));
    assert.match(await page.textContent("#toast"), /só neste celular/);
    await page.click("[data-act=bcopen]"); await typeCode(page, "4006381333931");
    await page.waitForFunction(() => S.plate.length === 2);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("código de barras: valores do Open Food Facts", async () => {
  const app = await openApp(server, { db: baseDb() });
  try {
    const r = await app.page.evaluate(() => [
      offFood({ product_name: "", product_name_pt: "2.0", brands: "Nestlé, Nescau", serving_size: "200 ml", serving_quantity: 200, nutriments: { "energy-kj_100g": 188.28 } }),
      offFood({ product_name: "Sem tabela", nutriments: {} })[1], offFood({ product_name: "Erro", nutriments: { "energy-kcal_100g": 3800 } })[1],
      bcNorm("036000291452"), bcNorm("7891000100103"), bcNorm("123")]);
    assert.deepEqual(r, [["2.0 Nescau", 45, 0, 0, 0, "Produtos", 200, 1], null, null, "0036000291452", "7891000100103", null]);
  } finally { await app.close(); }
});

/* ---------- lista de compras: quantidade, valor unitário e código de barras ---------- */
test("compras: quantidade vezes valor unitário dá o total do item e da lista", async () => {
  const db = { ...baseDb(), shopping: [
    { id: "leite", name: "Leite", qty: "1 L", cat: "Laticínios", note: "", bought: false, price: 5.5, units: null, barcode: null },
    { id: "tomate", name: "Tomate italiano bem maduro para molho", qty: "", cat: "Verduras e legumes", note: "Para: molho", bought: true, price: 7.99, units: 0.755, barcode: null }] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"compras"}' }, viewport: { width: 360, height: 740 } });
  try {
    const { page } = app;
    await page.evaluate(() => { S.filter = "todos"; renderCompras(); });
    assert.equal(await page.inputValue("[data-units=leite]"), "1", "sem quantidade vale 1, e o total antigo não muda");
    assert.equal(await page.inputValue("[data-units=tomate]"), "0,755");
    assert.match(await page.textContent("#lt-tomate"), /6,03/);
    await page.fill("[data-units=leite]", "12");
    assert.match(await page.textContent("#lt-leite"), /66,00/, "soma enquanto digita");
    /* passa direto para o valor: a quantidade é gravada e o total não volta atrás */
    await page.fill("[data-price=leite]", "1250,90");
    assert.match(await page.textContent("#lt-leite"), /15\.010,80/);
    await page.press("[data-price=leite]", "Enter");
    await page.waitForFunction(() => S.shop.leite.price === 1250.9 && S.shop.leite.units === 12);
    assert.deepEqual([db.shopping[0].units, db.shopping[0].price], [12, 1250.9]);
    assert.match(await page.textContent("#shop-all"), /15\.016,83/);
    assert.match(await page.textContent("#shop-cart"), /6,03/);
    await page.fill("[data-units=leite]", "0"); await page.press("[data-units=leite]", "Enter");
    assert.match(await page.textContent("#toast"), /inválida/);
    assert.equal(await page.inputValue("[data-units=leite]"), "12");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 360 && [...document.querySelectorAll("#shop .buy")].every((e) => e.scrollWidth <= e.clientWidth)), "cabe em 360 px");
    /* apagar e desfazer devolve a quantidade */
    await page.click("[data-act=delitem][data-id=leite]");
    await page.waitForFunction(() => !S.shop.leite);
    await page.click("#toast button");
    await page.waitForFunction(() => S.shop.leite && S.shop.leite.units === 12);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("compras: código de barras preenche o item, e a próxima leitura abre o que já está na lista", async () => {
  const db = { ...baseDb(), shopping: [] };
  const app = await openApp(server, { db, init: fakeCam("7891000100103"), storage: { "dad-ui": '{"tab":"compras"}' } });
  try {
    const { page } = app, asked = await mockScan(page, { "7891000100103": { ...ACHOC, quantity: "400 g" }, "96385074": "erro" });
    await page.click("[data-act=shopscan]");
    await page.waitForFunction(() => BC.item);
    assert.ok(await page.evaluate(() => __cam.getTracks().every((t) => t.readyState === "ended")), "a câmera desliga depois de ler");
    assert.ok(await page.isHidden("#bc")); assert.ok(await page.isVisible("#sh-shop"));
    assert.equal(await page.inputValue("#sf-name"), "Achocolatado em pó Outra");
    assert.equal(await page.inputValue("#sf-qty"), "400 g");
    await page.fill("#sf-un", "2"); await page.fill("#sf-price", "9,90"); await page.click("#sf-ok");
    await page.waitForSelector("#sh-shop", { state: "hidden" });
    const { name, units, price, barcode } = db.shopping[0];
    assert.deepEqual({ name, units, price, barcode }, { name: "Achocolatado em pó Outra", units: 2, price: 9.9, barcode: "7891000100103" });
    /* no outro celular (sem o código guardado aqui), acha pelo banco, sem internet para a base */
    db.shopping[0].bought = true;
    await page.evaluate(async () => { localStorage.removeItem("dad-shop-codes"); await load("shopping"); });
    await page.click("[data-act=shopscan]");
    await page.waitForFunction(() => BC.item);
    assert.equal(asked.length, 1);
    assert.equal(await page.inputValue("#sf-un"), "2");
    assert.equal(await page.textContent("#sf-ok"), "Salvar");
    await page.fill("#sf-un", "3"); await page.click("#sf-ok");
    await page.waitForSelector("#sh-shop", { state: "hidden" });
    assert.deepEqual([db.shopping.length, db.shopping[0].units, db.shopping[0].bought], [1, 3, false]);
    /* fora da base: escreve o nome uma vez, e o código lembra mesmo depois de sair da lista */
    await page.click("#fab"); await page.click("#sf-scan"); await typeCode(page, "4006381333931");
    await page.waitForFunction(() => /ainda não está/.test(document.getElementById("sf-msg").textContent));
    await page.fill("#sf-name", "Detergente"); await page.click("#sf-ok");
    await page.waitForFunction(() => S.shop.detergente);
    await page.click("[data-act=delitem][data-id=detergente]");
    await page.waitForFunction(() => !S.shop.detergente);
    await page.evaluate(() => { document.getElementById("toast").hidden = true; }); // o aviso com "Desfazer" cobre o botão +
    await page.click("#fab"); await page.click("#sf-scan"); await typeCode(page, "4006381333931");
    await page.waitForFunction(() => document.getElementById("sf-name").value === "Detergente");
    /* fechar solta o código; a base fora do ar não trava; o leitor volta a servir ao prato */
    await page.evaluate(() => closeSheet());
    assert.deepEqual(await page.evaluate(() => [BC.item, document.getElementById("sf-name").value]), [null, ""]);
    await page.click("#fab"); await page.click("#sf-scan"); await typeCode(page, "96385074");
    await page.waitForFunction(() => /Não consegui consultar/.test(document.getElementById("sf-msg").textContent));
    await page.evaluate(() => { closeSheet(); goTab("refeicoes"); openSheet("sh-meal"); });
    await page.click("#sh-meal [data-act=bcopen]"); await typeCode(page, "7891000100103");
    await page.waitForFunction(() => S.plate.length === 1);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("compras: sem o compras_quantidade.sql, quantidade e código ficam no celular", async () => {
  const db = { ...baseDb(), shopping: [{ id: "leite", name: "Leite", qty: "1 L", cat: "Laticínios", note: "", bought: false, price: 5 }] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"compras"}' } });
  try {
    const { page, mock } = app; await mockScan(page, {});
    await page.fill("[data-units=leite]", "4"); await page.press("[data-units=leite]", "Enter");
    await page.waitForFunction(() => S.shop.leite.units === 4);
    assert.ok(!mock.state.writes.some((w) => w.table === "shopping"));
    assert.match(await page.textContent("#shop-total"), /compras_quantidade\.sql/);
    await page.click("#fab"); await page.click("#sf-scan"); await typeCode(page, "4006381333931");
    await page.waitForFunction(() => BC.item);
    await page.fill("#sf-name", "Sabão"); await page.fill("#sf-un", "3"); await page.fill("#sf-price", "2"); await page.click("#sf-ok");
    await page.waitForFunction(() => S.shop.sabao);
    assert.ok(!("units" in db.shopping[1]) && !("barcode" in db.shopping[1]), "não manda colunas que não existem");
    await page.reload(); await page.waitForSelector("#app:not([hidden])");
    await page.waitForFunction(() => S.shop.sabao && S.shop.sabao.units === 3 && S.shop.leite.units === 4);
    await page.waitForFunction(() => /26,00/.test(document.getElementById("shop-all").textContent)); // a tela é redesenhada só depois de carregar todas as tabelas
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("histórico de preços: guarda ao digitar e ao comprar, compara, apaga e desfaz", async () => {
  const db = { ...baseDb(), shopping: [
    { id: "leite", name: "Leite", qty: "1 L", cat: "Laticínios", note: "", bought: false, price: null, units: 2, barcode: null },
    { id: "arroz", name: "Arroz", qty: "5 kg", cat: "Grãos e massas", note: "", bought: false, price: 30, units: 1, barcode: null }],
    shop_prices: [{ id: 1, item: "leite", name: "Leite", price: 5, date: day(7), person: "b" }, { id: 2, item: "leite", name: "Leite", price: 4, date: day(20), person: null }] };
  const app = await openApp(server, { db, storage: { "dad-ui": '{"tab":"compras"}' }, viewport: { width: 360, height: 740 } });
  try {
    const { page, mock } = app, at = (item) => db.shop_prices.filter((r) => r.item === item && r.date === day(0)).map((r) => r.price);
    assert.match(await page.textContent(".phist[data-id=leite]"), /Antes: R\$\s5,00/);
    await page.fill("[data-price=leite]", "5,50"); await page.press("[data-price=leite]", "Enter");
    await page.waitForFunction(() => /subiu 10%/.test(document.querySelector(".phist[data-id=leite]").textContent));
    assert.deepEqual(at("leite"), [5.5]);
    /* corrigir no mesmo dia troca, não soma outro */
    await page.fill("[data-price=leite]", "6"); await page.press("[data-price=leite]", "Enter");
    await page.waitForFunction(() => S.prices.some((p) => p.price === 6));
    assert.deepEqual(at("leite"), [6]);
    /* marcar como comprado guarda o preço que já estava, também sem internet */
    mock.state.online = false;
    await page.check("[data-shop=arroz]");
    await page.waitForFunction(() => S.prices.some((p) => p.item === "arroz"));
    mock.state.online = true;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.waitForFunction(() => OQ.length === 0 && !flushing);
    assert.deepEqual(at("arroz"), [30]);
    /* folha do item */
    await page.click(".phist[data-id=leite]");
    assert.equal(await page.textContent("#sh-precos-t"), "Leite");
    assert.match(await page.textContent("#ph-body .stats"), /Menor.*4,00.*Média.*5,00.*Maior.*6,00/);
    assert.equal(await page.locator("#ph-body li").count(), 3);
    assert.match(await page.textContent("#ph-body li:nth-child(1)"), /Ana · subiu 20%/);
    await page.click("#ph-body li:nth-child(3) .x");
    await page.waitForFunction(() => document.querySelectorAll("#ph-body li").length === 2);
    await page.click("#toast .undo");
    await page.waitForFunction(() => document.querySelectorAll("#ph-body li").length === 3);
    await page.evaluate(() => backStep());
    assert.ok(await page.isHidden("#sh-precos"));
    /* o histórico fica depois que o item sai da lista */
    await page.click("[data-act=delitem][data-id=leite]");
    await page.waitForFunction(() => !S.shop.leite);
    await page.click("summary:has-text('Histórico de preços')");
    assert.match(await page.textContent(".phrow[data-id=leite]"), /3 preços.*6,00/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 360), "cabe em 360 px");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("histórico de preços: sem a tabela fica no celular e sobe quando ela existir", async () => {
  const missing = ["shop_prices"], db = { ...baseDb(), shopping: [{ id: "leite", name: "Leite", qty: "", cat: "Laticínios", note: "", bought: false, price: null, units: null, barcode: null }] };
  const app = await openApp(server, { db, missing, storage: { "dad-ui": '{"tab":"compras"}' } });
  try {
    const { page } = app;
    await page.fill("[data-price=leite]", "7"); await page.press("[data-price=leite]", "Enter");
    await page.waitForFunction(() => S.prices.length === 1);
    assert.match(await page.textContent("#ph-list"), /historico_precos\.sql/);
    assert.ok(!db.shop_prices);
    missing.length = 0;
    await page.reload(); await page.waitForSelector("#app:not([hidden])");
    await page.waitForFunction(() => S.pricesOk && S.prices.length === 1 && !localHist().length);
    assert.deepEqual(db.shop_prices.map((r) => [r.item, r.price, r.date]), [["leite", 7, day(0)]]);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});
