/* A Dois · Relatório mensal do casal (aba Nós): peso, treinos e refeições de cada um e as finanças do casal.
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
const repMonth=()=>{S.rep=S.rep||{m:curMonth()};return S.rep.m;};
const inMonth=(d,m)=>String(d||"").slice(0,7)===m;
const pctTxt=(a,b)=>{if(!b)return "";const p=Math.round((a-b)/b*100);return p===0?"igual ao mês anterior":(p>0?"+":"−")+Math.abs(p)+"% que o mês anterior";};
const numBR=n=>Math.round(n).toLocaleString("pt-BR");
const kgDiff=d=>Math.abs(d)<.05?"sem mudança":(d>0?"+":"−")+f1(Math.abs(d))+" kg";

/* os números de uma pessoa no mês */
function repPerson(p,m){
  const ws=pw(p),inM=ws.filter(w=>inMonth(w.date,m)),before=ws.filter(w=>w.date<m+"-01");
  const w0=before.length?before[before.length-1]:inM[0],w1=inM[inM.length-1];
  const sets=S.sets.filter(s=>s.person===p&&inMonth(s.date,m)),sess=S.sessions.filter(s=>s.person===p&&inMonth(s.date,m));
  const tdays=new Set(sets.map(s=>s.date).concat(sess.map(s=>s.date)));
  const byDay={};S.logAll.filter(x=>x.person===p&&inMonth(x.date,m)).forEach(x=>{const d=byDay[x.date]=byDay[x.date]||{k:0,p:0};d.k+=x.kcal;d.p+=x.prot||0;});
  const days=Object.values(byDay),goal=S.people[p].kcal,pg=S.people[p].protein;
  return{name:S.people[p].name,
    w:w1?{from:w0,to:w1,diff:w1.kg-w0.kg,one:w0===w1}:null,
    train:{days:tdays.size,sets:sets.length,vol:sets.reduce((a,s)=>a+setVol(s),0),cardio:cardioSum(sets).txt,min:sess.reduce((a,s)=>a+durOf(s),0)},
    food:{days:days.length,kcal:days.length?days.reduce((a,d)=>a+d.k,0)/days.length:0,prot:days.length?days.reduce((a,d)=>a+d.p,0)/days.length:0,
      inGoal:goal?days.filter(d=>d.k>=goal*.8&&d.k<=goal*1.05).length:null,protOk:pg?days.filter(d=>d.p>=pg).length:null,goal,pg}};
}
/* as finanças do casal no mês */
function repFin(m){
  const F=S.fin;if(!F||!F.ok)return null;
  const exp=F.exp.filter(e=>inMonth(e.date,m)),prev=F.exp.filter(e=>inMonth(e.date,monthAdd(m,-1)));
  const casal=sum(exp.filter(e=>e.scope==="casal")),casalPrev=sum(prev.filter(e=>e.scope==="casal"));
  const byCat={};exp.forEach(e=>{const n=catName(e.cat);byCat[n]=(byCat[n]||0)+e.amount;});
  const bills=F.bills.filter(b=>b.active&&b.from<=m);
  return{casal,casalPrev,total:sum(exp),own:{a:sum(exp.filter(e=>e.scope==="a")),b:sum(exp.filter(e=>e.scope==="b"))},
    cats:Object.entries(byCat).sort((x,y)=>y[1]-x[1]).slice(0,3),
    bills:bills.length,paid:bills.filter(b=>billPay(b,m)).length,
    saved:sum(F.moves.filter(x=>inMonth(x.date,m)))};
}
/* uma tabela por seção: uma linha por métrica, uma coluna por pessoa ("—" quando a pessoa não tem o dado) */
function repTable(title,rs,rows,empty){
  const live=rows.filter(([,get])=>rs.some(r=>get(r)!=null));
  const head=`<tr><th scope="col"><span class="sr">Métrica</span></th>${rs.map((r,i)=>`<th scope="col"><i class="rdot dot-${i?"b":"a"}"></i>${esc(r.name)}</th>`).join("")}</tr>`;
  const body=live.map(([lab,get])=>`<tr><th scope="row">${lab}</th>${rs.map(r=>{const v=get(r);return `<td class="tnum">${v==null?"—":v}</td>`;}).join("")}</tr>`).join("");
  return `<h3>${title}</h3>${live.length?`<table class="rtab"><thead>${head}</thead><tbody>${body}</tbody></table>`:`<p class="empty">${empty}</p>`}`;
}
function repTablesHTML(rs){
  const W=f=>r=>r.w?f(r.w):null,T=f=>r=>r.train.days?f(r.train):null,F=f=>r=>r.food.days?f(r.food):null;
  const kgOn=w=>`${f1(w.kg)} kg <span class="muted">${fmtDM(w.date)}</span>`;
  return `<div class="card">
    ${repTable("Peso",rs,[
      ["Primeira pesagem",W(w=>w.one?null:kgOn(w.from))],
      [rs.some(r=>r.w&&!r.w.one)?"Última pesagem":"Pesagem",W(w=>kgOn(w.to))],
      ["Diferença",W(w=>w.one?null:kgDiff(w.diff))]],"Sem pesagem no mês.")}
    ${repTable("Treino",rs,[
      ["Dias de treino",T(t=>t.days)],["Séries",T(t=>t.sets)],
      ["Volume",T(t=>t.vol?numBR(t.vol)+" kg":null)],["Cardio",T(t=>t.cardio||null)],["Tempo",T(t=>t.min?fmtDur(t.min):null)]],"Nenhum treino registrado.")}
    ${repTable("Refeições",rs,[
      ["Dias registrados",F(f=>f.days)],["Média por dia",F(f=>numBR(f.kcal)+" kcal")],
      ["Dias na meta de kcal",F(f=>f.inGoal!=null?f.inGoal+" de "+f.days:null)],
      ["Proteína média",F(f=>numBR(f.prot)+" g")],
      ["Dias com a proteína da meta",F(f=>f.protOk!=null?f.protOk+" de "+f.days:null)]],"Nenhuma refeição registrada.")}
  </div>`;
}
function repText(m,rs,fin){
  const out=["A Dois · relatório de "+fMonthName(m)];
  for(const r of rs){const parts=[];
    if(r.w)parts.push(r.w.one?"peso "+f1(r.w.to.kg)+" kg (uma pesagem)":"peso "+f1(r.w.from.kg)+" → "+f1(r.w.to.kg)+" kg ("+kgDiff(r.w.diff)+")");
    parts.push(r.train.days?"treinou "+r.train.days+" dia"+(r.train.days>1?"s":"")+" ("+r.train.sets+" séries)":"sem treinos registrados");
    if(r.food.days)parts.push("registrou refeições em "+r.food.days+(r.food.days===1?" dia":" dias")+" (média de "+numBR(r.food.kcal)+" kcal"+(r.food.inGoal!=null?", "+r.food.inGoal+(r.food.inGoal===1?" dia":" dias")+" na meta":"")+")");
    out.push(r.name+": "+parts.join("; ")+".");}
  if(fin){const f=["gastou "+brl(fin.casal)+" em gastos do casal"+(fin.casalPrev?" ("+pctTxt(fin.casal,fin.casalPrev)+")":"")];
    if(fin.cats.length)f.push("mais gasto: "+fin.cats[0][0]+" ("+brl(fin.cats[0][1])+")");
    if(fin.bills)f.push(fin.paid+" de "+fin.bills+" contas fixas pagas");
    if(fin.saved)f.push((fin.saved>0?"guardaram ":"retiraram ")+brl(Math.abs(fin.saved))+" nas metas");
    out.push("Casal: "+f.join("; ")+".");}
  return out.join("\n");
}
function renderRelatorio(){
  const el=$("#rep-body");if(!el)return;const m=repMonth(),[y,mm]=[+m.slice(0,4),+m.slice(5,7)-1];
  if(m+"-01"<S.histFrom){S.sigs.rep="";el.innerHTML=`<p class="muted small">Carregando o mês…</p>`;ensureMonth(y,mm);return;}
  const rs=["a","b"].map(p=>repPerson(p,m)),fin=repFin(m);S.repText=repText(m,rs,fin);
  const ft=fin?`<div class="card"><h3>Finanças do casal</h3>
      <div class="tiles"><div class="tile hl"><span class="muted small">Gastos do casal</span><b class="tnum">${brl(fin.casal)}</b>${fin.casalPrev?`<span class="muted small">${pctTxt(fin.casal,fin.casalPrev)}</span>`:""}</div>
      <div class="tile"><span class="muted small">Guardado nas metas</span><b class="tnum">${brl(fin.saved)}</b></div></div>
      ${fin.cats.length?`<div class="small"><span class="muted">Onde mais gastaram (todos os gastos):</span> ${fin.cats.map(([n,v])=>`<b style="font-weight:600">${esc(n)}</b> ${brl(v)}`).join(" · ")}</div>`:""}
      <div class="small muted">Só de ${esc(S.people.a.name)}: ${brl(fin.own.a)} · só de ${esc(S.people.b.name)}: ${brl(fin.own.b)}${fin.bills?` · contas fixas pagas: ${fin.paid} de ${fin.bills}`:""}</div></div>`:"";
  const html=`<div class="mnav"><button class="btn ghost sm" type="button" data-act="repm" data-d="-1" aria-label="Mês anterior">‹</button><h3 class="cap">${esc(fMonthName(m))}</h3><button class="btn ghost sm" type="button" data-act="repm" data-d="1" aria-label="Próximo mês"${m>=curMonth()?" disabled":""}>›</button></div>
    ${repTablesHTML(rs)}${ft}
    ${info("Dias na meta: entre 80% e 105% das calorias, só nos dias com refeição registrada.")}
    <div><button class="btn ghost sm" type="button" data-act="repshare">Compartilhar resumo</button></div>`;
  setHTML(el,"rep",html);
}
Object.assign(ACT,{
  repm(b){S.rep.m=monthAdd(repMonth(),+b.dataset.d);if(S.rep.m>curMonth())S.rep.m=curMonth();renderRelatorio();},
  async repshare(){const t=S.repText||"";if(!t)return;
    try{if(navigator.share){await navigator.share({text:t});return;}}catch(e){if(e&&e.name==="AbortError")return;}
    try{await navigator.clipboard.writeText(t);toast("Resumo copiado. Cole onde quiser.");}catch(e){download("relatorio-"+repMonth()+".txt",t,"text/plain");}}
});
