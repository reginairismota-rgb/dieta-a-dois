// A Dois · Lê a notificação de um banco ou carteira e tira dela o valor e a loja de um gasto.
// Sem dependências: roda na Edge Function (Deno) e nos testes (Node).
//
// Os textos das notificações mudam de tempos em tempos. Por isso, além das pistas de cada banco,
// há um leitor genérico: acha o primeiro "R$ 0,00" e a loja depois de "em", "para" ou no fim do texto.

export type Notificacao = { app?: string; title?: string; text?: string };
export type Gasto = { amount: number; merchant: string; source: string };
export type Ignorado = { ignored: string; source: string };

// pacote do app no Android → nome mostrado no A Dois
const APPS: [RegExp, string][] = [
  [/^com\.nu\.production|nubank/i, "Nubank"],
  [/^com\.itau|itau|itaú/i, "Itaú"],
  [/^com\.bradesco|bradesco/i, "Bradesco"],
  [/santander/i, "Santander"],
  [/^br\.com\.intermedium|banco ?inter\b/i, "Inter"],
  [/^com\.c6bank|\bc6\b/i, "C6"],
  [/picpay/i, "PicPay"],
  [/mercadopago|mercado ?pago/i, "Mercado Pago"],
  [/walletnfcrel|google ?wallet|google ?pay/i, "Google Wallet"],
  [/samsung\.android\.spay|samsung ?(wallet|pay)/i, "Samsung Wallet"],
  [/caixa/i, "Caixa"],
  [/bancodobrasil|^br\.com\.bb\.|banco do brasil/i, "Banco do Brasil"],
];
const WALLETS = new Set(["Google Wallet", "Samsung Wallet"]);

// avisos que não são gasto: dinheiro entrando, devoluções, fatura e limite, compras negadas, agendamentos
const NAO_E_GASTO: [RegExp, string][] = [
  [/receb(eu|ido|ida|imento)|\bentrou\b|chegou (um |uma )?(pix|transfer)|caiu na (sua )?conta|deposit/, "dinheiro recebido"],
  [/estorn|reembols|cashback|devolu|devolvid/, "devolução"],
  [/fatura|\blimite\b(?! disponivel)/, "fatura ou limite"],
  [/negad|recusad|nao (foi )?(aprovad|autorizad|concluid|realizad)|cancelad|bloquead|falhou/, "não concluído"],
  [/agendad/, "agendamento"],
  [/rend(eu|imento)|investi|resgat|aplicac/, "investimento"],
  [/codigo de (seguranca|verificacao|acesso)|\btoken\b|\bsenha\b/, "código de segurança"],
];
// sinais de que saiu dinheiro (as carteiras só avisam pagamento, então não precisam)
const E_GASTO = /compra|pagamento|\bpag(ou|o|a)\b|pix (enviado|realizado|feito)|enviou|enviad[oa]|transferiu|transferencia (enviada|realizada|feita)|debit|aprovad|saque|sacou/;

const VALOR = /R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{2}))?/;

export const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const baixo = (s: string) => semAcento(s).toLowerCase();

export function sourceOf(app: string, texto: string): string {
  for (const [re, nome] of APPS) if (re.test(app)) return nome;
  for (const [re, nome] of APPS) if (re.test(texto)) return nome;
  return "";
}

function valor(s: string): number | null {
  const m = s.match(VALOR);
  if (!m) return null;
  const v = Number(m[1].replace(/\./g, "") + "." + (m[2] || "00"));
  return v > 0 ? v : null;
}

// "PADARIA PAO QUENTE LTDA" → "Padaria Pao Quente"
export function limpaLoja(s: string): string {
  let t = s.replace(/\s+/g, " ").replace(/^[\s:\-–—"'“”*]+|[\s:\-–—"'“”*.,;!]+$/g, "");
  t = t.replace(/\s+(ltda|eireli|s\/?a|me|epp)\.?$/i, "");
  if (t.length > 60) t = t.slice(0, 60).trim();
  if (t && t === t.toUpperCase() && /[A-Z]/.test(t)) t = t.toLowerCase().replace(/(^|[\s\-\/(])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  return t;
}

const FIM_LOJA = "(?=\\s+(?:para o cart|no cart|com o cart|com cart|com (?:seu |o )?(?:visa|master|elo|amex|hipercard)|no (?:credito|debito)|em \\d{1,2}\\/|dia \\d|as \\d|às \\d|via\\b|valor\\b|\\()|\\s+-\\s|[,;!\\n•]|\\.(?:\\s|$)|$)";
const RE_PARA = new RegExp("(?:pagou|enviou|enviad[oa]|transferiu|pix(?: de)?|pagamento(?: de)?)\\s+(?:um pix |uma transferencia )?(?:de\\s+)?R\\$\\s*[\\d.,]+\\s+(?:para|a|ao|à|pra)\\s+(.+?)" + FIM_LOJA, "i");
const RE_PARA2 = new RegExp("\\b(?:para|pra)\\s+(?!o cart|seu|sua|você|voce|o seu)(.+?)" + FIM_LOJA, "i");
const RE_EM = new RegExp("\\b(?:em|no estabelecimento|na loja|no comercio|no comércio|estabelecimento:|local:|loja:)\\s+(?!\\d{1,2}\\/)(?!seu\\b|sua\\b|cart|conta\\b|credito|crédito|debito|débito|\\d+x\\b|R\\$)(.+?)" + FIM_LOJA, "i");

const GENERICO = /^(compra|compras|pagamento|pagamentos|pix|transferencia|transacao|aviso|notificacao|cartao|conta|nubank|itau|bradesco|santander|inter|c6|c6 bank|picpay|mercado pago|google wallet|google pay|samsung wallet|samsung pay|carteira|wallet)\b/;
const pareceLoja = (s: string) => {
  const b = baixo(s).trim();
  return !!b && /[a-z]/.test(b) && !/r\$|\bfinal\b|\bcartao\b|^\d|aprovad|realizad|^voce\b/.test(b) && !GENERICO.test(b);
};

function lojaDe(title: string, text: string, source: string): string {
  const s = text.replace(/\s+/g, " ");
  for (const re of [RE_PARA, RE_EM, RE_PARA2]) {
    const m = s.match(re);
    if (m && pareceLoja(m[1])) return limpaLoja(m[1]);
  }
  // Google Wallet e parecidos: o título é a loja ("Padaria X" / "R$ 23,40 com Visa •••• 1234")
  if (pareceLoja(title) && (WALLETS.has(source) || !VALOR.test(title))) {
    const t = title.replace(VALOR, "").trim();
    if (pareceLoja(t) && !E_GASTO.test(baixo(t))) return limpaLoja(t);
  }
  // Bradesco e outros: "Compra aprovada: Cartão final 1234, R$ 35,00, 02/12 14:30, LOJA X."
  const partes = s.split(/[,;\n•|]/).map((p) => p.trim()).filter(Boolean);
  for (let i = partes.length - 1; i > 0; i--) {
    const p = partes[i].replace(/\.$/, "");
    if (pareceLoja(p) && !/\d{1,2}\/\d{1,2}|\d{1,2}:\d{2}/.test(p) && !E_GASTO.test(baixo(p))) return limpaLoja(p);
  }
  return "";
}

export function parseNotification(n: Notificacao): Gasto | Ignorado {
  const title = String(n.title || "").trim(), text = String(n.text || "").trim(), app = String(n.app || "");
  const tudo = title + "\n" + text, b = baixo(tudo);
  const source = sourceOf(app, tudo);
  const amount = valor(text) ?? valor(title);
  if (amount == null) return { ignored: "sem valor em R$", source };
  for (const [re, motivo] of NAO_E_GASTO) if (re.test(b)) return { ignored: motivo, source };
  if (!WALLETS.has(source) && !E_GASTO.test(b)) return { ignored: "não parece um gasto", source };
  return { amount, merchant: lojaDe(title, text, source), source };
}
