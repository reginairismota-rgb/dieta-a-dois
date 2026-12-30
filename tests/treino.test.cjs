/* Treino: tudo na hora e sem internet, superserie e cardio em tempo e km. */
"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const { startServer, openApp, day, baseDb, snapshot } = require("./helpers.cjs");
let server;
before(async () => { server = await startServer(); });
after(() => server.close());

const ex = (id, pos, name, o = {}) => ({ id, plan_id: "p1", position: pos, ex_key: null, ex_name: name, sets: 3, reps: 10, rest_s: 60, img_key: null, superset: null, ...o });
const dbWith = (exs, extra = {}) => ({ ...baseDb(), workout_plans: [{ id: "p1", person: "a", name: "Treino A", position: 1 }], plan_exercises: exs, ...extra });
const UI = { "dad-ui": '{"tab":"planos"}' };
const begin = async (page) => { await page.click("[data-act=openplan]"); await page.click("[data-act=trstart]"); await page.waitForSelector(".trbar"); };
const sent = (page) => page.waitForFunction(() => OQ.length === 0 && !flushing);

test("série aparece na hora mesmo com a internet parada, e não duplica", async () => {
  const db = dbWith([ex("e1", 1, "Supino"), ex("e2", 2, "Remada")]);
  const app = await openApp(server, { db, storage: UI });
  try {
    const { page, mock } = app;
    await begin(page); await sent(page);
    let go; mock.state.hold = new Promise((r) => { go = r; });
    await page.fill("#kg-e1", "40");
    const ms = await page.evaluate(() => { window.__e2 = document.querySelector('[data-exid=e2]'); const t = performance.now(); document.querySelector("[data-act=addset][data-id=e1]").click();
      if (document.querySelectorAll("[data-exid=e1] .hset").length !== 1) throw new Error("a série não apareceu no mesmo toque"); return performance.now() - t; });
    assert.ok(ms < 200, "sem esperar a rede: " + ms);
    assert.ok(await page.evaluate(() => window.__e2.isConnected), "os outros cards não são redesenhados");
    assert.ok(await page.isHidden("#netpill"), "sem alarme enquanto envia");
    /* corrige enquanto a criação ainda está no caminho */
    await page.click("[data-act=seted]"); await page.fill("#es-kg", "42,5"); await page.click("[data-act=setsave]");
    assert.match(await page.textContent("[data-exid=e1] .hset"), /42,5 kg × 10/);
    mock.state.hold = null; go(); await sent(page);
    assert.deepEqual(db.workout_sets.map((s) => [s.kg, s.reps, s.set_no]), [[42.5, 10, 1]]);
    assert.equal(await page.locator("[data-exid=e1] .hset").count(), 1);

    /* o banco gravou, mas a resposta se perdeu: ao tentar de novo, não grava duas vezes */
    mock.state.loseReply = true;
    await page.waitForTimeout(450);
    await page.click("[data-act=addset][data-id=e1]");
    await page.waitForFunction(() => oqFail);
    await page.evaluate(() => flushQueue()); await sent(page);
    assert.equal(db.workout_sets.length, 2);
    assert.equal(await page.locator("[data-exid=e1] .hset").count(), 2);
    await page.evaluate(() => refreshAll());
    assert.equal(await page.evaluate(() => S.sets.length), 2);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("sem internet: cria treino, monta superserie, treina, fecha, reabre e envia tudo depois", async () => {
  const db = { ...baseDb(), workout_plans: [], plan_exercises: [] };
  const app = await openApp(server, { db, storage: UI });
  try {
    const { page, mock } = app;
    await page.waitForFunction(() => S.hasData && localStorage.getItem("dad-snap-single"));
    mock.state.online = false;
    await page.fill("#np-name", "Treino novo"); await page.click("#np-form button[type=submit]");
    for (const n of ["Supino", "Remada", "Rosca"]) { await page.click("[data-act=addex]"); await page.fill("#pk-custom", n); await page.click("[data-act=pkcustom]"); }
    assert.equal(await page.locator("article.ex").count(), 3);
    await page.locator("[data-act=sslink]").first().click();
    assert.equal(await page.locator("article.ex.ss").count(), 2);
    await page.locator("[data-act=exdel]").nth(2).click();
    await page.click("#toast .undo");
    assert.equal(await page.locator("article.ex").count(), 3, "Desfazer funciona sem internet");
    await page.locator("[data-act=exdel]").nth(2).click();
    await page.click("[data-act=tredit]"); await page.click("[data-act=trstart]");
    await page.locator("[data-act=addset]").first().click();
    assert.match(await page.locator(".exmin").first().textContent(), /Supino1 de 3 séries/); // a superserie já foi para a Remada
    await page.waitForFunction(() => /para enviar/.test(document.getElementById("netpill").textContent));
    await page.reload(); await page.waitForSelector("#app:not([hidden])");
    await page.click("[data-act=openplan]"); // continua o treino depois de fechar o app
    assert.equal(await page.locator("article.ex.ss").count(), 2);
    assert.match(await page.locator(".exmin").first().textContent(), /Supino1 de 3 séries/);
    await page.locator("[data-act=addset]").click(); // só a Remada, a próxima da superserie, está aberta
    await page.click("[data-act=trfinish]");
    mock.state.online = true;
    await page.evaluate(() => window.dispatchEvent(new Event("online"))); await sent(page);
    const pl = db.workout_plans[0];
    assert.equal(db.workout_plans.length, 1);
    assert.deepEqual(db.plan_exercises.map((e) => [e.plan_id === pl.id, e.ex_name]), [[true, "Supino"], [true, "Remada"]]);
    assert.ok(db.plan_exercises[0].superset && db.plan_exercises[0].superset === db.plan_exercises[1].superset);
    assert.deepEqual(db.workout_sets.map((s) => [s.plan_id === pl.id, s.ex_name]), [[true, "Supino"], [true, "Remada"]]);
    assert.equal(db.workout_sessions.length, 1); assert.ok(db.workout_sessions[0].ended_at); assert.equal(db.workout_sessions[0].plan_id, pl.id);

    /* o que foi enviado também está na cópia local: reabrir sem internet mostra */
    await page.waitForFunction(() => !snapT && S.sets.length === 2);
    mock.state.online = false; await page.reload(); await page.waitForSelector("#app:not([hidden])");
    assert.equal(await page.evaluate(() => S.sets.length + ":" + S.plans.a.length + ":" + OQ.length), "2:1:0");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("superserie: sem descanso até completar a volta; arrastar para fora desfaz", async () => {
  const db = dbWith([ex("e1", 1, "Supino", { rest_s: 90 }), ex("e2", 2, "Remada"), ex("e3", 3, "Rosca")]);
  const app = await openApp(server, { db, storage: UI });
  try {
    const { page } = app;
    /* em "Editar treino" a superserie vai para o treino salvo */
    await page.click("[data-act=openplan]"); await page.click("[data-act=tredit]");
    await page.locator("[data-act=sslink]").first().click();
    await sent(page); await page.click("[data-act=tredit]");
    assert.ok(db.plan_exercises[0].superset); assert.equal(db.plan_exercises[0].superset, db.plan_exercises[1].superset); assert.equal(db.plan_exercises[2].superset, null);
    await page.click("[data-act=trstart]"); await page.waitForSelector(".trbar");
    assert.match(await page.textContent("[data-exid=e2] .sstag"), /Superserie A · 2 de 2/);
    if (process.env.SHOT) { await page.click("[data-act=exmenu][data-id=e1]").catch(() => {}); await page.screenshot({ path: process.env.SHOT + "/super.png", fullPage: true }); }
    await page.click("[data-act=addset][data-id=e1]");
    assert.ok(await page.isHidden("#rest"), "do primeiro para o segundo não descansa");
    assert.match(await page.textContent("#toast"), /agora Remada/);
    await page.click("[data-act=addset][data-id=e2]");
    assert.ok(await page.isVisible("#rest"), "descansa no fim da volta");
    assert.equal(await page.evaluate(() => S.rest.total), 90, "o maior descanso do grupo");
    await page.evaluate(() => { S.tr.edit = true; orderExs(["e1", "e3", "e2"]); }); await sent(page);
    assert.equal(new Set(db.plan_exercises.map((e) => e.superset)).size, 1, "solto no meio, entra na superserie");
    assert.ok(db.plan_exercises[2].superset);
    await page.evaluate(() => { const pl = S.plans.a[0]; ssWrite(pl, [true, false, false]); }); await sent(page);
    assert.equal(db.plan_exercises.find((e) => e.id === "e2").superset, null);
    await page.evaluate(() => orderExs(["e1", "e2", "e3"])); await sent(page);
    assert.equal(await page.evaluate(() => ssRuns(S.plans.a[0]).some(Boolean)), true, "e2 no meio do par entra no grupo");
    await page.evaluate(() => orderExs(["e1", "e2", "e3"]));
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("superserie sem o superserie.sql: fica neste celular e vai para o banco quando a coluna existir", async () => {
  const old = (id, p, n) => { const e = ex(id, p, n); delete e.superset; return e; };
  const db = dbWith([old("e1", 1, "Supino"), old("e2", 2, "Remada")]);
  const app = await openApp(server, { db, storage: UI });
  try {
    const { page, mock } = app;
    await page.waitForFunction(() => S.exSsOk === false);
    await page.click("[data-act=openplan]"); await page.click("[data-act=tredit]");
    await page.locator("[data-act=sslink]").first().click();
    assert.match(await page.textContent("#toast"), /superserie\.sql/);
    assert.equal(await page.locator("article.ex.ss").count(), 2);
    assert.ok(!mock.state.writes.some((w) => w.table === "plan_exercises"));
    db.plan_exercises.forEach((e) => { e.superset = null; });
    await page.evaluate(() => load("plans")); await sent(page);
    assert.ok(db.plan_exercises[0].superset && db.plan_exercises[0].superset === db.plan_exercises[1].superset);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("cardio: tempo e km no lugar de peso e repetições, fora do volume", async () => {
  const set = (id, d, key, name, reps, kg) => ({ id, person: "a", date: day(d), plan_id: "p1", ex_key: key, ex_name: name, set_no: 1, reps, kg, created_at: day(d) + "T10:00:00.000Z" });
  const db = dbWith([ex("e1", 1, "Esteira — corrida", { ex_key: "ex079", sets: 1, reps: 20 }), ex("e2", 2, "Supino")],
    { workout_sets: [set(1, 0, null, "Supino", 10, 40), set(2, 2, "ex079", "Esteira — corrida", 25, 4)] });
  const app = await openApp(server, { db, storage: UI });
  try {
    const { page } = app;
    assert.deepEqual(await page.evaluate(() => ["Esteira", "Bike", "Natação", "Puxada corda", "Tríceps corda", "Supino", "Abdominal bicicleta", "Remada", "Avanço caminhando"].map((n) => isCardio({ name: n }))), [true, true, true, false, false, false, false, false, false]);
    assert.equal(await page.evaluate(() => isCardio({ key: "ex310" })), false, "thruster continua com peso");
    await begin(page);
    const card = page.locator("[data-exid=e1]"); await page.click("[data-act=excur][data-id=e1]");
    assert.match(await card.textContent(), /Meta: 20 min.*Última vez.*25 min · 4 km.*Tempo \(min\).*Distância \(km\)/s);
    assert.ok(!/Peso|Repetições/.test(await card.textContent()));
    await page.fill("#rp-e1", "32"); await page.fill("#kg-e1", "5,25");
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "/cardio.png" });
    await page.click("[data-act=addset][data-id=e1]"); await sent(page);
    await page.click("[data-act=excur][data-id=e1]"); // feito, fechou: abre de novo para conferir
    assert.match(await card.locator(".hset").textContent(), /32 min · 5,25 km/);
    assert.equal(db.workout_sets[2].reps, 32); assert.equal(db.workout_sets[2].kg, 5.25);
    assert.equal(await page.evaluate(() => dayInfo(todayStr()).vol), 400, "o cardio não entra nos kg movidos");
    await page.evaluate((d) => { S.tab = "historico"; S.hist.open = d; renderAll(); }, day(0));
    assert.match(await page.textContent("#hist-body"), /400 kg movidos · cardio 32 min · 5,25 km/);
    await page.evaluate(() => { S.st.per = "todos"; S.st.metric = "km"; S.tab = "sttreinos"; renderAll(); });
    assert.match(await page.textContent("#st-body"), /57 min · 9,25 km/);
    await page.evaluate(() => { ACT.openex({ dataset: { k: "ex079", key: "ex079", n: "Esteira — corrida" } }); });
    assert.match(await page.textContent("#treino-body"), /Tempo total57 minDistância total9,25 km/);
    await page.click("[data-act=exvtab][data-t=est]");
    assert.ok(await page.isVisible("#treino-body svg"));
    assert.deepEqual(await page.evaluate(() => analyseCSV("data,exercicio,serie,peso_kg,repeticoes,tempo_min,distancia_km\n2026-01-02,Esteira — corrida,1,,,30,5.5\n2026-01-02,Supino,1,40,10,,").sets.map((s) => [s.reps, s.kg])), [[30, 5.5], [10, 40]], "o CSV exportado volta igual");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("treino apagado no outro celular: a série feita sem internet não se perde", async () => {
  const db = dbWith([ex("e1", 1, "Supino")]);
  const app = await openApp(server, { db, storage: UI });
  try {
    const { page } = app;
    const r = await page.evaluate(() => { const o = { table: "workout_sets", op: "insert", row: { plan_id: "p1", reps: 1 } }; return [trFix(o, { code: "23503" }), o.row.plan_id, trFix(o, { code: "23514" })]; });
    assert.deepEqual(r, [true, null, false]);
    /* aviso do tempo real de uma gravação nossa não recarrega; de outro celular, sim */
    await page.evaluate(() => { window.__l = []; const f = load; load = (...n) => { window.__l.push(...n); return f(...n); }; trOwn("workout_sets", 5); trEvent({ table: "workout_sets", eventType: "INSERT", new: { id: 5 } }); });
    await page.waitForTimeout(1200);
    assert.deepEqual(await page.evaluate(() => window.__l), []);
    await page.evaluate(() => trEvent({ table: "workout_sets", eventType: "INSERT", new: { id: 6 } }));
    await page.waitForFunction(() => window.__l.join() === "sets");
  } finally { await app.close(); }
});

test("o app inteiro reabre sem internet pelo service worker", async () => {
  const sw = fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8"), html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.ok(html.includes(sw.match(/const LIB = "([^"]+)"/)[1]), "LIB do sw.js igual ao do index.html");
  for (const [, f] of html.matchAll(/<script src="((?!https)[^"]+)"/g)) assert.ok(sw.includes(`"${f}"`), f + " no SHELL");
  const app = await openApp(server, { db: dbWith([ex("e1", 1, "Supino")]), storage: UI, serviceWorkers: "allow" });
  try {
    const { page, mock } = app;
    await page.waitForFunction(() => navigator.serviceWorker.controller && localStorage.getItem("dad-snap-single"));
    await page.reload(); await page.waitForSelector("#app:not([hidden])"); // a biblioteca de teste entra no cache
    await page.waitForTimeout(300);
    mock.state.online = false; await page.context().setOffline(true);
    await page.reload(); await page.waitForSelector("#app:not([hidden])");
    await begin(page); await page.click("[data-act=addset]");
    assert.equal(await page.locator(".hset").count(), 1);
    assert.match(await page.textContent("#netpill"), /2 para enviar/);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

/* muda o treino de hoje de todos os jeitos: séries, troca, remoção, inclusão e ordem */
const changeToday = async (page) => {
  await page.click("[data-act=exmenu][data-id=e1]");
  await page.click("[data-act=exstep][data-f=sets][data-d='1']"); await page.click("[data-act=exstep][data-f=rest_s][data-d='1']");
  await page.click("[data-act=exmenu][data-id=e2]"); await page.click("[data-act=exswap][data-id=e2]");
  await page.fill("#pk-custom", "Remada nova"); await page.click("[data-act=pkcustom]");
  await page.click("[data-act=exmenu][data-id=e3]"); await page.click("[data-act=exrm][data-id=e3]");
  await page.click("[data-act=addex]"); await page.fill("#pk-custom", "Prancha <b>"); await page.click("[data-act=pkcustom]");
};
const four = () => [ex("e1", 1, "Supino"), ex("e2", 2, "Remada"), ex("e3", 3, "Rosca"), ex("e4", 4, "Agachamento")];
const names = (db) => [...db.plan_exercises].sort((a, b) => a.position - b.position).map((e) => `${e.ex_name} ${e.sets}x${e.reps} ${e.rest_s}`);

test("mudanças durante o treino: Só hoje deixa o treino salvo como estava", async () => {
  const db = dbWith(four()), before = JSON.stringify(db.plan_exercises);
  const app = await openApp(server, { db, storage: UI, viewport: { width: 360, height: 740 } });
  try {
    const { page, mock } = app;
    await begin(page); await changeToday(page); await sent(page);
    const cards = () => page.$$eval("article.ex", (l) => l.map((e) => (e.querySelector("h3") || e.querySelector(".exmin b")).textContent));
    assert.deepEqual(await cards(), ["Supino", "Remada nova", "Agachamento", "Prancha <b>"]);
    assert.ok(!mock.state.writes.some((w) => w.table === "plan_exercises"), "nada vai para o banco durante o treino");
    /* fecha e reabre o app no meio do treino: as mudanças continuam */
    await page.reload(); await page.waitForSelector("#app:not([hidden])"); await page.click("[data-act=openplan]");
    assert.deepEqual(await cards(), ["Supino", "Remada nova", "Agachamento", "Prancha <b>"]);
    await page.click("[data-act=excur][data-id=e2]"); await page.click("[data-act=addset]"); await sent(page);
    assert.equal(db.workout_sets[0].ex_name, "Remada nova", "a série vai com o nome do exercício trocado");
    /* o voltar do celular fecha a pergunta e o treino continua */
    await page.click("[data-act=trfinish]"); await page.waitForSelector("#sh-trfim:not([hidden])");
    assert.deepEqual(await page.$$eval("#trfim-l li", (l) => l.map((e) => e.textContent)), ["Supino: 4 × 10, descanso 75 s", "Trocado: Remada por Remada nova", "Removido: Rosca", "Adicionado: Prancha <b>, 3 × 12"]);
    if (process.env.SHOT) { await page.waitForTimeout(400); await page.screenshot({ path: process.env.SHOT + "/fim.png" }); }
    await page.goBack(); await page.waitForSelector("#sh-trfim", { state: "hidden" });
    assert.ok(await page.isVisible(".trbar")); assert.equal(db.workout_sessions[0].ended_at, undefined);
    await page.click("[data-act=trfinish]"); await page.click("[data-act=trtoday]"); await sent(page);
    assert.ok(db.workout_sessions[0].ended_at);
    assert.equal(JSON.stringify(db.plan_exercises), before);
    await page.click("[data-act=openplan]");
    assert.deepEqual(await page.$$eval(".exline b", (l) => l.map((e) => e.textContent)), ["Supino", "Remada", "Rosca", "Agachamento"]);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("mudanças durante o treino: Manter grava tudo, também sem internet", async () => {
  const db = dbWith(four());
  const app = await openApp(server, { db, storage: UI });
  try {
    const { page, mock } = app;
    await begin(page); await sent(page); mock.state.online = false;
    await changeToday(page);
    await page.evaluate(() => { const l = trPl().exs.map((x) => x.id); orderExs([l[3], l[0], l[1], l[2]]); ssWrite(trPl(), [true, false, false, false]); });
    await page.click("[data-act=trfinish]");
    assert.match(await page.textContent("#trfim-l"), /Nova ordem dos exercícios.*Superseries alteradas/s);
    await page.click("[data-act=trkeep]");
    mock.state.online = true; await page.evaluate(() => window.dispatchEvent(new Event("online"))); await sent(page);
    assert.deepEqual(names(db), ["Prancha <b> 3x12 60", "Supino 4x10 75", "Remada nova 3x10 60", "Agachamento 3x10 60"]);
    const g = (n) => db.plan_exercises.find((e) => e.ex_name === n).superset;
    assert.ok(g("Supino") && g("Supino") === g("Prancha <b>")); assert.ok(!g("Agachamento"));
    assert.equal(await page.evaluate(() => Object.keys(hjAll()).length), 0);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("mudanças durante o treino: Desfazer e voltar ao que era não geram pergunta", async () => {
  const db = dbWith(four());
  const app = await openApp(server, { db, storage: UI });
  try {
    const { page } = app;
    await begin(page);
    await page.click("[data-act=exmenu][data-id=e1]");
    await page.click("[data-act=exstep][data-f=sets][data-d='1']"); await page.click("[data-act=exstep][data-f=sets][data-d='-1']");
    await page.click("[data-act=exmenu][data-id=e3]"); await page.click("[data-act=exrm][data-id=e3]");
    assert.equal(await page.locator("article.ex").count(), 3);
    await page.click("#toast .undo"); assert.equal(await page.locator("article.ex").count(), 4);
    await page.click("[data-act=trfinish]");
    assert.ok(await page.isHidden("#sh-trfim")); await sent(page);
    assert.ok(db.workout_sessions[0].ended_at);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test("treino compacto: só o exercício da vez fica aberto e o próximo abre sozinho", async () => {
  const db = dbWith([ex("e1", 1, "Supino", { sets: 2 }), ex("e2", 2, "Remada"), ex("e3", 3, "Elevação lateral com halteres sentado no banco", { sets: 1 })]);
  const app = await openApp(server, { db, storage: UI, viewport: { width: 360, height: 740 } });
  try {
    const { page } = app;
    const open = () => page.$$eval("article.ex:not(.min)", (l) => l.map((e) => e.dataset.exid).join());
    const add = async () => { await page.waitForTimeout(450); await page.click("[data-act=addset]"); };
    await begin(page);
    assert.equal(await open(), "e1");
    await add(); assert.equal(await open(), "e1");
    assert.equal(await page.textContent(".schip.now"), "Série 2");
    if (process.env.SHOT) { await page.waitForTimeout(3500); await page.screenshot({ path: process.env.SHOT + "/compacto.png" }); }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "cabe em 360 px");
    await add(); assert.equal(await open(), "e2", "terminou: abre o próximo");
    assert.match(await page.textContent("[data-exid=e1] .exmin"), /✓ 2 de 2 séries/);
    await page.click("[data-act=excur][data-id=e3]"); assert.equal(await open(), "e3", "dá para escolher outro");
    await add(); assert.equal(await open(), "e2", "volta para o que faltou");
    /* apagar a última série não fecha o exercício */
    await page.click("[data-act=excur][data-id=e1]"); await page.locator("[data-act=seted]").nth(1).click();
    if (process.env.SHOT) { await page.waitForTimeout(500); await page.screenshot({ path: process.env.SHOT + "/corrigir.png" }); }
    await page.click("[data-act=delset]");
    assert.equal(await open(), "e1"); assert.equal(await page.locator(".hset").count(), 1);
    await add(); for (let i = 0; i < 3; i++) await add();
    assert.equal(await open(), "", "tudo feito: todos compactos");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});
