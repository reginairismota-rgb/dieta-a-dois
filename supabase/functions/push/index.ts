// A Dois · Edge Function "push": entrega a notificação direta (Web Push) nos celulares inscritos de uma pessoa.
// Quem chama é o próprio banco (public.notify_push, via pg_net), com o segredo PUSH_SECRET no cabeçalho.
//
// Publicar (precisa da Supabase CLI):
//   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:voce@exemplo.com PUSH_SECRET=...
//   supabase functions deploy push --no-verify-jwt
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem nas Edge Functions. O passo a passo completo está no README.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.119.1";

type Body = { couple_id?: string | null; person?: string; title?: string; message?: string; tag?: string | null };
type Env = Record<string, string | undefined>;

export async function handle(req: Request, env: Env, deps = { webpush, createClient }): Promise<Response> {
  const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
  if (req.method !== "POST") return json(405, { error: "use POST" });
  if (!env.PUSH_SECRET || req.headers.get("authorization") !== `Bearer ${env.PUSH_SECRET}`) return json(403, { error: "segredo inválido" });
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return json(500, { error: "faltam as chaves VAPID" });

  let body: Body;
  try { body = await req.json(); } catch { return json(400, { error: "corpo inválido" }); }
  const { couple_id, person, title = "A Dois", message = "", tag = null } = body;
  if (person !== "a" && person !== "b") return json(400, { error: "pessoa inválida" });

  deps.webpush.setVapidDetails(env.VAPID_SUBJECT || "mailto:avisos@a-dois.app", env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  const sb = deps.createClient(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  let q = sb.from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("person", person);
  if (couple_id) q = q.eq("couple_id", couple_id);
  const { data: subs, error } = await q;
  if (error) return json(500, { error: error.message });

  const payload = JSON.stringify({ title, body: message, tag });
  let sent = 0;
  const gone: number[] = [], failed: string[] = [];
  await Promise.all((subs || []).map(async (s: { id: number; endpoint: string; p256dh: string; auth: string }) => {
    try {
      await deps.webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 12 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) gone.push(s.id); // inscrição expirou ou o celular desativou: apaga
      else failed.push(String(code || (e as Error).message));
    }
  }));
  if (gone.length) await sb.from("push_subscriptions").delete().in("id", gone);
  return json(200, { sent, removed: gone.length, failed });
}

// No Supabase, Deno.serve existe; em testes com Node, este arquivo só exporta handle()
const D = (globalThis as { Deno?: { serve: (h: (r: Request) => Promise<Response>) => void; env: { toObject: () => Env } } }).Deno;
if (D?.serve) D.serve((req) => handle(req, D.env.toObject()));
