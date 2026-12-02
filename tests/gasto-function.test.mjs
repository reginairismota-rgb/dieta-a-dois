/* Testa a Edge Function supabase/functions/gasto no Node, com um banco falso que só responde a fin_capture. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, "..", "supabase", "functions", "gasto");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "a-dois-gasto-"));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
// o código da função usa "npm:..." (Deno); no Node, troca pelo pacote instalado
fs.writeFileSync(path.join(tmp, "index.ts"), fs.readFileSync(path.join(dir, "index.ts"), "utf8")
  .replace('"npm:@supabase/supabase-js@2.119.1"', JSON.stringify(import.meta.resolve("@supabase/supabase-js"))));
fs.copyFileSync(path.join(dir, "parse.ts"), path.join(tmp, "parse.ts"));
const { handle } = await import(pathToFileURL(path.join(tmp, "index.ts")).href);

const KEY = "a".repeat(64);
function fakeDb() {
  const calls = [], inbox = [];
  const createClient = () => ({ rpc: async (fn, args) => {
    calls.push({ fn, args });
    if (args.p_token !== KEY) return { data: "chave", error: null };
    if (!(args.p_amount > 0)) return { data: "valor", error: null };
    if (inbox.some((x) => x.p_amount === args.p_amount)) return { data: "repetido", error: null };
    inbox.push(args); return { data: "novo", error: null };
  } });
  return { calls, inbox, deps: { createClient } };
}
const env = { SUPABASE_URL: "http://127.0.0.1:1", SUPABASE_SERVICE_ROLE_KEY: "x" };
const post = (q, body, headers = {}) => new Request("https://proj.supabase.co/functions/v1/gasto" + q, {
  method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const nubank = { app: "com.nu.production", title: "Compra aprovada", text: "Compra de R$ 45,90 APROVADA em PADARIA X para o cartão com final 1234." };

test("Edge Function gasto: guarda o gasto, não duplica e recusa endereço errado", async () => {
  const db = fakeDb();
  let r = await handle(post("?k=" + KEY, nubank), env, db.deps);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, status: "novo", amount: 45.9, merchant: "Padaria X", source: "Nubank" });
  assert.deepEqual(db.inbox[0], { p_token: KEY, p_amount: 45.9, p_merchant: "Padaria X", p_source: "Nubank", p_raw: nubank.title + "\n" + nubank.text });

  r = await handle(post("", nubank, { authorization: "Bearer " + KEY }), env, db.deps);
  assert.equal((await r.json()).status, "repetido", "a chave também vale no cabeçalho, e o mesmo gasto não entra duas vezes");

  r = await handle(post("?k=" + "b".repeat(64), nubank), env, db.deps);
  assert.equal(r.status, 403, "chave que não existe");
  r = await handle(post("?k=curta", nubank), env, db.deps);
  assert.equal(r.status, 403, "chave mal formada nem chega ao banco");
  assert.equal(db.calls.length, 3);
  assert.equal(db.inbox.length, 1);
});

test("Edge Function gasto: aviso que não é gasto responde ok sem guardar, mas confere a chave", async () => {
  const db = fakeDb();
  const pix = { app: "com.nu.production", title: "Pix recebido", text: "Você recebeu um Pix de R$ 80,00 de Maria." };
  let r = await handle(post("?k=" + KEY, pix), env, db.deps);
  assert.deepEqual(await r.json(), { ok: true, ignored: "dinheiro recebido" });
  assert.equal(db.inbox.length, 0);
  r = await handle(post("?k=" + "c".repeat(64), pix), env, db.deps);
  assert.equal(r.status, 403);
});

test("Edge Function gasto: aceita texto puro, responde ao navegador (CORS) e só aceita POST", async () => {
  const db = fakeDb();
  let r = await handle(post("?k=" + KEY, "Compra de R$ 12,00 aprovada em BANCA DO JOAO", { "content-type": "text/plain" }), env, db.deps);
  assert.equal((await r.json()).merchant, "Banca Do Joao");
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  r = await handle(new Request("https://x/functions/v1/gasto", { method: "OPTIONS" }), env, db.deps);
  assert.equal(r.status, 204);
  r = await handle(new Request("https://x/functions/v1/gasto?k=" + KEY), env, db.deps);
  assert.equal(r.status, 405);
});
