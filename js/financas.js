/* A Dois · Finanças do casal.
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
/* ---------- finanças do casal ---------- */
const BRL=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
const brl=n=>BRL.format(Math.round((n||0)*100)/100);
const money=v=>{let s=String(v==null?"":v).replace(/[R$\s]/g,"");if(!s)return null;if(s.includes(","))s=s.replace(/\./g,"").replace(",",".");else if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,"");const n=parseFloat(s);return isFinite(n)&&n>0?Math.round(n*100)/100:null;};
const r4=n=>Math.round(n*1e4)/1e4;
const sum=a=>a.reduce((t,x)=>t+(typeof x==="number"?x:x.amount),0);
const otherOf=p=>p==="a"?"b":"a";
const curMonth=()=>todayStr().slice(0,7);
function monthAdd(m,k){let y=+m.slice(0,4),mm=+m.slice(5,7)+k;while(mm>12){mm-=12;y++;}while(mm<1){mm+=12;y--;}return y+"-"+pad(mm);}
const fMonthName=m=>new Date(+m.slice(0,4),+m.slice(5,7)-1,1).toLocaleDateString("pt-BR",{month:"long",year:"numeric"});
const lastDay=m=>new Date(+m.slice(0,4),+m.slice(5,7),0).getDate();
const finMissing=e=>!!e&&(e.code==="42P01"||e.code==="PGRST205"||e.code==="PGRST200"||/does not exist|schema cache/i.test(e.message||""));

async function finLoad(){
  try{
    const [inc,cats,exp,setl,bills,pays,goals,moves]=await Promise.all([
      q(S.sb.from("fin_income").select("*").order("id")),
      q(S.sb.from("fin_categories").select("*").order("position").order("id")),
      qAll(()=>S.sb.from("fin_expenses").select("*").order("date").order("id")),
      q(S.sb.from("fin_settlements").select("*").order("date").order("id")),
      q(S.sb.from("fin_bills").select("*").order("due_day").order("id")),
      q(S.sb.from("fin_bill_payments").select("*")),
      q(S.sb.from("fin_goals").select("*").order("id")),
      q(S.sb.from("fin_goal_moves").select("*").order("date").order("id"))]);
    const F=S.fin;F.ok=true;
    F.income=inc.map(r=>({id:r.id,person:r.person,name:r.name,amount:Number(r.amount),active:r.active}));
    F.cats=cats.map(r=>({id:r.id,name:r.name,pos:r.position,limit:r.monthly_limit==null?null:Number(r.monthly_limit)}));
    F.exp=exp.map(r=>({id:r.id,date:r.date,desc:r.description,amount:Number(r.amount),cat:r.category_id,paid_by:r.paid_by,scope:r.scope,share_a:r.share_a==null?null:Number(r.share_a),bill:r.bill_id}));
    F.setl=setl.map(r=>({id:r.id,date:r.date,from:r.from_person,to:r.to_person,amount:Number(r.amount),note:r.note||""}));
    F.bills=bills.map(r=>({id:r.id,name:r.name,amount:Number(r.amount),day:r.due_day,cat:r.category_id,scope:r.scope,remind:r.remind_days,active:r.active,from:String(r.created_at||"2000-01").slice(0,7)}));
    F.pays=pays.map(r=>({id:r.id,bill:r.bill_id,month:r.month,exp:r.expense_id}));
    F.goals=goals.map(r=>({id:r.id,name:r.name,target:Number(r.target),deadline:r.deadline,archived:r.archived,scope:r.scope||"casal"}));

    F.moves=moves.map(r=>({id:r.id,goal:r.goal_id,person:r.person,date:r.date,amount:Number(r.amount)}));
  }catch(e){if(finMissing(e)){S.fin.ok=false;return;}throw e;}
  await Promise.all([inboxLoad(),incMonthsLoad(),goalScopeLoad()]);
}
/* metas.sql: sem a coluna scope, toda meta é do casal e não dá para escolher */
async function goalScopeLoad(){try{await q(S.sb.from("fin_goals").select("scope").limit(1));S.fin.goalScopeOk=true;}
  catch(e){if(!finMissing(e)&&e.code!=="42703"&&e.code!=="PGRST204")throw e;S.fin.goalScopeOk=false;}}
/* renda de cada mês (renda_por_mes.sql): sem a tabela, vale só o valor padrão */
async function incMonthsLoad(){const F=S.fin;
  try{const r=await q(S.sb.from("fin_income_months").select("*"));F.incm=r.map(x=>({id:x.id,inc:x.income_id,month:x.month,amount:Number(x.amount)}));F.incmOk=true;}
  catch(e){if(!finMissing(e))throw e;F.incm=[];F.incmOk=false;}
}
/* gastos detectados pelas notificações do banco (gastos_detectados.sql): sem as tabelas, segue sem eles */
async function inboxLoad(){const F=S.fin;
  try{const [ib,rl]=await Promise.all([
      q(S.sb.from("fin_inbox").select("*").eq("status","novo").order("detected_at").order("id")),
      q(S.sb.from("fin_merchant_rules").select("*"))]);
    F.inbox=ib.map(r=>({id:r.id,person:r.person,amount:Number(r.amount),merchant:r.merchant||"",source:r.source||"",at:r.detected_at}));
    F.rules=rl.map(r=>({id:r.id,key:r.merchant_key,cat:r.category_id,casal:r.casal!==false,share_a:r.share_a==null?null:Number(r.share_a)}));
    F.capOk=true;
  }catch(e){if(!finMissing(e))throw e;F.inbox=[];F.rules=[];F.capOk=false;}
}

/* cálculos */
const mkey=s=>norm(s||"").replace(/[^a-z0-9]+/g," ").trim();
function finRule(merchant){const k=mkey(merchant);return k?(S.fin.rules||[]).find(r=>r.key===k)||null:null;}
const ibDate=at=>{const d=new Date(at);return isNaN(d)?todayStr():d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());};
const ibWhen=at=>{const d=new Date(at);if(isNaN(d))return "";const s=ibDate(at);return (s===todayStr()?"hoje":fmtDM(s))+" às "+pad(d.getHours())+":"+pad(d.getMinutes());};
function myInbox(){return (S.fin.inbox||[]).filter(x=>x.person===S.sel);}
const pname=p=>S.people[p].name;
/* renda variável: o valor do mês, se tiver; senão o valor padrão */
const incMonth=(i,m)=>(S.fin.incm||[]).find(x=>x.inc===i.id&&x.month===m);
function incomeAmt(i,m){const o=incMonth(i,m);return o?o.amount:i.amount;}
function incomeOf(p,m=S.fin.month){return sum(S.fin.income.filter(i=>i.person===p&&i.active).map(i=>incomeAmt(i,m)));}
function propShareA(m=S.fin.month){const a=incomeOf("a",m),b=incomeOf("b",m);return a+b>0?a/(a+b):0.5;}
function shareOf(e,p){if(e.scope!=="casal")return e.scope===p?1:0;const sa=e.share_a==null?propShareA(e.date.slice(0,7)):e.share_a;return p==="a"?sa:1-sa;}
function visExp(){return S.fin.exp.filter(e=>e.scope==="casal"||e.scope===S.sel||e.paid_by===S.sel);}
/* gasto pessoal de um que o outro pagou: entra inteiro no acerto */
const paidForOther=e=>e.scope!=="casal"&&e.paid_by!==e.scope;
function catName(id){const c=S.fin.cats.find(x=>x.id===id);return c?c.name:"Sem categoria";}
/* positivo: o espaço b deve ao a; negativo: a deve ao b */
function balanceA(){
  let n=0;
  S.fin.exp.forEach(e=>{if(paidForOther(e)){n+=e.paid_by==="a"?e.amount:-e.amount;return;}if(e.scope!=="casal")return;n+=e.paid_by==="a"?e.amount*shareOf(e,"b"):-e.amount*shareOf(e,"a");});
  S.fin.setl.forEach(s=>{n+=s.from==="a"?s.amount:-s.amount;});
  return Math.round(n*100)/100;
}
function debt(){const n=balanceA();if(Math.abs(n)<0.01)return null;return n>0?{from:"b",to:"a",amount:n}:{from:"a",to:"b",amount:-n};}
/* contas fixas que valem no mês m (cadastradas até aquele mês) */
function monthBills(m){return visBills().filter(b=>b.from<=m);}
function monthSummary(m){
  const me=S.sel,ex=visExp().filter(e=>e.date.slice(0,7)===m);
  const casal=ex.filter(e=>e.scope==="casal"),mine=ex.filter(e=>e.scope===me);
  const casalTot=sum(casal),myPart=sum(casal.map(e=>e.amount*shareOf(e,me))),mineTot=sum(mine),inc=incomeOf(me,m);
  /* contas fixas ainda não pagas entram como previstas; as pagas já viraram gasto lançado */
  const fix=monthBills(m).filter(b=>!billPay(b,m)),fixCasal=fix.filter(b=>b.scope==="casal"),fixMine=fix.filter(b=>b.scope===me);
  const fixCasalTot=sum(fixCasal),fixMyPart=fixCasalTot*(me==="a"?propShareA(m):1-propShareA(m)),fixMineTot=sum(fixMine);
  const myTot=myPart+fixMyPart+mineTot+fixMineTot;
  /* categorias com limite (ex.: Mercado R$ 2.000): o que ainda falta gastar do limite já fica separado da sobra,
     dividido como os gastos do casal. Só no mês atual e nos próximos: mês encerrado não guarda mais nada. */
  const spent={};ex.forEach(e=>{if(e.scope!=="casal"&&e.scope!==me)return;spent[e.cat||0]=(spent[e.cat||0]||0)+e.amount;});
  fix.forEach(b=>{if(b.scope!=="casal"&&b.scope!==me)return;spent[b.cat||0]=(spent[b.cat||0]||0)+b.amount;});
  const myShare=me==="a"?propShareA(m):1-propShareA(m),resv=[];
  if(m>=curMonth())S.fin.cats.forEach(c=>{if(!c.limit)return;const r=c.limit-(spent[c.id]||0);if(r>0.004)resv.push({cat:c,rest:r});});
  const resvAll=sum(resv.map(r=>r.rest)),myResv=resvAll*myShare;
  const gl=visGoals().map(g=>({g,amt:goalTake(g,m,me)})).filter(x=>x.amt>0.004),myGoals=sum(gl.map(x=>x.amt));
  const casalGoals=sum(S.fin.goals.filter(g=>!g.archived&&g.scope==="casal").map(g=>goalTake(g,m,"a")+goalTake(g,m,"b")));
  return{gl,myGoals,casalGoals,ex,casal,mine,casalTot,myPart,mineTot,inc,incAll:incomeOf("a",m)+incomeOf("b",m),fix,fixCasalTot,fixMyPart,fixMineTot,myTot,spent,resv,resvAll,myResv,myLeft:inc-myTot-myResv-myGoals};
}
function varTxt(cur,prev){if(!prev)return "";const v=Math.round((cur-prev)/prev*100);if(!v)return `<span class="muted small">igual ao mês anterior</span>`;return `<span class="small ${v>0?"late":"good"}" title="Mês anterior: ${esc(brl(prev))}">${v>0?"▲":"▼"} ${Math.abs(v)}% vs mês anterior</span>`;}
function visBills(){return S.fin.bills.filter(b=>b.active&&(b.scope==="casal"||b.scope===S.sel));}
function billDue(b,m){return m+"-"+pad(Math.min(b.day,lastDay(m)));}
function billPay(b,m){return S.fin.pays.find(p=>p.bill===b.id&&p.month===m);}
function billStatus(b,m){
  if(billPay(b,m))return{cls:"good",txt:"paga",paid:true};
  const d=dayNum(billDue(b,m))-dayNum(todayStr());
  if(d<0)return{cls:"bad",txt:"atrasada "+(-d)+(d===-1?" dia":" dias"),late:true,d};
  if(d===0)return{cls:"late",txt:"vence hoje",d};
  return{cls:d<=b.remind?"late":"muted",txt:"vence em "+d+(d===1?" dia":" dias"),d};
}
function goalSaved(g,p){return sum(S.fin.moves.filter(x=>x.goal===g.id&&(!p||x.person===p)));}
/* metas com prazo: quanto guardar no mês m = o que faltava no começo do mês ÷ meses de m até o mês do prazo (inclusive) */
const monthDiff=(a,b)=>(+b.slice(0,4)-+a.slice(0,4))*12+(+b.slice(5,7)-+a.slice(5,7));
function visGoals(){return S.fin.goals.filter(g=>!g.archived&&(g.scope==="casal"||g.scope===S.sel));}
function goalSavedIn(g,m,p){return sum(S.fin.moves.filter(x=>x.goal===g.id&&x.date.slice(0,7)===m&&(!p||x.person===p)));}
function goalMonths(g,m){return g.deadline?monthDiff(m,g.deadline.slice(0,7))+1:0;}
function goalPlan(g,m){const n=goalMonths(g,m);if(n<1)return 0;
  const rest=g.target-sum(S.fin.moves.filter(x=>x.goal===g.id&&x.date.slice(0,7)<m));return rest>0.004?rest/n:0;}
/* parte de cada um: meta do casal, proporcional à renda do mês; meta de uma pessoa, só dela */
function goalPart(g,m,p){if(g.scope!=="casal")return g.scope===p?1:0;return p==="a"?propShareA(m):1-propShareA(m);}
/* o que a meta tira da sobra de p no mês: o combinado do mês (mês atual e próximos) ou o que já guardou, o que for maior */
function goalTake(g,m,p){const plan=m>=curMonth()?goalPlan(g,m)*goalPart(g,m,p):0;return Math.max(plan,goalSavedIn(g,m,p),0);}

/* telas */
function finNeedHTML(){return `<h2>Falta preparar o banco</h2><p class="muted small">Rode o <b>financas.sql</b> no Supabase e recarregue o app.</p>`;}
function fillSelect(el,opts,keep){const sig=JSON.stringify(opts);if(el.dataset.sig===sig)return;const cur=el.value;el.innerHTML=opts.map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join("");el.dataset.sig=sig;if(keep!==false&&opts.some(o=>String(o[0])===cur))el.value=cur;}
function monthNav(){const m=S.fin.month;return `<div class="mnav"><button class="btn ghost sm" type="button" data-act="fmonth" data-k="-1" aria-label="Mês anterior">‹</button><h2 class="cap">${esc(fMonthName(m))}</h2><button class="btn ghost sm" type="button" data-act="fmonth" data-k="1" aria-label="Próximo mês">›</button></div>${m!==curMonth()?`<button class="btn ghost sm" type="button" data-act="fmonth" data-k="0" style="align-self:flex-start">Voltar para este mês</button>`:""}`;}
function shareOpts(){const d=$("#ff-date"),sa=propShareA(d&&/^\d{4}-\d{2}/.test(d.value)?d.value.slice(0,7):S.fin.month),a=Math.round(sa*100);return[["prop","Proporcional à renda ("+pname("a")+" "+a+"%, "+pname("b")+" "+(100-a)+"%)"],["50","Meio a meio"],["a","Só "+pname("a")+" (100%)"],["b","Só "+pname("b")+" (100%)"],["pct","Outra divisão…"]];}

function renderFin(){
  const F=S.fin;
  document.querySelectorAll(".fin-need").forEach(el=>{el.hidden=F.ok;if(!F.ok)el.innerHTML=finNeedHTML();});
  ["fgastos","forc","fcontas","fmetas"].forEach(t=>{[...$("#tab-"+t).children].forEach(el=>{if(!el.classList.contains("fin-need"))el.hidden=!F.ok;});});
  renderHojeFin();
  if(!F.ok)return;
  const me=S.sel,m=F.month,sm=monthSummary(m),prev=monthSummary(monthAdd(m,-1));
  const catOpts=[["","Sem categoria"]].concat(F.cats.map(c=>[c.id,c.name]));
  const catOptsNew=catOpts.concat([["__new","+ Nova categoria…"]]);fillSelect($("#ff-cat"),catOptsNew);fillSelect($("#fbf-cat"),catOptsNew);
  fillSelect($("#ff-paid"),[["a",pname("a")],["b",pname("b")]]);
  if(!$("#ff-paid").dataset.set){$("#ff-paid").value=me;$("#ff-paid").dataset.set="1";}
  fillSelect($("#ff-share"),shareOpts());
  {const o=$("#ff-scope-other");if(o)o.textContent="De "+pname(otherOf(me))+" (eu paguei)";}
  if(!$("#ff-date").value)$("#ff-date").value=todayStr();
  $("#ff-paid-l").hidden=$("#ff-scope").value!=="casal";$("#ff-split").hidden=$("#ff-scope").value!=="casal";
  $("#ff-pct-l").hidden=$("#ff-share").value!=="pct";$("#ff-pct-t").textContent="Parte de "+pname("a")+" (%)";

  /* Gastos */
  setHTML($("#fg-top"),"fgtop",monthNav()+`<div class="tiles">
    <div class="tile"><span class="muted small">Gastos do casal</span><b class="tnum">${brl(sm.casalTot)}</b>${varTxt(sm.casalTot,prev.casalTot)}</div>
    <div class="tile hl"><span class="muted small">Sua parte + só seus</span><b class="tnum">${brl(sm.myPart+sm.mineTot)}</b>${varTxt(sm.myPart+sm.mineTot,prev.myPart+prev.mineTot)}</div></div>`);
  const ib=myInbox(),ibEl=$("#fg-inbox");ibEl.hidden=!ib.length&&!F.capOk;
  setHTML(ibEl,"fginbox",(!ib.length?`<h2>Gastos detectados</h2><p class="muted small">Os gastos que chegam pelas notificações do banco ou por um extrato importado aparecem aqui para você lançar.</p>`:`<div class="row spread"><h2>Gastos detectados</h2><span class="badge">${ib.length}</span></div><ul class="clean">${ib.map(x=>{const r=finRule(x.merchant),sug=r?" · "+esc(catName(r.cat))+" · "+(r.casal?"do casal":"só seu"):"";
    return `<li class="ibx"><span class="grow" style="display:flex;flex-direction:column"><b style="font-weight:500">${esc(x.merchant||"Loja não identificada")}</b><span class="muted small">${esc([x.source,ibWhen(x.at)].filter(Boolean).join(" · "))}${sug}</span></span><span class="tnum" style="white-space:nowrap"><b>${brl(x.amount)}</b></span>
      <span class="acts"><button class="x" type="button" data-act="fibdel" data-id="${x.id}" aria-label="Descartar ${esc(x.merchant||"gasto")}">×</button>${r?`<button class="btn ghost sm" type="button" data-act="fibedit" data-id="${x.id}">Mudar</button>`:""}<button class="btn sm" type="button" data-act="fibok" data-id="${x.id}">${r?"Lançar como sugerido":"Lançar"}</button></span></li>`;}).join("")}</ul>`)+ofxHTML());
  const d=debt(),ls=F.setl.slice(-4).reverse();
  setHTML($("#fg-acerto"),"fgacerto",`<h2>Acerto do casal</h2>`+(d?`<p><b class="${d.from===me?"late":"good"}">${esc(pname(d.from))} deve ${brl(d.amount)} para ${esc(pname(d.to))}.</b></p>
    <form class="f" id="fsf"><label>Valor do acerto (R$)<input type="text" id="fs-amt" inputmode="decimal" value="${esc(String(d.amount.toFixed(2)).replace(".",","))}" autocomplete="off"></label><button class="btn" type="submit">Registrar que ${esc(pname(d.from))} pagou</button></form>`
    :`<p class="good">Tudo acertado entre vocês.</p>`)+
    (ls.length?`<details><summary>Últimos acertos</summary><ul class="clean">${ls.map(s=>`<li><span class="small"><span class="tnum">${fmtDM(s.date)}</span> · ${esc(pname(s.from))} pagou ${brl(s.amount)} para ${esc(pname(s.to))}</span><button class="x" type="button" data-act="fdelsetl" data-id="${s.id}" aria-label="Apagar acerto">×</button></li>`).join("")}</ul></details>`:""));
  const byDay={};sm.ex.slice().sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:b.id-a.id).forEach(e=>{(byDay[e.date]=byDay[e.date]||[]).push(e);});
  const expRow=e=>{const who=e.scope==="casal"?`pago por ${esc(pname(e.paid_by))} · sua parte ${brl(e.amount*shareOf(e,me))}`
      :e.scope!==me?`<span class="badge">de ${esc(pname(e.scope))}</span> você pagou, entra no acerto`
      :e.paid_by!==me?`<span class="badge">só seu</span> pago por ${esc(pname(e.paid_by))}, entra no acerto`:`<span class="badge">só seu</span>`;
    return `<li><span class="grow" style="display:flex;flex-direction:column"><b style="font-weight:500">${esc(e.desc)}</b><span class="muted small">${esc(catName(e.cat))} · ${who}</span></span><span class="tnum" style="white-space:nowrap">${brl(e.amount)}</span><button class="x${armCls("e"+e.id)}" type="button" data-act="fdelexp" data-id="${e.id}" aria-label="Apagar ${esc(e.desc)}">${armTxt("e"+e.id,"×",1)}</button></li>`;};
  setHTML($("#fg-list"),"fglist",`<div class="row spread"><h2>Lançamentos</h2><span class="muted small">${sm.ex.length} no mês</span></div>`+(sm.ex.length?Object.keys(byDay).map(k=>`<div class="grp"><h3 class="cap">${esc(new Date(k+"T12:00").toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"short"}))}</h3><ul class="clean">${byDay[k].map(expRow).join("")}</ul></div>`).join(""):emptyBox("money","Nenhum gasto neste mês","Lance o primeiro e acompanhe para onde vai o dinheiro.",emptyBtn("sheet",'data-id="sh-gasto"',"Lançar gasto"))));

  /* Orçamento */
  const left=sm.myLeft;
  setHTML($("#fo-top"),"fotop",monthNav()+`<div class="tiles">
    <div class="tile"><span class="muted small">Sua renda</span><b class="tnum">${brl(sm.inc)}</b></div>
    <div class="tile hl"><span class="muted small">Sua sobra</span><b class="tnum ${left<0?"late":""}">${brl(left)}</b>${sm.inc?`<span class="muted small">${Math.round((sm.myTot+sm.myResv+sm.myGoals)/sm.inc*100)}% comprometido</span>`:""}${sm.myResv>0.004?`<span class="muted small">já sem ${brl(sm.myResv)} separados para ${esc(sm.resv.map(r=>r.cat.name).join(", "))}</span>`:""}${sm.myGoals>0.004?`<span class="muted small">já sem ${brl(sm.myGoals)} para guardar em ${esc(sm.gl.map(x=>x.g.name).join(", "))}</span>`:""}</div>
    <div class="tile"><span class="muted small">Sua parte no casal</span><b class="tnum">${brl(sm.myPart+sm.fixMyPart)}</b>${sm.fixMyPart>0.004?`<span class="muted small">inclui ${brl(sm.fixMyPart)} de contas a pagar</span>`:""}</div>
    <div class="tile"><span class="muted small">Gastos só seus</span><b class="tnum">${brl(sm.mineTot+sm.fixMineTot)}</b>${sm.fixMineTot>0.004?`<span class="muted small">inclui ${brl(sm.fixMineTot)} de contas a pagar</span>`:""}</div></div>
    <details class="fexpl"><summary>Como a sobra é calculada</summary><p class="muted small">Renda do casal ${brl(sm.incAll)} · gastos do casal ${brl(sm.casalTot+sm.fixCasalTot)} · sobra do casal ${brl(sm.incAll-sm.casalTot-sm.fixCasalTot-sm.resvAll-sm.casalGoals)} (sem contar os gastos só de cada um). As contas fixas ainda não pagas já entram nas contas como previstas${sm.resvAll>0.004?`, e o que ainda falta gastar dos limites (${brl(sm.resvAll)}) já fica separado`:""}${sm.casalGoals>0.004?`. O que guardar nas metas do casal no mês (${brl(sm.casalGoals)}) também já sai`:""}.</p></details>`);
  const fixAll=monthBills(m).slice().sort((a,b)=>a.day-b.day);
  const fixRow=b=>{const pay=billPay(b,m),pe=pay&&F.exp.find(e=>e.id===pay.exp),v=pe?pe.amount:b.amount,part=b.scope==="casal"?(pe?v*shareOf(pe,me):v*(me==="a"?propShareA():1-propShareA())):v;
    return `<li><span class="grow" style="display:flex;flex-direction:column"><b style="font-weight:500">${esc(b.name)} ${b.scope==="casal"?"":'<span class="badge">só seu</span>'}</b><span class="muted small">dia ${b.day} · ${esc(catName(b.cat))} · <span class="${pay?"good":"late"}">${pay?"paga":"a pagar"}</span>${b.scope==="casal"?" · sua parte "+brl(part):""}</span></span><span class="tnum" style="white-space:nowrap">${brl(v)}</span></li>`;};
  const fixTot=sum(fixAll.map(b=>{const pay=billPay(b,m),pe=pay&&F.exp.find(e=>e.id===pay.exp);return pe?pe.amount:b.amount;}));
  setHTML($("#fo-fix"),"fofix",`<div class="row spread"><h2>Gastos fixos do mês</h2><span class="tnum"><b>${brl(fixTot)}</b></span></div>`+(fixAll.length?`<ul class="clean">${fixAll.map(fixRow).join("")}</ul>`:`<p class="empty">Nenhuma conta fixa. Cadastre aluguel, luz, internet etc. na aba Contas.</p><div><button class="btn ghost sm" type="button" data-act="tab" data-tab="fcontas">Ir para Contas</button></div>`));
  const spent={},pend={},pspent={};
  sm.ex.forEach(e=>{if(e.scope!=="casal"&&e.scope!==me)return;spent[e.cat||0]=(spent[e.cat||0]||0)+e.amount;});
  sm.fix.forEach(b=>{if(b.scope!=="casal"&&b.scope!==me)return;spent[b.cat||0]=(spent[b.cat||0]||0)+b.amount;pend[b.cat||0]=(pend[b.cat||0]||0)+b.amount;});
  prev.ex.forEach(e=>{if(e.scope!=="casal"&&e.scope!==me)return;pspent[e.cat||0]=(pspent[e.cat||0]||0)+e.amount;});prev.fix.forEach(b=>{pspent[b.cat||0]=(pspent[b.cat||0]||0)+b.amount;});
  const catRow=c=>{const v=spent[c.id]||0,lim=c.limit,over=lim&&v>lim;
    return `<div class="macro"><div class="row" style="gap:8px"><span class="grow"><b>${esc(c.name)}</b> <span class="tnum">${brl(v)}</span>${lim?`<span class="muted small"> de ${brl(lim)}</span>`:""}${pend[c.id]?`<span class="muted small"> · ${brl(pend[c.id])} a pagar</span>`:""}</span>
      <input type="text" inputmode="decimal" style="width:110px;min-height:44px;padding:6px 10px" placeholder="Limite" value="${lim?esc(String(lim).replace(".",",")):""}" data-chg="flimit" data-id="${c.id}" aria-label="Limite de ${esc(c.name)}">
      <button class="x${armCls("c"+c.id)}" type="button" data-act="fdelcat" data-id="${c.id}" aria-label="Apagar categoria ${esc(c.name)}">${armTxt("c"+c.id,"×",1)}</button></div>
      ${lim?`<div class="bar${over?" over":""}"><span style="width:${Math.min(100,v/lim*100).toFixed(0)}%"></span></div>
      ${over?`<span class="small late">Passou ${brl(v-lim)} do limite</span>`:`<span class="small"><b class="good">Restam ${brl(lim-v)}</b></span> ${varTxt(v,pspent[c.id]||0)}`}`:""}</div>`;};
  const unc=spent[0]?`<p class="muted small">Sem categoria: ${brl(spent[0])}</p>`:"";
  setHTML($("#fo-cats"),"focats",F.cats.map(catRow).join("")+unc);
  setHTML($("#fo-inc"),"foinc",["a","b"].map(p=>{const list=F.income.filter(i=>i.person===p);
    return `<li style="flex-direction:column;align-items:stretch;gap:4px"><div class="row spread"><b><i class="dot-${p}" style="display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px"></i>${esc(pname(p))}</b><b class="tnum">${brl(incomeOf(p,m))}</b></div>
      ${p===me?list.map(i=>{const o=incMonth(i,m),v=incomeAmt(i,m);
        return `<div class="row spread small"><label class="sw"><input type="checkbox" data-chg="fincact" data-id="${i.id}" ${i.active?"checked":""}><span>${esc(i.name)}${F.incmOk?"":" · "+brl(i.amount)}</span></label><button class="x" type="button" data-act="fdelinc" data-id="${i.id}" aria-label="Apagar ${esc(i.name)}">×</button></div>
        ${F.incmOk&&i.active?`<div class="row" style="gap:8px;align-items:flex-end;flex-wrap:nowrap"><label class="grow small" style="display:flex;flex-direction:column;gap:2px;min-width:0"><span class="muted">Valor em ${esc(fMonthName(m).split(" ")[0])}${o?" · padrão "+brl(i.amount):""}</span><input type="text" inputmode="decimal" style="min-height:44px;padding:6px 10px" value="${esc(v.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}))}" data-chg="fincm" data-id="${i.id}" aria-label="${esc(i.name)} em ${esc(fMonthName(m))}"></label>${o?`<button class="btn ghost sm" type="button" data-act="fincmdef" data-id="${i.id}">Voltar ao padrão</button>`:""}</div>`:""}`;}).join("")||`<span class="muted small">Cadastre sua renda abaixo.</span>`:(list.length?"":`<span class="muted small">${esc(pname(p))} ainda não cadastrou a renda.</span>`)}</li>`;}).join(""));

  /* Contas */
  const bills=visBills();
  const billRow=b=>{const st=billStatus(b,m),pay=billPay(b,m),pe=pay&&F.exp.find(e=>e.id===pay.exp);
    return `<li style="flex-wrap:wrap"><span class="grow" style="display:flex;flex-direction:column"><b style="font-weight:500">${esc(b.name)} ${b.scope!=="casal"?'<span class="badge">só sua</span>':""}</b><span class="small"><span class="tnum muted">dia ${b.day} · ${brl(pe?pe.amount:b.amount)}</span> · <span class="${st.cls}">${esc(st.txt)}</span></span></span>
      ${st.paid?`<button class="btn ghost sm" type="button" data-act="funpay" data-id="${b.id}">${S.confirmDel==="u"+b.id?"Desfazer?":"Desfazer"}</button>`
      :`<input type="text" inputmode="decimal" style="width:100px;min-height:44px;padding:6px 10px" value="${esc(b.amount.toFixed(2).replace(".",","))}" data-billamt="${b.id}" aria-label="Valor pago de ${esc(b.name)}"><button class="btn sm" type="button" data-act="fpay" data-id="${b.id}">Paguei</button>`}
      <button class="x" type="button" data-act="fdelbill" data-id="${b.id}" aria-label="Apagar conta ${esc(b.name)}">×</button></li>`;};
  const open=bills.filter(b=>!billPay(b,m)),tot=sum(bills.map(b=>b.amount)),openTot=sum(open.map(b=>b.amount));
  setHTML($("#fc-list"),"fclist",monthNav()+`<div class="row spread"><h2>Contas do mês</h2><span class="muted small tnum">${bills.length-open.length} de ${bills.length} pagas</span></div>`+
    (bills.length?`<div class="prog"><div class="bar"><span style="width:${tot?((tot-openTot)/tot*100).toFixed(0):0}%"></span></div><span class="muted small tnum">Falta pagar ${brl(openTot)} de ${brl(tot)}</span></div><ul class="clean">${bills.slice().sort((a,b)=>a.day-b.day).map(billRow).join("")}</ul>${info("“Paguei” lança o gasto, dividido proporcionalmente quando a conta é do casal. Paga no cartão? Com os Gastos automáticos, a conta é marcada sozinha quando a compra chega com o nome dela (ex.: Netflix) e um valor parecido.")}`:emptyBox("bill","Nenhuma conta fixa","Aluguel, luz, internet… com aviso antes de vencer.",emptyBtn("sheet",'data-id="sh-conta"',"Nova conta"))));

  /* Metas */
  const goals=visGoals(),cm=curMonth(),dmy=d=>fmtDM(d)+"/"+d.slice(0,4);
  setHTML($("#fm-list"),"fmlist",goals.length?goals.map(g=>{const sv=goalSaved(g),pct=Math.max(0,Math.min(100,sv/g.target*100)),rest=Math.max(0,g.target-sv);
    let pace="";
    if(g.deadline&&rest>0){const n=goalMonths(g,cm),plan=goalPlan(g,cm);
      if(n<1)pace=`<p class="small late">O prazo (${dmy(g.deadline)}) já passou. Escolha uma data nova para o app recalcular.</p>`;
      else{const mine=plan*goalPart(g,cm,S.sel),done=goalSavedIn(g,cm,S.sel);
        const parts=g.scope==="casal"?` <span class="muted">(${esc(pname("a"))} ${brl(plan*goalPart(g,cm,"a"))} · ${esc(pname("b"))} ${brl(plan*goalPart(g,cm,"b"))}, pela renda)</span>`:"";
        pace=`<div class="goalplan"><p class="small"><b>Guardar por mês: ${brl(plan)}</b>${parts}</p>
          <p class="small muted">Até ${dmy(g.deadline)} · ${n===1?"último mês":n+" meses, contando este"}. Já sai da sua sobra no Orçamento.</p>
          ${mine>0.004?`<p class="small ${done>=mine-0.004?"good":""}">Você neste mês: ${brl(Math.max(0,done))} de ${brl(mine)}${done>=mine-0.004?" ✓":` · falta ${brl(mine-Math.max(0,done))}`}</p>`:""}</div>`;}}
    else if(!g.deadline&&rest>0)pace=`<p class="small muted">Escolha um prazo e o app calcula quanto guardar por mês.</p>`;
    const who=g.scope==="casal"?"Do casal":"Só de "+pname(g.scope);
    return `<div class="card"><div class="row spread"><h2>${esc(g.name)}</h2><button class="x${armCls("g"+g.id)}" type="button" data-act="fdelgoal" data-id="${g.id}" aria-label="Apagar meta ${esc(g.name)}">${armTxt("g"+g.id,"×",1)}</button></div>
      <div class="row spread"><b class="tnum" style="font-family:var(--font-display);font-size:24px">${brl(sv)}</b><span class="muted small tnum">de ${brl(g.target)} · ${pct.toFixed(0)}%</span></div>
      <div class="bar"><span style="width:${pct.toFixed(0)}%"></span></div>
      <p class="small muted">${g.scope==="casal"?`${esc(pname("a"))} ${brl(goalSaved(g,"a"))} · ${esc(pname("b"))} ${brl(goalSaved(g,"b"))}`:esc(who)}${rest>0?" · faltam "+brl(rest):" · meta alcançada!"}</p>
      ${pace}
      <div class="row" style="gap:8px"><input type="text" inputmode="decimal" placeholder="Valor (R$)" style="flex:1 1 120px" data-goalamt="${g.id}" aria-label="Valor para ${esc(g.name)}"><button class="btn sm" type="button" data-act="fgoal" data-id="${g.id}" data-s="1">Guardar</button><button class="btn ghost sm" type="button" data-act="fgoal" data-id="${g.id}" data-s="-1">Retirar</button></div>
      <details class="small"><summary>Prazo${F.goalScopeOk?" e de quem é":""}</summary><div class="row" style="gap:8px;margin-top:8px;align-items:flex-end">
        <label class="grow" style="display:flex;flex-direction:column;gap:2px">Prazo<input type="date" value="${esc(g.deadline||"")}" data-chg="fgoaldl" data-id="${g.id}" aria-label="Prazo de ${esc(g.name)}"></label>
        ${F.goalScopeOk?`<label class="grow" style="display:flex;flex-direction:column;gap:2px">De quem<select data-chg="fgoalsc" data-id="${g.id}" aria-label="De quem é ${esc(g.name)}">${goalScopeOpts(g.scope)}</select></label>`:""}</div></details></div>`;}).join(""):`<div class="card"><h2>Metas de economia</h2>${emptyBox("goal","Nenhuma meta ainda","Uma viagem, a reserva de emergência… guardem juntos.",emptyBtn("sheet",'data-id="sh-meta"',"Criar meta"))}</div>`);
  const fs=$("#fgf-scope");if(fs){fs.closest("label").hidden=!F.goalScopeOk;const v=fs.value;fs.innerHTML=goalScopeOpts(v==="me"?"me":"casal",true);}
}
/* opções de "de quem é a meta": juntos ou só da pessoa selecionada (ou a dona atual, se for meta de uma pessoa) */
function goalScopeOpts(cur,isNew){const own=isNew?S.sel:(cur==="casal"?S.sel:cur);
  return [["casal","Juntos (do casal)"],[isNew?"me":own,"Só "+(own===S.sel?"meu":"de "+pname(own))+" (separado)"]].map(([v,t])=>`<option value="${v}"${v===cur||(isNew&&v==="me"&&cur==="me")?" selected":""}>${esc(t)}</option>`).join("");}
function renderHojeFin(){
  const el=$("#hoje-fin");if(!el)return;el.hidden=!S.fin.ok;if(!S.fin.ok)return;
  const m=curMonth(),sm=monthSummary(m),d=debt(),nb=visBills().filter(b=>!billPay(b,m)).map(b=>({b,st:billStatus(b,m)})).sort((x,y)=>x.st.d-y.st.d)[0];
  setHTML(el,"hojefin",`<div class="row spread"><h2>Finanças</h2><button class="btn ghost sm" type="button" data-act="grp" data-g="fin">Abrir</button></div>
    <div class="tiles"><div class="tile hl"><span class="muted small">Sua sobra no mês</span><b class="tnum ${sm.myLeft<0?"late":""}">${brl(sm.myLeft)}</b></div><div class="tile"><span class="muted small">Gastos do casal</span><b class="tnum">${brl(sm.casalTot)}</b></div></div>
    ${myInbox().length?`<div class="row spread"><span class="small"><b>${myInbox().length===1?"1 gasto detectado":myInbox().length+" gastos detectados"}</b> pelas notificações do banco.</span><button class="btn sm" type="button" data-act="tab" data-tab="fgastos">Revisar</button></div>`:""}
    <p class="small">${d?`${esc(pname(d.from))} deve ${brl(d.amount)} para ${esc(pname(d.to))}.`:"Acerto em dia."}${nb?` Próxima conta: <b>${esc(nb.b.name)}</b>, <span class="${nb.st.cls}">${esc(nb.st.txt)}</span>.`:""}</p>`);
}

/* importar extrato ou fatura (.ofx, js/ofx.js): prévia no card "Gastos detectados" e, confirmada, fin_import (importar_ofx.sql) */
function ofxHTML(){const o=S.ofx,err=S.ofxErr?`<p class="small late">${esc(S.ofxErr)}</p>`:"";
  if(!o)return `${err}<div class="row" style="margin-top:8px"><label class="btn ghost sm">Importar extrato ou fatura (.ofx)<input type="file" class="ofxin" hidden></label></div>`;
  const n=o.itens.length,per=o.start&&o.end?`, de ${fmtDM(o.start)} a ${fmtDM(o.end)}`:"";
  return `<div class="ofx-prev" style="margin-top:8px"><p class="small"><b>${o.kind==="cartao"?"Fatura do cartão":"Extrato da conta"}${o.bank?" "+esc(o.bank):""}</b>${per}: <b>${n}</b> ${n===1?"gasto":"gastos"}, ${brl(o.total)}.${o.ignorados?` Ficam de fora ${o.ignorados} (pagamentos, estornos e entradas).`:""}</p>
    <p class="muted small">Entram na caixa de ${esc(pname(S.sel))} para revisar. O que já está no app não entra de novo, e conta fixa reconhecida já fica paga.</p>
    <div class="row"><button class="btn sm" type="button" data-act="ofxok">Importar ${n}</button><button class="btn ghost sm" type="button" data-act="ofxno">Cancelar</button></div></div>`;}
document.addEventListener("change",async e=>{const f=e.target;if(!f.classList||!f.classList.contains("ofxin"))return;
  const file=(f.files||[])[0];if(!file)return;let o=null;
  try{o=ofxParse(ofxDecode(await file.arrayBuffer()));}catch(err){console.error(err);}
  f.value="";S.ofx=null;S.ofxErr="";
  if(!o)S.ofxErr="Esse arquivo não é um extrato OFX. No app do banco, exporte o extrato ou a fatura em OFX.";
  else{const g=ofxGastos(o);if(g.itens.length)S.ofx={...o,...g};else S.ofxErr="Nenhum gasto nesse arquivo.";}
  renderFin();});
const ofxMsg=r=>{const pl=(n,a,b)=>n+" "+(n===1?a:b),p=[];
  if(r.novos)p.push(pl(r.novos,"gasto para revisar","gastos para revisar"));
  if(r.contas)p.push(pl(r.contas,"conta marcada como paga","contas marcadas como pagas"));
  if(r.repetidos)p.push(pl(r.repetidos,"já estava no app","já estavam no app"));
  return p.length?p.join(", ")+".":"Nada novo nesse arquivo.";};

/* ações */
const ibFind=b=>(S.fin.inbox||[]).find(x=>String(x.id)===b.dataset.id);
/* abre a folha "Lançar gasto" preenchida com o gasto detectado e com a escolha feita da última vez nesta loja */
function ibSheet(x){const r=finRule(x.merchant);
  openSheet("sh-gasto");S.fin.inboxId=x.id;renderFin();
  $("#ff-amt").value=String(x.amount.toFixed(2)).replace(".",",");$("#ff-desc").value=x.merchant;$("#ff-date").value=ibDate(x.at);
  $("#ff-cat").value=r&&r.cat!=null&&S.fin.cats.some(c=>c.id===r.cat)?r.cat:"";
  $("#ff-scope").value=!r||r.casal?"casal":"me";$("#ff-paid").value=x.person;
  const sa=r?r.share_a:null;$("#ff-share").value=sa==null?"prop":sa===.5?"50":sa===1?"a":sa===0?"b":"pct";if(sa!=null)$("#ff-pct").value=Math.round(sa*100);
  renderFin();if(!x.merchant)setTimeout(()=>$("#ff-desc").focus({preventScroll:true}),80);}
/* lança o gasto, marca o detectado como lançado e guarda a escolha para a próxima vez nesta loja */
async function ibLaunch(x,row,propShare){
  const run=(async()=>{
    const ex=await q(S.sb.from("fin_expenses").insert(row).select().single());
    await q(S.sb.from("fin_inbox").update({status:"lancado",expense_id:ex.id}).eq("id",x.id));
    const k=mkey(x.merchant||row.description);
    if(k)await q(S.sb.from("fin_merchant_rules").upsert({merchant_key:k,category_id:row.category_id,casal:row.scope==="casal",share_a:row.scope!=="casal"||propShare?null:row.share_a,updated_at:new Date().toISOString()},{onConflict:oc("merchant_key")})).catch(e=>console.warn("regra da loja",e));
    return {data:ex,error:null};})();
  return mut(run,["fin"],"Gasto lançado.");}
const catVal=id=>{const v=$("#"+id).value;return v&&v!=="__new"?+v:null;};
async function finNewCat(f){
  const inp=$("#"+f+"-nc-in"),n=inp.value.trim();if(!n){toast("Digite o nome da categoria.");inp.focus();return;}
  if(S.fin.cats.some(c=>norm(c.name)===norm(n))){const c=S.fin.cats.find(c=>norm(c.name)===norm(n));$("#"+f+"-cat").value=c.id;$("#"+f+"-nc").hidden=true;inp.value="";toast("Essa categoria já existe e foi escolhida.");return;}
  try{const c=await q(S.sb.from("fin_categories").insert({name:n,position:S.fin.cats.length+1}).select().single());
    await load("fin");renderFin();$("#"+f+"-cat").value=c.id;$("#"+f+"-nc").hidden=true;inp.value="";toast("Categoria “"+n+"” criada.");}
  catch(e){console.error(e);toast(e&&e.code==="23505"?"Essa categoria já existe.":"Não consegui criar a categoria. Confira a internet.");}
}
document.addEventListener("keydown",e=>{const i=e.target;if(e.key==="Enter"&&i.id&&/-nc-in$/.test(i.id)){e.preventDefault();finNewCat(i.id.replace("-nc-in",""));}});
async function finDel(key,run){if(S.confirmDel!==key){armConfirm(key);return false;}S.confirmDel=null;return run();}
Object.assign(ACT,{
  fnewcat(b){finNewCat(b.dataset.f);},
  fnewcatx(b){const f=b.dataset.f;$("#"+f+"-nc").hidden=true;$("#"+f+"-nc-in").value="";$("#"+f+"-cat").value="";},
  fmonth(b){const k=+b.dataset.k;S.fin.month=k?monthAdd(S.fin.month,k):curMonth();renderAll();},
  fdelexp(b){const e=S.fin.exp.find(x=>x.id===+b.dataset.id);if(!e)return;
    if(!e.bill){delUndo("fin_expenses",{id:e.id},["fin"],"Gasto apagado: "+e.desc+".");return;}
    finDel("e"+e.id,async()=>{if(e.bill)await q(S.sb.from("fin_bill_payments").delete().eq("expense_id",e.id)).catch(()=>{});await mut(S.sb.from("fin_expenses").delete().eq("id",e.id),["fin"],"Gasto apagado.");});},
  fdelsetl(b){delUndo("fin_settlements",{id:+b.dataset.id},["fin"],"Acerto apagado.");},
  /* gastos detectados: lançar (com a sugestão da loja, ou abrindo a folha já preenchida), mudar e descartar */
  async fibok(b){const x=ibFind(b);if(!x)return;const r=finRule(x.merchant);if(!r){ibSheet(x);return;}
    const casal=r.casal,row={date:ibDate(x.at),description:x.merchant||"Gasto detectado",amount:x.amount,category_id:r.cat,paid_by:x.person,scope:casal?"casal":x.person,share_a:casal?r4(r.share_a==null?propShareA(ibDate(x.at).slice(0,7)):r.share_a):null};
    await ibLaunch(x,row,r.share_a==null);},
  fibedit(b){const x=ibFind(b);if(x)ibSheet(x);},
  async fibdel(b){const x=ibFind(b);if(!x)return;
    if(await mut(S.sb.from("fin_inbox").update({status:"descartado"}).eq("id",x.id),["fin"]))
      toastUndo("Gasto detectado descartado.",()=>mut(S.sb.from("fin_inbox").update({status:"novo"}).eq("id",x.id),["fin"],"Gasto de volta."));},
  ofxno(){S.ofx=null;S.ofxErr="";renderFin();},
  async ofxok(b){const o=S.ofx;if(!o)return;b.disabled=true;b.setAttribute("aria-busy","true");
    try{const r=await q(S.sb.rpc("fin_import",{p_person:S.sel,p_rows:o.itens}));S.ofx=null;await load("fin");renderFin();toast(r&&r.na_fila?"Extrato guardado no celular. Os gastos aparecem para revisar quando a conexão voltar.":ofxMsg(r||{}),5000);}
    catch(e){console.error(e);b.disabled=false;b.removeAttribute("aria-busy");
      toast(finMissing(e)||(e&&e.code==="PGRST202")?"Falta rodar o script importar_ofx.sql no Supabase (veja o README).":isNetErr(e)?"Sem internet: importe de novo com conexão.":"Não consegui importar.",5000);}},
  fdelcat(b){const id=+b.dataset.id;finDel("c"+id,()=>mut(S.sb.from("fin_categories").delete().eq("id",id),["fin"],"Categoria apagada. Os gastos dela ficaram sem categoria."));},
  fincmdef(b){const i=S.fin.income.find(x=>x.id===+b.dataset.id),o=i&&incMonth(i,S.fin.month);if(o)mut(S.sb.from("fin_income_months").delete().eq("id",o.id),["fin"],"Renda do mês de volta ao padrão.");},
  fdelinc(b){delUndo("fin_income",{id:+b.dataset.id},["fin"],"Renda apagada.");},
  async fdelbill(b){const id=+b.dataset.id;if(await mut(S.sb.from("fin_bills").update({active:false}).eq("id",id),["fin"]))
    toastUndo("Conta removida. Os pagamentos já lançados continuam nos gastos.",()=>mut(S.sb.from("fin_bills").update({active:true}).eq("id",id),["fin"],"Conta de volta."));},
  fdelgoal(b){const id=+b.dataset.id;finDel("g"+id,()=>mut(S.sb.from("fin_goals").delete().eq("id",id),["fin"],"Meta apagada."));},
  async fpay(b){
    const bill=S.fin.bills.find(x=>x.id===+b.dataset.id);if(!bill)return;const m=S.fin.month;if(billPay(bill,m))return;
    const inp=document.querySelector(`[data-billamt="${bill.id}"]`),amt=money(inp?inp.value:bill.amount);if(!amt){toast("Confira o valor.");return;}
    const casal=bill.scope==="casal",date=m===curMonth()?todayStr():billDue(bill,m);b.disabled=true;
    try{
      const ex=await q(S.sb.from("fin_expenses").insert({date,description:bill.name,amount:amt,category_id:bill.cat,paid_by:S.sel,scope:casal?"casal":S.sel,share_a:casal?r4(propShareA(m)):null,bill_id:bill.id}).select().single());
      try{await q(S.sb.from("fin_bill_payments").insert({bill_id:bill.id,month:m,expense_id:ex.id}));}
      catch(e){await q(S.sb.from("fin_expenses").delete().eq("id",ex.id)).catch(()=>{});throw e;}
      await load("fin");toast(bill.name+" marcada como paga.");
    }catch(e){console.error(e);b.disabled=false;toast(e&&e.code==="23505"?"Essa conta já foi paga neste mês.":"Não consegui salvar. Confira a internet.");}},
  funpay(b){const bill=S.fin.bills.find(x=>x.id===+b.dataset.id),pay=bill&&billPay(bill,S.fin.month);if(!pay)return;
    finDel("u"+bill.id,async()=>{if(await mut(S.sb.from("fin_bill_payments").delete().eq("id",pay.id),null)){if(pay.exp)await mut(S.sb.from("fin_expenses").delete().eq("id",pay.exp),null);await load("fin");toast("Pagamento desfeito.");}});},
  async fgoal(b){const id=+b.dataset.id,inp=document.querySelector(`[data-goalamt="${id}"]`),v=money(inp&&inp.value);if(!v){toast("Digite um valor.");return;}
    const amt=v*(+b.dataset.s);if(amt<0&&-amt>goalSaved({id})+0.001){toast("Não há tudo isso guardado nesta meta.");return;}
    if(await mut(S.sb.from("fin_goal_moves").insert({goal_id:id,person:S.sel,date:todayStr(),amount:amt}),["fin"],amt>0?"Guardado!":"Retirada registrada."))inp.value="";}
});
document.addEventListener("change",async e=>{
  const t=e.target;
  if(t.id==="ff-scope"||t.id==="ff-share"){renderFin();return;}
  if(t.id==="ff-cat"||t.id==="fbf-cat"){const f=t.id.replace("-cat",""),row=$("#"+f+"-nc");row.hidden=t.value!=="__new";if(!row.hidden)$("#"+f+"-nc-in").focus();return;}
  const c=t.closest("[data-chg]");if(!c)return;const k=c.dataset.chg;
  if(k==="flimit"){const raw=String(c.value).trim(),v=raw?money(raw):null;if(raw&&!v){toast("Confira o valor do limite.");return;}await mut(S.sb.from("fin_categories").update({monthly_limit:v}).eq("id",+c.dataset.id),["fin"],v?"Limite salvo.":"Limite removido.");}
  else if(k==="fgoaldl"){const v=c.value||null;await mut(S.sb.from("fin_goals").update({deadline:v}).eq("id",+c.dataset.id),["fin"],v?"Prazo salvo. Valor por mês recalculado.":"Prazo removido.");}
  else if(k==="fgoalsc"){await mut(S.sb.from("fin_goals").update({scope:c.value}).eq("id",+c.dataset.id),["fin"],c.value==="casal"?"Meta agora é do casal.":"Meta agora é separada.");}
  else if(k==="fincact"){await mut(S.sb.from("fin_income").update({active:c.checked}).eq("id",+c.dataset.id),["fin"]);}
  else if(k==="fincm"){const i=S.fin.income.find(x=>x.id===+c.dataset.id),m=S.fin.month;if(!i)return;
    const raw=String(c.value).trim(),v=raw===""||/^0+([.,]0*)?$/.test(raw)?0:money(raw);if(v==null||v===false||isNaN(v)){toast("Confira o valor.");renderFin();return;}
    if(Math.abs(v-incomeAmt(i,m))<0.005)return;
    const o=incMonth(i,m),mn=fMonthName(m).split(" ")[0];c.blur();/* o cartão só se redesenha sem o campo em foco */
    if(Math.abs(v-i.amount)<0.005){if(o)await mut(S.sb.from("fin_income_months").delete().eq("id",o.id),["fin"],"Renda de "+mn+" de volta ao padrão.");return;}
    await mut(S.sb.from("fin_income_months").upsert({income_id:i.id,month:m,amount:v,updated_at:new Date().toISOString()},{onConflict:oc("income_id,month")}),["fin"],"Renda de "+mn+" salva. Os outros meses continuam com "+brl(i.amount)+".");}
});
document.addEventListener("submit",async e=>{
  const id=e.target.id;if(!["ff","fsf","fcf","fif","fbf","fgf"].includes(id))return;e.preventDefault();
  if(id==="ff"){
    const amt=money($("#ff-amt").value),desc=$("#ff-desc").value.trim(),date=$("#ff-date").value,casal=$("#ff-scope").value==="casal",other=$("#ff-scope").value==="other";
    if(!amt||!desc||!date){toast("Confira o valor, a descrição e a data.");return;}
    let sa=null;if(casal){const sh=$("#ff-share").value;
      if(sh==="50")sa=.5;else if(sh==="a")sa=1;else if(sh==="b")sa=0;
      else if(sh==="pct"){const p=parseFloat($("#ff-pct").value);if(!(p>=0&&p<=100)){toast("A parte deve ficar entre 0 e 100%.");return;}sa=p/100;}
      else sa=propShareA(date.slice(0,7));}
    const row={date,description:desc,amount:amt,category_id:catVal("ff-cat"),paid_by:casal?$("#ff-paid").value:S.sel,scope:casal?"casal":other?otherOf(S.sel):S.sel,share_a:casal?r4(sa):null};
    const ibx=S.fin.inboxId!=null&&(S.fin.inbox||[]).find(x=>x.id===S.fin.inboxId);
    if(ibx?await ibLaunch(ibx,row,$("#ff-share").value==="prop"):await mut(S.sb.from("fin_expenses").insert(row),["fin"],"Gasto lançado.")){$("#ff-amt").value="";$("#ff-desc").value="";$("#ff-share").value="prop";$("#ff-paid").value=S.sel;sheetDone();if(date.slice(0,7)!==S.fin.month){S.fin.month=date.slice(0,7);renderAll();}}
  }else if(id==="fsf"){const d=debt(),v=money($("#fs-amt").value);if(!d)return;if(!v){toast("Confira o valor.");return;}
    await mut(S.sb.from("fin_settlements").insert({date:todayStr(),from_person:d.from,to_person:d.to,amount:v}),["fin"],"Acerto registrado.");
  }else if(id==="fcf"){const n=$("#fcf-name").value.trim();if(!n)return;
    if(await mut(S.sb.from("fin_categories").insert({name:n,position:S.fin.cats.length+1}),["fin"],"Categoria criada."))$("#fcf-name").value="";
  }else if(id==="fif"){const n=$("#fif-name").value.trim(),v=money($("#fif-amt").value);if(!n||!v){toast("Confira o nome e o valor.");return;}
    if(await mut(S.sb.from("fin_income").insert({person:S.sel,name:n,amount:v}),["fin"],"Renda salva.")){$("#fif-name").value="";$("#fif-amt").value="";}
  }else if(id==="fbf"){const n=$("#fbf-name").value.trim(),v=money($("#fbf-amt").value),d=parseInt($("#fbf-day").value,10);
    if(!n||!v||!(d>=1&&d<=31)){toast("Confira o nome, o valor e o dia.");return;}
    if(await mut(S.sb.from("fin_bills").insert({name:n,amount:v,due_day:d,category_id:catVal("fbf-cat"),scope:$("#fbf-scope").value==="casal"?"casal":S.sel,remind_days:+$("#fbf-rem").value}),["fin"],"Conta salva.")){$("#fbf-name").value="";$("#fbf-amt").value="";$("#fbf-day").value="";sheetDone();}
  }else if(id==="fgf"){const n=$("#fgf-name").value.trim(),v=money($("#fgf-amt").value);if(!n||!v){toast("Confira o nome e o valor.");return;}
    const row={name:n,target:v,deadline:$("#fgf-date").value||null};if(S.fin.goalScopeOk)row.scope=$("#fgf-scope").value==="me"?S.sel:"casal";
    if(await mut(S.sb.from("fin_goals").insert(row),["fin"],"Meta criada.")){$("#fgf-name").value="";$("#fgf-amt").value="";$("#fgf-date").value="";sheetDone();}
  }
});
