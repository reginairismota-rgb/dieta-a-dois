/* Testa a Edge Function supabase/functions/push no Node: Supabase falso, serviço de push falso (HTTPS com
   certificado criado na hora) e chaves reais de "celular", conferindo que a notificação chega criptografada e legível. */
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http"; import https from "node:https"; import crypto from "node:crypto";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import webpush from "web-push"; import ece from "http_ece";

const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "a-dois-push-"));
// o código da função usa "npm:..." (Deno); no Node, troca pelos pacotes instalados
const src = fs.readFileSync(path.join(here, "..", "supabase", "functions", "push", "index.ts"), "utf8")
  .replace('"npm:web-push@3.6.7"', JSON.stringify(import.meta.resolve("web-push")))
  .replace('"npm:@supabase/supabase-js@2.119.1"', JSON.stringify(import.meta.resolve("@supabase/supabase-js")));
fs.writeFileSync(path.join(tmp, "push.ts"), src);

const listen = (srv) => new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok(srv)));
const readBody = (req) => new Promise((ok) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => ok(Buffer.concat(c))); });

test("Edge Function push: entrega, apaga inscrição expirada e recusa segredo errado", async (t) => {
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", path.join(tmp, "key.pem"), "-out", path.join(tmp, "cert.pem"),
    "-days", "1", "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1"], { stdio: "ignore" });
  const cert = fs.readFileSync(path.join(tmp, "cert.pem"));
  https.globalAgent.options.ca = cert; // confia só no certificado do serviço de push falso
  const { handle } = await import(pathToFileURL(path.join(tmp, "push.ts")).href);

  const phone = crypto.createECDH("prime256v1"); phone.generateKeys();
  const p256dh = phone.getPublicKey().toString("base64url"), auth = crypto.randomBytes(16).toString("base64url");
  const delivered = [];
  const pushSrv = await listen(https.createServer({ key: fs.readFileSync(path.join(tmp, "key.pem")), cert }, async (req, res) => {
    delivered.push({ url: req.url, headers: req.headers, body: await readBody(req) }); res.writeHead(req.url === "/expirou" ? 410 : 201); res.end(); }));
  const base = `https://127.0.0.1:${pushSrv.address().port}`;
  const subs = [{ id: 1, endpoint: base + "/ok", p256dh, auth }, { id: 2, endpoint: base + "/expirou", p256dh, auth }];
  const rest = [];
  const sbSrv = await listen(http.createServer(async (req, res) => { await readBody(req); rest.push(req.method + " " + decodeURIComponent(req.url));
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(req.method === "GET" ? subs : [])); }));
  t.after(() => { pushSrv.close(); sbSrv.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

  const vapid = webpush.generateVAPIDKeys();
  const env = { PUSH_SECRET: "segredo", VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey,
    SUPABASE_URL: `http://127.0.0.1:${sbSrv.address().port}`, SUPABASE_SERVICE_ROLE_KEY: "chave-teste" };
  const call = (b, secret = "segredo") => handle(new Request("http://x/push", { method: "POST",
    headers: { authorization: "Bearer " + secret, "content-type": "application/json" }, body: JSON.stringify(b) }), env);

  assert.equal((await call({ person: "a" }, "errado")).status, 403, "segredo errado é recusado");
  assert.equal((await call({ person: "z" })).status, 400, "pessoa inválida");
  const r = await call({ couple_id: "c1", person: "b", title: "Lista de compras", message: "Ana comprou: Leite", tag: "shopping_cart" });
  assert.deepEqual(await r.json(), { sent: 1, removed: 1, failed: [] });
  assert.ok(rest.some((x) => x.startsWith("GET /rest/v1/push_subscriptions?select=id,endpoint,p256dh,auth&person=eq.b&couple_id=eq.c1")), "só as inscrições de b no casal");
  assert.ok(rest.includes("DELETE /rest/v1/push_subscriptions?id=in.(2)"), "apaga a inscrição expirada");
  const ok = delivered.find((d) => d.url === "/ok");
  assert.equal(ok.headers["content-encoding"], "aes128gcm");
  assert.match(ok.headers.authorization, /^vapid t=.+, k=/);
  const plain = ece.decrypt(ok.body, { version: "aes128gcm", privateKey: phone, authSecret: auth });
  assert.deepEqual(JSON.parse(plain.toString()), { title: "Lista de compras", body: "Ana comprou: Leite", tag: "shopping_cart" });
});

test("Edge Function push: no app Android, entrega pelo Firebase e apaga token desinstalado", async (t) => {
  const { handle } = await import(pathToFileURL(path.join(tmp, "push.ts")).href);
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const sa = { project_id: "a-dois-teste", client_email: "push@a-dois-teste.iam.gserviceaccount.com",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }) };
  const subs = [{ id: 7, endpoint: "fcm:tok-ok", p256dh: "", auth: "" }, { id: 8, endpoint: "fcm:tok-velho", p256dh: "", auth: "" }];
  const rest = [];
  const sbSrv = await listen(http.createServer(async (req, res) => { await readBody(req); rest.push(req.method + " " + decodeURIComponent(req.url));
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(req.method === "GET" ? subs : [])); }));
  t.after(() => sbSrv.close());

  /* Google falso: confere a assinatura da conta de serviço e guarda o que foi enviado */
  const sends = [];
  const fakeFetch = async (url, init) => {
    if (url === "https://oauth2.googleapis.com/token") {
      const jwt = new URLSearchParams(String(init.body)).get("assertion").split(".");
      const okSig = crypto.verify("sha256", Buffer.from(jwt[0] + "." + jwt[1]), publicKey, Buffer.from(jwt[2], "base64url"));
      const claim = JSON.parse(Buffer.from(jwt[1], "base64url"));
      assert.ok(okSig, "assinatura RS256 válida");
      assert.equal(claim.iss, sa.client_email);
      assert.equal(claim.scope, "https://www.googleapis.com/auth/firebase.messaging");
      return new Response(JSON.stringify({ access_token: "acesso-1", expires_in: 3600 }), { status: 200 });
    }
    assert.equal(url, "https://fcm.googleapis.com/v1/projects/a-dois-teste/messages:send");
    assert.equal(init.headers.authorization, "Bearer acesso-1");
    const m = JSON.parse(init.body).message; sends.push(m);
    if (m.token === "tok-velho") return new Response(JSON.stringify({ error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } }), { status: 404 });
    return new Response(JSON.stringify({ name: "projects/a-dois-teste/messages/1" }), { status: 200 });
  };
  const env = { PUSH_SECRET: "segredo", FCM_SERVICE_ACCOUNT: JSON.stringify(sa),
    SUPABASE_URL: `http://127.0.0.1:${sbSrv.address().port}`, SUPABASE_SERVICE_ROLE_KEY: "chave-teste" };
  const r = await handle(new Request("http://x/push", { method: "POST", headers: { authorization: "Bearer segredo", "content-type": "application/json" },
    body: JSON.stringify({ couple_id: "c1", person: "a", title: "Contas", message: "Luz vence amanhã", tag: "receipt" }) }), env,
    { webpush, createClient: (await import("@supabase/supabase-js")).createClient, fetch: fakeFetch });
  assert.deepEqual(await r.json(), { sent: 1, removed: 1, failed: [] });
  const ok = sends.find((m) => m.token === "tok-ok");
  assert.deepEqual(ok.notification, { title: "Contas", body: "Luz vence amanhã" });
  assert.deepEqual(ok.android.notification, { channel_id: "avisos", tag: "receipt" });
  assert.ok(rest.includes("DELETE /rest/v1/push_subscriptions?id=in.(8)"), "apaga o token do app desinstalado");
});
