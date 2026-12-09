/* Testa o leitor de extrato e fatura em OFX (js/ofx.js), com arquivos no formato do Nubank e dados inventados. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { ofxDecode, ofxParse, ofxGastos } = createRequire(import.meta.url)("../js/ofx.js");

const HEAD = (charset) => `OFXHEADER:100\nDATA:OFXSGML\nVERSION:102\nSECURITY:NONE\nENCODING:${charset === "1252" ? "USASCII" : "UTF-8"}\nCHARSET:${charset}\nCOMPRESSION:NONE\nOLDFILEUID:NONE\nNEWFILEUID:NONE\n`;
const trn = (type, date, amt, id, memo) => `<STMTTRN>\n<TRNTYPE>${type}</TRNTYPE>\n<DTPOSTED>${date}000000[-3:BRT]</DTPOSTED>\n<TRNAMT>${amt}</TRNAMT>\n<FITID>${id}</FITID>\n<MEMO>${memo}</MEMO>\n</STMTTRN>`;
const SIGNON = `<SIGNONMSGSRSV1><SONRS><STATUS><CODE>0</CODE></STATUS><FI>\n<ORG>NU PAGAMENTOS S.A.</ORG>\n<FID>260</FID>\n</FI></SONRS></SIGNONMSGSRSV1>`;

const EXTRATO = HEAD("NONE") + `<OFX>\n${SIGNON}\n<BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL</CURDEF>
<BANKACCTFROM><BANKID>0260</BANKID><ACCTID>000-0</ACCTID><ACCTTYPE>CHECKING</ACCTTYPE></BANKACCTFROM>
<BANKTRANLIST>\n<DTSTART>20261201000000[-3:BRT]</DTSTART>\n<DTEND>20261207000000[-3:BRT]</DTEND>
${trn("DEBIT", "20261201", "-13.15", "e1", "Compra no débito - PADARIA DO BAIRRO")}
${trn("DEBIT", "20261201", "-298.15", "e2", "Pagamento de boleto efetuado - COMPANHIA DE LUZ")}
${trn("DEBIT", "20261205", "-50.00", "e3", "Compra no débito - FEIRA DA PRACA")}
${trn("CREDIT", "20261205", "50.00", "e4", "Estorno - Compra no débito - FEIRA DA PRACA")}
${trn("DEBIT", "20261205", "-50.00", "e5", "Compra no débito - FEIRA DA PRACA")}
${trn("DEBIT", "20261207", "-272.50", "e6", "Transferência enviada pelo Pix - MERCADO GRANDE - 00.000.000/0001-00 - BANCO X (0001) Agência: 1 Conta: 1-1")}
${trn("DEBIT", "20261207", "-900.00", "e7", "Pagamento de fatura")}
${trn("CREDIT", "20261207", "3000.00", "e8", "Transferência recebida pelo Pix - EMPRESA")}
</BANKTRANLIST><LEDGERBAL><BALAMT>1.00</BALAMT></LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1>\n</OFX>`;

const FATURA = HEAD("1252") + `<OFX>\n${SIGNON}\n<CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS><CURDEF>BRL</CURDEF><CCACCTFROM><ACCTID>x</ACCTID></CCACCTFROM>
<BANKTRANLIST>\n<DTSTART>20261110000000[-3:BRT]</DTSTART>\n<DTEND>20261210000000[-3:BRT]</DTEND>
${trn("DEBIT", "20261208", "-40.98", "c1", "Loja de Roupas - Parcela 1/2")}
${trn("DEBIT", "20261206", "-25.90", "c2", "Streaming.Com")}
${trn("CREDIT", "20261129", "2136.51", "c3", "Pagamento recebido")}
${trn("DEBIT", "20261117", "-622.71", "c4", "Limite convertido em saldo na sua conta do Nubank")}
${trn("DEBIT", "20261116", "-0.02", "c5", "IOF por fatura atrasada - Boleto no crédito - 4/12")}
${trn("DEBIT", "20261116", "-0.60", "c5", "Juros por fatura atrasada - Boleto no crédito - 4/12")}
${trn("DEBIT", "20261114", "-4.00", "c6", "IOF de compra internacional")}
${trn("DEBIT", "20261114", "-114.40", "c6", "Assinatura Internacional")}
</BANKTRANLIST></CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1>\n</OFX>`;

const buf = (s) => new TextEncoder().encode(s).buffer;

test("extrato: tudo que sai, menos a fatura do cartão; o estorno desfaz uma compra", () => {
  const o = ofxParse(ofxDecode(buf(EXTRATO)));
  assert.equal(o.kind, "conta");
  assert.equal(o.bank, "Nubank");
  assert.deepEqual([o.start, o.end], ["2026-12-01", "2026-12-07"]);
  const g = ofxGastos(o);
  assert.deepEqual(g.itens.map((x) => [x.date, x.amount, x.merchant]), [
    ["2026-12-01", 13.15, "PADARIA DO BAIRRO"],
    ["2026-12-01", 298.15, "COMPANHIA DE LUZ"],
    ["2026-12-05", 50, "FEIRA DA PRACA"],
    ["2026-12-07", 272.5, "MERCADO GRANDE"],
  ]);
  assert.equal(g.itens[0].source, "Extrato Nubank");
  assert.equal(g.total, 633.8);
  assert.equal(g.ignorados, 4); // estorno, compra estornada, fatura, Pix recebido
});

test("fatura: sem pagamentos nem limite convertido; FITID repetido vira chaves diferentes", () => {
  const o = ofxParse(ofxDecode(buf(FATURA)));
  assert.equal(o.kind, "cartao");
  const g = ofxGastos(o);
  assert.deepEqual(g.itens.map((x) => x.merchant), [
    "Loja de Roupas - Parcela 1/2", "Streaming.Com",
    "IOF por fatura atrasada - Boleto no crédito - 4/12", "Juros por fatura atrasada - Boleto no crédito - 4/12",
    "IOF de compra internacional", "Assinatura Internacional",
  ]);
  assert.equal(new Set(g.itens.map((x) => x.ext_id)).size, g.itens.length);
  assert.equal(g.itens[0].source, "Fatura Nubank");
  assert.equal(g.ignorados, 2);
});

test("lê o acento em Windows-1252 e em UTF-8, e recusa o que não é OFX", () => {
  const latin = "<OFX><CCSTMTRS><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261201<TRNAMT>-5.00<FITID>1<MEMO>P\xe3o de A\xe7\xfacar</STMTTRN></OFX>";
  const w1252 = Uint8Array.from(latin, (c) => c.charCodeAt(0));
  assert.equal(ofxGastos(ofxParse(ofxDecode(w1252.buffer))).itens[0].merchant, "Pão de Açúcar");
  assert.match(ofxDecode(buf("<OFX><MEMO>Crédito</MEMO></OFX>")), /Crédito/);
  assert.equal(ofxParse("data,valor\n2026-01-01,10"), null);
});
