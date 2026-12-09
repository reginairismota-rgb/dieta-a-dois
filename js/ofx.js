/* A Dois · Leitor de extrato e fatura em OFX (o arquivo que o banco exporta: Nubank, Itaú, Inter…).
   Só lê o arquivo e escolhe o que é gasto; quem grava é o financas.js, pela função fin_import do importar_ofx.sql,
   e os gastos vão para a caixa de revisão ("Gastos detectados").
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
/* o cabeçalho do OFX diz a codificação, mas nem sempre acerta (a fatura do Nubank diz CHARSET:1252 e vem em UTF-8):
   tenta UTF-8 e, se não for, lê como Windows-1252 */
function ofxDecode(buf){
  try{return new TextDecoder("utf-8",{fatal:true}).decode(buf);}catch(e){return new TextDecoder("windows-1252").decode(buf);}}
const ofxEnt=s=>s.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&");
/* SGML: <TAG>valor sem fechar; no OFX 2 (XML) vem fechado, e o valor também para no "<" */
const ofxTag=(s,t)=>{const m=new RegExp("<"+t+">([^<\\r\\n]*)","i").exec(s);return m?ofxEnt(m[1].trim()):"";};
const ofxDay=s=>/^\d{8}/.test(s)?s.slice(0,4)+"-"+s.slice(4,6)+"-"+s.slice(6,8):"";
const OFX_BANKS=[[/^nu\b|nubank/i,"Nubank"],[/ita[uú]/i,"Itaú"],[/bradesco/i,"Bradesco"],[/santander/i,"Santander"],[/inter\b|intermedium/i,"Inter"],
  [/\bc6\b/i,"C6"],[/caixa/i,"Caixa"],[/banco do brasil/i,"Banco do Brasil"],[/picpay/i,"PicPay"],[/mercado ?pago/i,"Mercado Pago"],[/sicoob/i,"Sicoob"],[/sicredi/i,"Sicredi"]];
function ofxBank(org,fid){const s=org||"";for(const [re,n] of OFX_BANKS)if(re.test(s))return n;
  if(fid==="260")return "Nubank";if(fid==="341")return "Itaú";if(fid==="237")return "Bradesco";if(fid==="77")return "Inter";
  const w=s.split(/\s+/)[0]||"";return w?w[0].toUpperCase()+w.slice(1).toLowerCase():"";}
function ofxParse(text){
  if(!/<OFX>/i.test(text))return null;
  const kind=/<CREDITCARDMSGSRSV1>|<CCSTMTRS>/i.test(text)?"cartao":"conta";
  const trns=text.split(/<STMTTRN>/i).slice(1).map(c=>c.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0]).map(c=>({
    type:ofxTag(c,"TRNTYPE").toUpperCase(),date:ofxDay(ofxTag(c,"DTPOSTED")),amount:parseFloat(ofxTag(c,"TRNAMT").replace(",",".")),
    fitid:ofxTag(c,"FITID"),memo:(ofxTag(c,"MEMO")||ofxTag(c,"NAME")).replace(/\s+/g," ")}))
    .filter(t=>t.date&&isFinite(t.amount)&&t.amount!==0);
  return {kind,bank:ofxBank(ofxTag(text,"ORG"),ofxTag(text,"FID")),start:ofxDay(ofxTag(text,"DTSTART")),end:ofxDay(ofxTag(text,"DTEND")),trns};}
const ofxKey=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g," ").trim();
/* não é gasto: dinheiro que só muda de lugar (fatura paga pela conta, limite virando saldo, caixinha, aplicação) */
const OFX_SKIP={
  cartao:/^pagamento recebido|limite convertido|^estorno|^credito de|^ajuste/,
  conta:/pagamento (de |da )?fatura|fatura do cartao|aplicacao|resgate|dinheiro guardado|guardado na|caixinha|mesma titularidade|entre contas|limite convertido|^estorno/};
/* "Compra no débito - LOJA", "Transferência enviada pelo Pix - FULANO - CPF - BANCO": fica o nome do meio */
function ofxMerchant(memo,kind){const m=memo.trim();if(kind==="cartao")return m.slice(0,80);
  const p=m.split(/\s+-\s+/);return (p.length>1?p[1]:m).trim().slice(0,80);}
/* {itens, ignorados}: cada item é um gasto para a caixa de revisão; o estorno some com a compra que ele desfaz */
function ofxGastos(o){
  const src=(o.kind==="cartao"?"Fatura ":"Extrato ")+(o.bank||"").trim();
  const deb=o.trns.filter(t=>t.amount<0),gone=new Set();let ign=0;
  for(const t of o.trns){if(t.amount>0){ign++;
    const m=/^estorno\s*-\s*(.+)$/i.exec(t.memo);if(!m)continue;
    const k=ofxKey(m[1]),d=deb.find(x=>!gone.has(x)&&Math.abs(-x.amount-t.amount)<.005&&ofxKey(x.memo)===k);
    if(d)gone.add(d);}}
  const itens=[];
  for(const t of deb){
    if(gone.has(t)){ign++;continue;}
    if(OFX_SKIP[o.kind].test(ofxKey(t.memo))){ign++;continue;}
    const amount=Math.round(-t.amount*100)/100;
    itens.push({ext_id:(t.fitid+"|"+amount.toFixed(2)+"|"+t.memo).slice(0,250),date:t.date,amount,merchant:ofxMerchant(t.memo,o.kind),source:src.trim(),raw:t.memo.slice(0,500)});}
  return {itens,ignorados:ign,total:Math.round(itens.reduce((s,x)=>s+x.amount,0)*100)/100};}
if(typeof module!=="undefined"&&module.exports)module.exports={ofxDecode,ofxParse,ofxGastos};
