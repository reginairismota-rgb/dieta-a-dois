/* Testes do app inteiro sem internet (js/offline.js): cópia do banco no celular, mudanças na fila e envio na volta.
   Rodar só estes: node --test --test-reporter=spec tests/offline.test.cjs */
"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startServer, openApp, day, baseDb } = require("./helpers.cjs");

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

const M = day(0).slice(0, 7);
const fullDb = () => ({ ...baseDb(),
  weights: [{ person: "a", date: day(2), kg: 64 }],
  day_types: [{ id: "t1", person: "a", name: "Dia de semana", position: 1 }], meal_times: [], week_plan: [{ person: "a", dow: 1, day_type_id: "t1" }], day_overrides: [],
  diet_plan: [{ id: 1, person: "a", meal: "Almoço", food: "Arroz", qty: "100 g", kcal: 128, protein: 2, carbs: 28, fat: 0, position: 1 }],
  recipes_custom: [], foods_custom: [], shopping: [], shop_prices: [],
  meal_log: [{ id: 1, person: "a", date: day(300), slot_id: null, name: "Bolo antigo", kcal: 300, protein: 4, carbs: 50, fat: 9, eaten_at: "10:00:00" }],
  workout_sets: [], workout_sessions: [], workout_plans: [], plan_exercises: [], workout_schedule: [],
  fin_income: [{ id: 1, person: "a", name: "Salário", amount: 3000, active: true }], fin_income_months: [],
  fin_categories: [{ id: 1, name: "Mercado", position: 1, monthly_limit: null }],
  fin_expenses: [{ id: 1, date: day(0), description: "Feira", amount: 80, category_id: 1, paid_by: "a", scope: "casal", share_a: 0.5, bill_id: null }],
  fin_settlements: [], fin_bills: [{ id: 1, name: "Luz", amount: 120, due_day: 10, category_id: 1, scope: "casal", remind_days: 3, active: true, created_at: "2020-01-01T00:00:00Z" }],
  fin_bill_payments: [], fin_goals: [{ id: 1, name: "Viagem", target: 1000, deadline: null, archived: false, scope: "casal" }], fin_goal_moves: [],
  fin_inbox: [], fin_merchant_rules: [] });
/* abre com rede e espera a cópia ficar pronta, com o histórico inteiro */
async function openReady(db, opts) {
  const app = await openApp(server, { db, ...opts });
  await app.page.evaluate(async () => { clearTimeout(offPrepT); await offFull(); });
  return app;
}
const back = async (app) => { app.mock.state.online = true; await app.page.evaluate(() => window.dispatchEvent(new Event("online"))); await app.page.waitForFunction(() => OQ.length === 0 && !S.offline, null, { timeout: 15000 }); };
/* nenhum número provisório pode sobrar no banco */
const noTmp = (db) => assert.doesNotMatch(JSON.stringify(db), /-1\d{15}/, "sem número provisório no banco");
const submit = (page, form) => page.evaluate((f) => document.querySelector(f).requestSubmit(), form);

test("sem internet: finanças inteiras funcionam, sobrevivem a fechar o app e chegam ao banco ligadas entre si", async () => {
  const db = fullDb(), app = await openReady(db);
  try {
    const { page, mock } = app;
    mock.state.online = false;
    await page.evaluate(() => { S.tab = "forc"; renderAll(); });
    await page.evaluate(() => { document.getElementById("fcf-name").value = "Pets"; });
    await submit(page, "#fcf");
    await page.waitForFunction(() => S.fin.cats.some((c) => c.name === "Pets"));
    assert.match(await page.textContent("#toast"), /Categoria criada\. Sem internet: ficou salvo no celular/);
    const cat = await page.evaluate(() => S.fin.cats.find((c) => c.name === "Pets").id);
    assert.ok(cat < 0, "número provisório");
    /* gasto na categoria criada agora, pela folha */
    await page.evaluate((c) => { openSheet("sh-gasto"); renderFin(); document.getElementById("ff-amt").value = "45,90"; document.getElementById("ff-desc").value = "Ração"; document.getElementById("ff-date").value = todayStr(); document.getElementById("ff-cat").value = String(c); }, cat);
    await submit(page, "#ff");
    await page.waitForFunction(() => S.fin.exp.some((e) => e.desc === "Ração"));
    assert.equal(await page.evaluate(() => S.fin.exp.find((e) => e.desc === "Ração").cat), cat);
    /* paga a conta, guarda na meta, muda a renda e o limite */
    await page.evaluate(async () => { S.tab = "fcontas"; renderAll(); await ACT.fpay({ dataset: { id: "1" } }); });
    assert.equal(await page.evaluate((m) => S.fin.pays.filter((p) => p.bill === 1 && p.month === m).length, M), 1);
    await page.evaluate(async () => { S.tab = "fmetas"; renderAll(); document.querySelector('[data-goalamt="1"]').value = "50"; await ACT.fgoal({ dataset: { id: "1", s: "1" } }); });
    assert.equal(await page.evaluate(() => goalSaved({ id: 1 })), 50);
    /* apaga o gasto antigo e desfaz */
    await page.evaluate(() => ACT.fdelexp({ dataset: { id: "1" } }));
    await page.waitForFunction(() => !S.fin.exp.some((e) => e.desc === "Feira"));
    await page.click("#toast .undo");
    await page.waitForFunction(() => S.fin.exp.some((e) => e.desc === "Feira"));
    /* fecha e abre, ainda sem internet */
    const n = await page.evaluate(() => OQ.length);
    await page.reload();
    await page.waitForFunction(() => !document.getElementById("app").hidden && S.offline);
    assert.deepEqual(await page.evaluate(() => [OQ.length, S.fin.exp.map((e) => e.desc).sort(), S.fin.cats.map((c) => c.name)]), [n, ["Feira", "Luz", "Ração"], ["Mercado", "Pets"]]);
    assert.match(await page.textContent("#banner"), /Sem internet/);
    assert.equal(db.fin_expenses.length, 1, "nada foi ao banco ainda");
    await back(app);
    const pets = db.fin_categories.find((c) => c.name === "Pets"), luz = db.fin_expenses.find((e) => e.description === "Luz");
    assert.equal(db.fin_expenses.find((e) => e.description === "Ração").category_id, pets.id, "o gasto ficou na categoria nova");
    assert.equal(db.fin_bill_payments[0].expense_id, luz.id, "o pagamento aponta para o gasto");
    assert.equal(db.fin_goal_moves[0].amount, 50);
    assert.deepEqual(db.fin_expenses.map((e) => e.description).sort(), ["Feira", "Luz", "Ração"]);
    noTmp(db);
    assert.equal((await page.textContent("#banner")).trim(), "");
    assert.deepEqual(await page.evaluate(() => S.fin.exp.map((e) => e.desc).sort()), ["Feira", "Luz", "Ração"], "sem repetidos na tela");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("sem internet: horários, tipos de dia, semana, dieta, perfil, receitas e alimentos", async () => {
  const db = fullDb(), app = await openReady(db);
  try {
    const { page, mock } = app;
    mock.state.online = false;
    /* refeição nova e uma apagada, no formulário de horários; depois registra comida nela */
    await page.evaluate(() => { S.aj = "refeicoes"; goTab("ajustes"); ACT.addmeal(); const r = [...document.querySelectorAll(".mrow")].pop(); r.querySelector(".m-name").value = "Ceia"; r.querySelector(".m-time").value = "22:00"; });
    await submit(page, "#mf");
    await page.waitForFunction(() => S.meals.a.some((m) => m.name === "Ceia"));
    await page.evaluate(async () => { const m = S.meals.a.find((x) => x.name === "Ceia"); await omut({ table: "meal_log", op: "insert", loader: "log", row: { person: "a", date: todayStr(), slot_id: m.id, name: "Chá", kcal: 5, protein: 0, carbs: 1, fat: 0, eaten_at: "22:00" } }); });
    /* tipo de dia novo, na semana, num dia da agenda e com horário próprio */
    await page.evaluate(() => { document.getElementById("dtf-name").value = "Plantão"; });
    await submit(page, "#dtf");
    await page.waitForFunction(() => S.dayTypes.a.some((t) => t.name === "Plantão"));
    await page.evaluate(async () => { const t = S.dayTypes.a.find((x) => x.name === "Plantão").id;
      const ch = (d, v) => { const i = document.createElement("input"); Object.assign(i.dataset, d); i.value = v; document.body.append(i); i.dispatchEvent(new Event("change", { bubbles: true })); i.remove(); };
      ch({ chg: "wk", dow: "2" }, t); ch({ chg: "mt", t, m: "10" }, "05:30"); await ACT.setover({ dataset: { t } }); });
    await page.waitForFunction(() => OQ.length >= 9);
    assert.deepEqual(await page.evaluate(() => { const t = S.dayTypes.a.find((x) => x.name === "Plantão").id; return [S.week.a[2] === t, S.over.a[todayStr()] === t, S.mealTimes[t]["10"]]; }), [true, true, "05:30"]);
    /* dieta, perfil, alimento e receita */
    await page.evaluate(async () => { S.aj = null; goTab("dieta"); document.getElementById("df-meal").value = "Almoço"; document.getElementById("df-food").value = "Feijão"; document.getElementById("df-kcal").value = "76"; document.getElementById("df").requestSubmit(); });
    await page.waitForFunction(() => S.diet.a.length === 2);
    await page.evaluate(async () => { S.aj = "perfil"; goTab("ajustes"); document.getElementById("pf-h").value = "170"; document.getElementById("pf").requestSubmit(); });
    await page.waitForFunction(() => S.people.a.height === 170);
    await page.evaluate(async () => { document.getElementById("plc-n").value = "Pão da vó"; document.getElementById("plc-k").value = "250"; await ACT.plcustom();
      document.getElementById("rc-json").value = JSON.stringify([{ name: "Sopa", kcal: 200, ing: [{ n: "Água", q: "1 L" }], steps: ["Ferva."] }]); await ACT.rcimport(); });
    assert.deepEqual(await page.evaluate(() => [S.foods.map((f) => f[0]), S.custom.map((r) => r.name)]), [["Pão da vó"], ["Sopa"]]);
    /* o tipo criado e apagado antes de enviar não deixa rastro */
    await page.evaluate(async () => { await S.sb.from("day_types").insert({ person: "a", name: "Engano", position: 3 }); await load("dayTypes"); const id = String(S.dayTypes.a.find((t) => t.name === "Engano").id); S.confirmDel = id; await ACT.deltype({ dataset: { id } }); });
    await page.reload();
    await page.waitForFunction(() => !document.getElementById("app").hidden && S.offline);
    assert.deepEqual(await page.evaluate(() => [S.meals.a.length, S.log.map((x) => x.name), S.dayTypes.a.map((t) => t.name), S.people.a.height]), [4, ["Chá"], ["Dia de semana", "Plantão"], 170]);
    await back(app);
    const t = db.day_types.find((x) => x.name === "Plantão");
    assert.equal(String(db.week_plan.find((w) => w.dow === 2).day_type_id), String(t.id));
    assert.equal(String(db.day_overrides[0].day_type_id), String(t.id));
    assert.equal(String(db.meal_times[0].day_type_id), String(t.id));
    assert.equal(String(db.meal_log.find((x) => x.name === "Chá").slot_id), String(db.meals.find((m) => m.name === "Ceia").id), "a refeição registrada aponta para o horário novo");
    assert.ok(!db.day_types.some((x) => x.name === "Engano"));
    assert.equal(db.people[0].height_cm, 170);
    assert.equal(db.recipes_custom.length + db.foods_custom.length, 2);
    noTmp(db);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("sem internet: histórico antigo, backup e restauração", async () => {
  const db = fullDb(), app = await openReady(db);
  try {
    const { page, mock } = app;
    mock.state.online = false;
    assert.equal(await page.evaluate(() => S.logAll.length), 0, "o antigo não é carregado de cara");
    assert.ok(await page.evaluate(async () => { await ensureFrom("2000-01-01"); return S.logAll.some((x) => x.name === "Bolo antigo"); }), "mas está guardado no celular");
    await page.evaluate(async () => { S.bk = { json: { pessoa: {}, pesos: [{ date: "2024-01-05", kg: 70 }], refeicoes: [{ date: "2024-01-05", name: "Pizza", kcal: 500, eaten_at: "20:00" }],
      treinos: [{ name: "Costas", exs: [{ ex_name: "Remada", position: 1, sets: 3, reps: 10, rest_s: 60 }] }], series: [{ date: "2024-01-05", plan_name: "Costas", ex_name: "Remada", set_no: 1, reps: 10, kg: 30, created_at: "2024-01-05T12:00:00.000Z" }], sessoes: [], gastos: [] } }; S.aj = null; goTab("backup"); await ACT.bkrestore(); });
    assert.match(await page.textContent("#bk-msg"), /Pronto: 1 refeições, 1 séries/);
    assert.deepEqual(await page.evaluate(() => [S.plans.a.map((p) => [p.name, p.exs.length]), S.weights.length, S.sets.length]), [[["Costas", 1]], 2, 1]);
    /* mexe no treino restaurado antes de enviar */
    await page.evaluate(() => { const p = S.plans.a[0]; trUpd("plan_exercises", p.exs[0].id, { sets: 5 }); trIns("workout_sets", { person: "a", date: todayStr(), plan_id: p.id, ex_key: null, ex_name: "Remada", set_no: 1, reps: 8, kg: 35, created_at: new Date().toISOString() }); });
    await back(app);
    const pl = db.workout_plans[0];
    assert.deepEqual([db.plan_exercises[0].plan_id, db.plan_exercises[0].sets], [pl.id, 5]);
    assert.deepEqual(db.workout_sets.map((s) => s.plan_id), [pl.id, pl.id]);
    assert.equal(db.weights.length, 2);
    noTmp(db);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("resposta perdida não duplica o gasto; dois gastos iguais continuam dois", async () => {
  const db = fullDb(), app = await openReady(db);
  try {
    const { page, mock } = app;
    const row = { date: day(0), description: "Café", amount: 5.5, category_id: null, paid_by: "a", scope: "a", share_a: null };
    mock.state.loseReply = true; // o banco gravou, mas a resposta não voltou
    assert.ok(await page.evaluate((r) => mut(S.sb.from("fin_expenses").insert(r), ["fin"], "Gasto lançado."), row));
    await back(app);
    assert.equal(db.fin_expenses.filter((e) => e.description === "Café").length, 1, "não duplicou");
    mock.state.online = false;
    await page.evaluate(async (r) => { await mut(S.sb.from("fin_expenses").insert(r), ["fin"]); await mut(S.sb.from("fin_expenses").insert(r), ["fin"]); }, row);
    assert.equal(await page.evaluate(() => S.fin.exp.filter((e) => e.desc === "Café").length), 3);
    await back(app);
    assert.equal(db.fin_expenses.filter((e) => e.description === "Café").length, 3, "os iguais de verdade entram");
    /* refeição: mesma garantia */
    mock.state.loseReply = true;
    await page.evaluate(() => omut({ table: "meal_log", op: "insert", loader: "log", row: { person: "a", date: todayStr(), slot_id: null, name: "Uva", kcal: 50, protein: 0, carbs: 10, fat: 0, eaten_at: "10:00" } }));
    await back(app);
    assert.equal(db.meal_log.filter((x) => x.name === "Uva").length, 1);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("os dois mexeram: conta paga pelos dois e categoria repetida ou apagada não perdem gasto", async () => {
  const db = fullDb(), app = await openReady(db);
  try {
    const { page, mock } = app;
    mock.state.online = false;
    await page.evaluate(async () => { await ACT.fpay({ dataset: { id: "1" } });
      const c = await q(S.sb.from("fin_categories").insert({ name: "Pets", position: 2 }).select().single()); await mut(S.sb.from("fin_expenses").insert({ date: todayStr(), description: "Ração", amount: 40, category_id: c.id, paid_by: "a", scope: "a" }), ["fin"]);
      await mut(S.sb.from("fin_expenses").insert({ date: todayStr(), description: "Pão", amount: 9, category_id: 1, paid_by: "a", scope: "a" }), ["fin"]); });
    /* enquanto isso, no outro celular */
    db.fin_expenses.push({ id: 50, date: day(0), description: "Luz", amount: 120, category_id: 1, paid_by: "b", scope: "casal", share_a: 0.5, bill_id: 1 });
    db.fin_bill_payments.push({ id: 60, bill_id: 1, month: M, expense_id: 50 });
    db.fin_categories = [{ id: 70, name: "Pets", position: 1 }];
    /* as regras do banco que o simulador não tem */
    await page.route(/rest\/v1\/(fin_bill_payments|fin_categories|fin_expenses)/, async (route) => {
      const r = route.request(); if (r.method() !== "POST") return route.fallback();
      const b = [].concat(JSON.parse(r.postData()))[0], err = (status, code, details) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ code, message: "recusado", details }) });
      if (/bill_payments/.test(r.url()) && db.fin_bill_payments.some((p) => p.bill_id === b.bill_id && p.month === b.month)) return err(409, "23505", "");
      if (/categories/.test(r.url()) && db.fin_categories.some((c) => c.name === b.name)) return err(409, "23505", "");
      if (/expenses/.test(r.url()) && b.category_id != null && !db.fin_categories.some((c) => c.id === b.category_id)) return err(409, "23503", "Key (category_id)=(" + b.category_id + ") is not present");
      return route.fallback(); });
    await back(app);
    assert.deepEqual(db.fin_expenses.filter((e) => e.description === "Luz").map((e) => e.id), [50], "a conta não entrou duas vezes");
    assert.equal(db.fin_expenses.find((e) => e.description === "Ração").category_id, 70, "usa a categoria que já existia");
    assert.equal(db.fin_expenses.find((e) => e.description === "Pão").category_id, null, "categoria apagada: o gasto entra sem ela");
    noTmp(db);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("extrato .ofx importado sem internet espera na fila", async () => {
  const db = fullDb(), app = await openReady(db, { rpc: { fin_import: () => ({ novos: 1 }) } });
  try {
    const { page, mock } = app;
    mock.state.online = false;
    await page.evaluate(async () => { S.ofx = { itens: [{ ext_id: "1", amount: 10 }] }; const b = document.createElement("button"); await ACT.ofxok(b); });
    assert.match(await page.textContent("#toast"), /Extrato guardado no celular/);
    await back(app);
    assert.deepEqual(mock.state.writes.filter((w) => w.table === "fin_import").map((w) => w.args.p_rows.length), [1]);
  } finally { await app.close(); }
});

test("rede que não responde: usa a cópia em vez de travar", async () => {
  const db = fullDb(), app = await openReady(db);
  try {
    const { page } = app;
    let hang = true; await page.route(/supabase\.co\/rest/, (r) => (hang ? undefined : r.fallback()));
    const t0 = Date.now();
    assert.ok(await page.evaluate(() => mut(S.sb.from("fin_income").insert({ person: "a", name: "Extra", amount: 200 }), ["fin"], "Renda salva.")));
    assert.ok(Date.now() - t0 < 16000, "espera só o prazo de uma gravação");
    const t1 = Date.now();
    assert.ok(await page.evaluate(() => mut(S.sb.from("fin_income").insert({ person: "a", name: "Bico", amount: 100 }), ["fin"], "Renda salva.")));
    assert.ok(Date.now() - t1 < 1500, "a seguinte já vai direto para o celular");
    assert.deepEqual(await page.evaluate(() => S.fin.income.map((i) => i.name)), ["Salário", "Extra", "Bico"]);
  } finally { await app.close(); }
});

test("login vencido sem renovar não apaga a cópia nem a fila", async () => {
  const db = fullDb(), app = await openReady(db);
  try {
    const { page, mock } = app;
    /* o Supabase manda como visitante quando não consegue renovar o login */
    await page.evaluate(() => { S.sb.auth.getSession = async () => ({ data: { session: null }, error: null }); });
    const n = mock.state.writes.length;
    await page.evaluate(() => mut(S.sb.from("fin_income").insert({ person: "a", name: "Extra", amount: 200 }), ["fin"]));
    assert.deepEqual(await page.evaluate(() => [S.fin.income.length, OQ.length]), [2, 1]);
    assert.equal(mock.state.writes.length, n, "nada foi enviado como visitante");
  } finally { await app.close(); }
});

test("com internet, guarda o leitor de código, as fontes e, a pedido, as imagens de todos os exercícios", async () => {
  const app = await openApp(server, { db: fullDb(), serviceWorkers: "allow" });
  try {
    const { page } = app, cors = { "access-control-allow-origin": "*" };
    await page.context().route(/cdn\.jsdelivr\.net|raw\.githubusercontent\.com|fonts\.gstatic\.com/, (r) => r.fulfill({ status: 200, headers: cors, body: "x" }));
    await page.context().route(/fonts\.googleapis\.com/, (r) => r.fulfill({ status: 200, headers: cors, contentType: "text/css",
      body: "@font-face{src:url(https://fonts.gstatic.com/s/a.woff2) format('woff2');unicode-range:U+0000-00FF}@font-face{src:url(https://fonts.gstatic.com/s/viet.woff2) format('woff2');unicode-range:U+0102-0103}" }));
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 });
    await page.evaluate(() => { EXC.splice(5); clearTimeout(offPrepT); return offWarm(); });
    const keys = () => page.evaluate(async () => (await (await caches.open(EXTRAS)).keys()).map((r) => r.url));
    const k = (await keys()).join(" ");
    assert.match(k, /iife\/reader\/index\.js/); assert.match(k, /zxing_reader\.wasm/); assert.match(k, /s\/a\.woff2/); assert.doesNotMatch(k, /viet/);
    await page.evaluate(() => { S.aj = "celular"; goTab("ajustes"); });
    await page.waitForSelector("#imgall:not([hidden])");
    assert.match(await page.textContent("#imgall-msg"), /50 MB/);
    await page.click("#imgall");
    await page.waitForFunction(() => /estão neste celular/.test(document.getElementById("imgall-msg").textContent));
    assert.equal((await keys()).filter((u) => /raw\.githubusercontent/.test(u)).length, 10);
    assert.ok(await page.isHidden("#imgall"), "nada mais a baixar");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("celular em modo avião: abre do zero, todas as abas funcionam e sair da conta limpa tudo", async () => {
  const db = fullDb(), app = await openReady(db, { serviceWorkers: "allow" });
  try {
    const { page } = app, ctx = page.context();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 });
    /* a biblioteca vem do servidor de testes: guarda como o CDN ficaria */
    await page.evaluate(async () => { const c = await caches.open((await caches.keys()).find((k) => /-v\d+$/.test(k))); await c.add("/__supabase.js"); });
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => !document.getElementById("app").hidden && S.offline, null, { timeout: 10000 });
    for (const t of ["hoje", "refeicoes", "dieta", "receitas", "compras", "planos", "historico", "sttreinos", "peso", "fgastos", "forc", "fcontas", "fmetas", "agenda", "nos", "ajustes", "backup"])
      assert.ok(await page.evaluate((x) => { goTab(x); return document.getElementById("tab-" + x).offsetHeight > 50; }, t), "a aba " + t + " abriu");
    await page.evaluate(() => mut(S.sb.from("fin_income").insert({ person: "a", name: "Extra", amount: 200 }), ["fin"], "Renda salva."));
    assert.equal(await page.evaluate(() => S.fin.income.length), 2);
    assert.equal(await page.textContent("#netpill"), "1 para enviar");
    assert.deepEqual(app.errors, []);
    page.on("dialog", (d) => d.accept());
    await Promise.all([page.waitForNavigation(), page.evaluate(() => { ACT.logout(); })]);
    await page.waitForSelector("#auth:not([hidden])");
    assert.deepEqual(await page.evaluate(async () => { await offReady; return [offMem.size, Object.keys(localStorage).filter((k) => /^dad-(snap|queue|hist)/.test(k))]; }), [0, []]);
  } finally { await app.close(); }
});
