// A Dois · Edge Function "push": entrega a notificação direta nos celulares inscritos de uma pessoa.
// No navegador é Web Push; no app Android é o Firebase (inscrições com endpoint "fcm:TOKEN").
// Quem chama é o próprio banco (public.notify_push, via pg_net), com o segredo PUSH_SECRET no cabeçalho.
//
// Publicar (precisa da Supabase CLI):
//   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:voce@exemplo.com PUSH_SECRET=...
//   supabase secrets set FCM_SERVICE_ACCOUNT="$(cat conta-de-servico.json)"   (só para o app Android)
//   supabase functions deploy push --no-verify-jwt
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem nas Edge Functions. O passo a passo completo está no README.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.119.1";

type Body = { couple_id?: string | null; person?: string; title?: string; message?: string; tag?: string | null };
type Env = Record<string, string | undefined>;
type Sub = { id: number; endpoint: string; p256dh: string; auth: string };
type Fetch = typeof fetch;

/* ---------- Firebase (FCM HTTP v1): token de acesso com a conta de serviço ---------- */
const b64url = (b: ArrayBuffer | Uint8Array | string) =>
  btoa(typeof b === "string" ? b : String.fromCharCode(...new Uint8Array(b))).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
let fcmCache: { token: string; exp: number; email: string } | null = null;
export async function fcmAccessToken(sa: { client_email: string; private_key: string }, fetcher: Fetch): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (fcmCache && fcmCache.email === sa.client_email && fcmCache.exp - 60 > now) return fcmCache.token;
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + claim));
  const r = await fetcher("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: head + "." + claim + "." + b64url(sig) }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error("Firebase recusou a conta de serviço: " + (j.error_description || j.error || r.status));
  fcmCache = { token: j.access_token, exp: now + (j.expires_in || 3600), email: sa.client_email };
  return j.access_token;
}

export async function handle(req: Request, env: Env, deps: { webpush: typeof webpush; createClient: typeof createClient; fetch?: Fetch } = { webpush, createClient }): Promise<Response> {
  const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
  if (req.method !== "POST") return json(405, { error: "use POST" });
  if (!env.PUSH_SECRET || req.headers.get("authorization") !== `Bearer ${env.PUSH_SECRET}`) return json(403, { error: "segredo inválido" });
  const temVapid = !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
  let sa: { client_email: string; private_key: string; project_id: string } | null = null;
  try { sa = env.FCM_SERVICE_ACCOUNT ? JSON.parse(env.FCM_SERVICE_ACCOUNT) : null; } catch { return json(500, { error: "FCM_SERVICE_ACCOUNT não é um JSON válido" }); }
  if (!temVapid && !sa) return json(500, { error: "faltam as chaves VAPID" });
  const fetcher = deps.fetch || fetch;

  let body: Body;
  try { body = await req.json(); } catch { return json(400, { error: "corpo inválido" }); }
  const { couple_id, person, title = "A Dois", message = "", tag = null } = body;
  if (person !== "a" && person !== "b") return json(400, { error: "pessoa inválida" });

  if (temVapid) deps.webpush.setVapidDetails(env.VAPID_SUBJECT || "mailto:avisos@a-dois.app", env.VAPID_PUBLIC_KEY!, env.VAPID_PRIVATE_KEY!);
  const sb = deps.createClient(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  let q = sb.from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("person", person);
  if (couple_id) q = q.eq("couple_id", couple_id);
  const { data: subs, error } = await q;
  if (error) return json(500, { error: error.message });

  const payload = JSON.stringify({ title, body: message, tag });
  let sent = 0;
  const gone: number[] = [], failed: string[] = [];
  const web = async (s: Sub) => {
    if (!temVapid) { failed.push("faltam as chaves VAPID"); return; }
    try {
      await deps.webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 12 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) gone.push(s.id); // inscrição expirou ou o celular desativou: apaga
      else failed.push(String(code || (e as Error).message));
    }
  };
  const fcm = async (s: Sub) => {
    if (!sa) { failed.push("falta FCM_SERVICE_ACCOUNT"); return; }
    try {
      const token = await fcmAccessToken(sa, fetcher);
      const notification: Record<string, string> = { channel_id: "avisos" };
      if (tag) notification.tag = tag;
      const r = await fetcher(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, { method: "POST",
        headers: { authorization: "Bearer " + token, "content-type": "application/json" },
        body: JSON.stringify({ message: { token: s.endpoint.slice(4), notification: { title, body: message },
          android: { priority: "high", ttl: "43200s", notification } } }) });
      if (r.ok) { sent++; return; }
      const j = await r.json().catch(() => ({}));
      const det = JSON.stringify(j);
      // app desinstalado ou token trocado: apaga
      if (r.status === 404 || /UNREGISTERED|registration token is not a valid/i.test(det)) gone.push(s.id);
      else failed.push("fcm " + r.status);
    } catch (e) { failed.push((e as Error).message); }
  };
  await Promise.all((subs || []).map((s: Sub) => (s.endpoint.startsWith("fcm:") ? fcm(s) : web(s))));
  if (gone.length) await sb.from("push_subscriptions").delete().in("id", gone);
  return json(200, { sent, removed: gone.length, failed });
}

// No Supabase, Deno.serve existe; em testes com Node, este arquivo só exporta handle()
const D = (globalThis as { Deno?: { serve: (h: (r: Request) => Promise<Response>) => void; env: { toObject: () => Env } } }).Deno;
if (D?.serve) D.serve((req) => handle(req, D.env.toObject()));
