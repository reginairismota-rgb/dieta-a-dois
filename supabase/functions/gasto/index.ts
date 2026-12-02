// A Dois · Edge Function "gasto": recebe o texto da notificação de um banco ou carteira e guarda o gasto
// na caixa de revisão do casal (fin_inbox), para ser lançado no app com um toque.
//
// Quem chama é o app de automação do celular (MacroDroid ou Tasker), com o endereço pessoal mostrado em
// Ajustes → Gastos automáticos: https://SEU-PROJETO.supabase.co/functions/v1/gasto?k=CHAVE
// Corpo (JSON): {"app": "com.nu.production", "title": "Compra aprovada", "text": "Compra de R$ 45,90 aprovada em ..."}
// Também aceita a chave no cabeçalho "Authorization: Bearer CHAVE" e o corpo como texto puro.
//
// Publicar (precisa da Supabase CLI e do gastos_detectados.sql já rodado):
//   supabase functions deploy gasto --no-verify-jwt
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem nas Edge Functions. O passo a passo completo está no README.
import { createClient } from "npm:@supabase/supabase-js@2.119.1";
import { parseNotification } from "./parse.ts";

type Env = Record<string, string | undefined>;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info",
  "access-control-allow-methods": "POST, OPTIONS" };

export async function handle(req: Request, env: Env, deps = { createClient }): Promise<Response> {
  const json = (status: number, data: unknown) =>
    new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...CORS } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json(405, { error: "use POST" });

  const url = new URL(req.url);
  const auth = req.headers.get("authorization") || "";
  const token = (url.searchParams.get("k") || (auth.startsWith("Bearer ") ? auth.slice(7) : "")).trim();
  if (!/^[a-f0-9]{32,}$/i.test(token)) return json(403, { error: "endereço inválido: copie de novo em Ajustes → Gastos automáticos" });

  let body: { app?: string; title?: string; text?: string };
  const raw = await req.text();
  try { body = JSON.parse(raw); } catch { body = { text: raw }; }
  if (!body || typeof body !== "object") body = { text: String(body ?? "") };
  const app = String(body.app ?? "").slice(0, 200), title = String(body.title ?? "").slice(0, 300), text = String(body.text ?? "").slice(0, 1000);

  const r = parseNotification({ app, title, text });
  const sb = deps.createClient(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  // mesmo quando o texto não é gasto, a chave é conferida: um endereço errado não pode passar por certo
  const { data, error } = await sb.rpc("fin_capture", "ignored" in r
    ? { p_token: token, p_amount: 0, p_merchant: "", p_source: r.source, p_raw: "" }
    : { p_token: token, p_amount: r.amount, p_merchant: r.merchant, p_source: r.source, p_raw: (title + "\n" + text).trim() });
  if (error) return json(500, { error: error.message });
  if (data === "chave") return json(403, { error: "endereço inválido: copie de novo em Ajustes → Gastos automáticos" });
  if ("ignored" in r) return json(200, { ok: true, ignored: r.ignored });
  return json(200, { ok: true, status: data, amount: r.amount, merchant: r.merchant, source: r.source });
}

// No Supabase, Deno.serve existe; em testes com Node, este arquivo só exporta handle()
const D = (globalThis as { Deno?: { serve: (h: (r: Request) => Promise<Response>) => void; env: { toObject: () => Env } } }).Deno;
if (D?.serve) D.serve((req) => handle(req, D.env.toObject()));
