/* Testa o leitor de notificações dos bancos e carteiras (supabase/functions/gasto/parse.ts).
   Os textos são aproximados: cada banco muda o formato de tempos em tempos. Ao ver um aviso real que não foi
   reconhecido, acrescente-o aqui e ajuste o parse.ts. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNotification } from "../supabase/functions/gasto/parse.ts";

const GASTOS = [
  // [app, título, texto, valor, loja, origem]
  ["com.nu.production", "Compra aprovada", "Compra de R$ 45,90 APROVADA em PADARIA PAO QUENTE para o cartão com final 1234.", 45.9, "Padaria Pao Quente", "Nubank"],
  ["com.nu.production", "Compra no débito aprovada", "Compra de R$ 1.234,56 aprovada em Magazine Luiza.", 1234.56, "Magazine Luiza", "Nubank"],
  ["com.nu.production", "Transferência enviada", "Você enviou R$ 50,00 para FULANO DE TAL.", 50, "Fulano De Tal", "Nubank"],
  ["com.itau", "Itaú", "Compra aprovada no cartão final 1234 de R$ 89,90 em 02/12 às 14:32, em SUPERMERCADO DIA. Limite disponível R$ 2.000,00", 89.9, "Supermercado Dia", "Itaú"],
  ["com.bradesco", "Bradesco Cartões", "Compra aprovada: Cartão final 1234, R$ 35,00, 02/12 14:30, LOJA DO ZE.", 35, "Loja Do Ze", "Bradesco"],
  ["com.santander.app", "Santander", "Santander: compra aprovada no cartão final 1234, valor R$ 120,00, em DROGASIL, 02/12 às 10:15.", 120, "Drogasil", "Santander"],
  ["br.com.intermedium", "Compra aprovada", "Compra de R$ 25,50 aprovada no cartão final 1234 em IFOOD.", 25.5, "Ifood", "Inter"],
  ["com.c6bank.app", "Compra aprovada", "Compra aprovada no seu cartão C6 final 1234: R$ 60,00 em POSTO SHELL.", 60, "Posto Shell", "C6"],
  ["com.picpay", "Pagamento realizado", "Você pagou R$ 30,00 para Restaurante Sabor.", 30, "Restaurante Sabor", "PicPay"],
  ["com.mercadopago.wallet", "Pagamento aprovado", "Você pagou R$ 15,00 a LANCHONETE BOM.", 15, "Lanchonete Bom", "Mercado Pago"],
  ["com.google.android.apps.walletnfcrel", "Padaria Central", "R$ 23,40 com Visa •••• 1234", 23.4, "Padaria Central", "Google Wallet"],
  ["com.samsung.android.spay", "Samsung Wallet", "Pagamento de R$ 18,00 em CAFE DA ESQUINA", 18, "Cafe Da Esquina", "Samsung Wallet"],
  ["br.com.exemplo.banco", "Pix enviado", "Pix de R$ 200,00 enviado para Maria Souza", 200, "Maria Souza", ""],
  ["", "Compra aprovada", "Compra no valor de R$ 9,99 aprovada", 9.99, "", ""],
];

for (const [app, title, text, amount, merchant, source] of GASTOS) {
  test(`gasto: ${source || "genérico"} · ${text.slice(0, 40)}`, () => {
    assert.deepEqual(parseNotification({ app, title, text }), { amount, merchant, source });
  });
}

const IGNORADOS = [
  ["com.nu.production", "Transferência recebida", "Você recebeu uma transferência de R$ 100,00 de FULANO."],
  ["com.nu.production", "Pix recebido", "Chegou um Pix de R$ 80,00 de Maria."],
  ["com.itau", "Estorno", "Estorno de R$ 45,90 da compra em PADARIA X."],
  ["com.nu.production", "Fatura fechada", "Sua fatura fechou em R$ 1.500,00. Vencimento 10/12."],
  ["com.c6bank.app", "Compra negada", "Compra de R$ 300,00 não aprovada em LOJA X: saldo insuficiente."],
  ["com.picpay", "Cashback", "Você ganhou R$ 2,00 de cashback."],
  ["com.nu.production", "Nubank", "Seu dinheiro rendeu R$ 3,21 este mês."],
  ["com.nu.production", "Pix agendado", "Pix de R$ 50,00 agendado para 05/12."],
  ["com.whatsapp", "Ana", "me passa os R$ 20,00 do almoço"],
  ["com.nu.production", "Nubank", "Seu cartão chegou! Desbloqueie pelo app."],
];

for (const [app, title, text] of IGNORADOS) {
  test(`ignora: ${title}`, () => {
    const r = parseNotification({ app, title, text });
    assert.ok("ignored" in r, JSON.stringify(r));
  });
}
