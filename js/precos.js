/* A Dois · Histórico de preços da lista de compras (Dieta › Compras).
   Guarda o valor unitário de cada item com a data: um registro por item por dia, e o último do dia vale.
   Entra sozinho ao digitar o preço, ao marcar como comprado e ao adicionar um item com preço.
   Sem a tabela (historico_precos.sql ainda não rodado), fica só no celular e é enviado quando ela existir.
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
/* S.prices: [{item,name,price,date,person}]; item é o id na lista (o nome sem acentos) */
const histKey=()=>"dad-price-hist-"+(S.couple?S.couple.id:"single");
function localHist(){try{const a=JSON.parse(localStorage.getItem(histKey())||"[]");return Array.isArray(a)?a:[];}catch(e){return[];}}
function localHistSet(a){try{if(a.length)localStorage.setItem(histKey(),JSON.stringify(a));else localStorage.removeItem(histKey());}catch(e){}}
const samePrice=k=>x=>x.item===k.item&&x.date===k.date;
/* aplica uma gravação ou exclusão numa lista de preços */
function priceApply(list,o){const k=o.row||o.eq,out=list.filter(x=>!samePrice(k)(x));if(o.row)out.push(o.row);return out;}
async function priceWrite(o){
  if(S.pricesOk!==true){localHistSet(priceApply(localHist(),o));S.prices=priceApply(S.prices,o);sched();return true;}
  return omut({table:"shop_prices",loader:"prices",...(o.row?{op:"upsert",conflict:"item,date",row:o.row}:{op:"delete",eq:o.eq})},null,true);}
/* guarda o preço de hoje; sem preço (apagou o que digitou), tira o de hoje */
async function priceNote(item,name,price){
  const date=todayStr(),cur=S.prices.find(samePrice({item,date}));
  if(price==null)return cur?priceWrite({eq:{item,date}}):true;
  if(cur&&cur.price===price)return true;
  return priceWrite({row:{item,name,price,date,person:S.me}});}
/* a tabela passou a existir: envia o que estava só neste celular (o que já está no banco fica) */
async function priceMigrate(){const l=localHist();if(S.pricesOk!==true||!l.length)return;
  await q(S.sb.from("shop_prices").upsert(l,{onConflict:oc("item,date"),ignoreDuplicates:true}));localHistSet([]);await load("prices");}

/* do mais novo para o mais antigo, por item */
function pricesByItem(){const m=new Map();[...S.prices].sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0).forEach(x=>{if(!m.has(x.item))m.set(x.item,[]);m.get(x.item).push(x);});return m;}
const priceDay=d=>fmtDM(d)+(d.slice(0,4)===todayStr().slice(0,4)?"":"/"+d.slice(2,4));
function priceDiff(now,old){if(now==null||!old||now===old)return"";const p=Math.round(Math.abs(now-old)/old*100);return(now>old?"subiu ":"caiu ")+(p?p+"%":brl(Math.abs(now-old)));}
/* linha do item na lista: o último preço antes de hoje */
function priceLine(i,hist){const old=(hist||[]).find(x=>x.date<todayStr());if(!old)return"";const d=priceDiff(i.price,old.price);
  return `<button type="button" class="phist" data-act="prices" data-id="${esc(i.id)}" aria-label="Preços anteriores de ${esc(i.name)}">Antes: ${brl(old.price)} em ${priceDay(old.date)}${d?" · "+d:""}<span aria-hidden="true"> ›</span></button>`;}
function renderPrices(by){
  const l=[...by.values()].sort((a,b)=>a[0].name.localeCompare(b[0].name,"pt-BR"));
  $("#ph-list").innerHTML=(l.length?`<ul class="clean">${l.map(h=>`<li><button type="button" class="phrow" data-act="prices" data-id="${esc(h[0].item)}"><span class="grow">${esc(h[0].name)}<span class="muted small">${priceDay(h[0].date)} · ${h.length} ${h.length===1?"preço":"preços"}</span></span><b class="tnum">${brl(h[0].price)}</b></button></li>`).join("")}</ul>`
    :`<p class="muted small">Nada ainda. O valor unitário fica guardado aqui, com a data, quando você digita o preço ou marca o item como comprado.</p>`)
    +(S.pricesOk===false?`<p class="muted small">O histórico está só neste celular. Para os dois verem o mesmo, rode o historico_precos.sql no Supabase.</p>`:"");
  if(S.sheet==="sh-precos")renderPriceSheet(by.get(S.priceItem)||[]);}
function renderPriceSheet(h){
  if(h.length)$("#sh-precos-t").textContent=h[0].name;
  if(!h.length){$("#ph-body").innerHTML=`<p class="empty">Nenhum preço guardado.</p>`;return;}
  const v=h.map(x=>x.price),st=(t,n)=>`<div class="stat"><span class="muted small">${t}</span><b class="tnum">${brl(n)}</b></div>`;
  $("#ph-body").innerHTML=`<div class="stats phst">${st("Menor",Math.min(...v))}${st("Média",v.reduce((a,b)=>a+b,0)/v.length)}${st("Maior",Math.max(...v))}</div>
    <ul class="clean">${h.map((x,i)=>{const d=h[i+1]?priceDiff(x.price,h[i+1].price):"",who=x.person&&S.people[x.person]?S.people[x.person].name:"";
      return `<li><span class="grow">${priceDay(x.date)}<span class="muted small">${[who,d].filter(Boolean).map(esc).join(" · ")}</span></span><b class="tnum">${brl(x.price)}</b><button class="x" type="button" data-act="pricedel" data-date="${esc(x.date)}" aria-label="Apagar o preço de ${priceDay(x.date)}">×</button></li>`;}).join("")}</ul>`;}

Object.assign(ACT,{
  prices(b){S.priceItem=b.dataset.id;openSheet("sh-precos",true);renderPriceSheet(pricesByItem().get(S.priceItem)||[]);},
  async pricedel(b){const k={item:S.priceItem,date:b.dataset.date},row=S.prices.find(samePrice(k));if(!row)return;
    if(await priceWrite({eq:k}))toastUndo("Preço de "+priceDay(k.date)+" apagado.",()=>priceWrite({row}));}
});
