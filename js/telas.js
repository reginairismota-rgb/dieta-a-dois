/* A Dois · Desenho das telas principais (Início, Refeições, Corpo, Receitas, Compras, Ajustes) e ações gerais.
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
/* ---------- render ---------- */
const LAZY={agenda:()=>renderAgenda(),nos:()=>renderNos(),peso:()=>renderPeso(),receitas:()=>renderReceitas(),historico:()=>renderHistorico(),sttreinos:()=>renderStTreinos()};
/* cada aba lembra até onde foi rolada; ao voltar a ela, abre no mesmo lugar */
const tabScroll={};
function goTab(t){closeSheet(true);showBars();if(t!=="ajustes")S.aj=null;tabScroll[S.tab]=window.scrollY;S.exv=null;S.tab=t;if(t==="compras")S.dot=false;store();renderAll();window.scrollTo({top:tabScroll[t]||0});}
let pend=false;function sched(){if(pend)return;pend=true;requestAnimationFrame(()=>{pend=false;renderAll();});}
function renderAll(){
  if($("#app").hidden)return;
  if(S.me)S.sel=S.me;
  document.body.classList.toggle("pa",S.sel==="a");document.body.classList.toggle("pb",S.sel!=="a");
  renderWho();renderNet();renderHoje();renderHojeTreino();fillPick();renderTreino();renderBackup();renderCompras();
  /* telas pesadas que só servem à própria aba: desenhadas quando a aba está aberta (abrir a aba chama renderAll) */
  const lazy=LAZY[S.tab];if(lazy)lazy();renderAjustes();renderFin();renderDiet();renderHojePeso();renderFab();renderAjSec();
  const grp=grpOf(S.tab);S.subs[grp]=S.tab;
  const subs=GROUPS[grp];$("#subnav").hidden=subs.length<2||!!S.exv;
  const cur=S.tab==="backup"?"ajustes":S.tab;
  if(subs.length>1)$("#subnav").innerHTML=subs.map(([k,n])=>`<button type="button" data-act="tab" data-tab="${k}" aria-pressed="${cur===k}"${cur===k?' aria-current="page"':""}>${n}</button>`).join("");
  document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("on",t.id==="tab-"+S.tab));
  document.querySelectorAll("nav.tabs button").forEach(b=>{if(b.dataset.g===grp)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
  /* indicadores que deslizam até o item ativo (barra de baixo e sub-abas) */
  $("nav.tabs .in").style.setProperty("--gi",Object.keys(GROUPS).indexOf(grp));
  placeSubnav();
  $("nav.tabs [data-g=dieta]").classList.toggle("nw",S.dot);
}
/* sublinhado da sub-aba ativa: mede o botão (larguras variam com o texto e o tamanho de fonte do sistema) e rola a faixa até ele */
function placeSubnav(){
  const sn=$("#subnav"),b=sn&&!sn.hidden&&sn.querySelector('[aria-pressed="true"]');if(!b)return;
  sn.style.setProperty("--sx",b.offsetLeft+"px");sn.style.setProperty("--sw",b.offsetWidth+"px");
  const l=b.offsetLeft,r=l+b.offsetWidth;
  if(l<sn.scrollLeft+16)sn.scrollLeft=Math.max(0,l-16);else if(r>sn.scrollLeft+sn.clientWidth-16)sn.scrollLeft=r-sn.clientWidth+16;
}
addEventListener("resize",placeSubnav);
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(placeSubnav);
/* atalho para a pesagem no Início: aparece quando faz uma semana (ou nunca) */
function renderHojePeso(){
  const el=$("#hoje-peso");if(!el)return;const w=pw(S.sel),last=w[w.length-1];
  const days=last?dayNum(todayStr())-dayNum(last.date):null,show=days==null||days>=7;el.hidden=!show;if(!show)return;
  const sig=String(days);if(el.dataset.sig===sig)return;el.dataset.sig=sig;
  el.innerHTML=`<div class="row spread"><div><h2>Hora de se pesar</h2><p class="muted small">${days==null?"Você ainda não registrou nenhum peso.":"Faz "+days+" dias desde a última pesagem."}</p></div><button class="btn sm" type="button" data-act="sheet" data-id="sh-peso">Registrar</button></div>`;
}
function renderAjSec(){
  const t=$("#tab-ajustes");if(!t)return;const k=S.tab==="ajustes"?S.aj:null;
  t.querySelectorAll("[data-aj]").forEach(c=>c.classList.toggle("aj-off",c.dataset.aj!==k));
  $("#aj-menu").hidden=!!k;$("#aj-back").hidden=!k;
  if(k==="gastos")renderCapture();
}
function renderWho(){
  const n=S.people[S.sel].name||"",ini=(n.trim()[0]||"?").toUpperCase();
  $("#who").innerHTML=`<span class="me-tag" role="img" title="Este celular está no espaço de ${esc(n)}" aria-label="Espaço de ${esc(n)}">${esc(ini)}</span>`;
}
function fillSlotSelect(){
  const slots=(S.meals[S.sel]||[]).map(m=>({...m,time:effTime(S.sel,m,todayStr())})),sig=S.sel+"|"+slots.map(s=>s.id+s.name+s.time).join("|");
  if(sig===S.slotSig)return;S.slotSig=sig;
  const sel=$("#lf-slot"),cur=sel.value;
  sel.innerHTML=`<option value="">Fora do plano</option>`+slots.map(s=>`<option value="${esc(s.id)}">${esc(s.name)} (${s.time})</option>`).join("");
  if(slots.some(s=>s.id===cur))sel.value=cur;
}
/* ---------- registro rápido de refeições ---------- */
const sameId=(a,b)=>a!=null&&b!=null&&String(a)===String(b);
/* o último dia (até 14 dias atrás, sem contar hoje) em que a pessoa registrou esta refeição */
function lastSlotDay(p,slId){const today=todayStr(),min=dayStr(dayNum(today)-14);let best=null;
  for(const x of S.logAll)if(x.person===p&&sameId(x.slot_id,slId)&&x.date<today&&x.date>=min&&(!best||x.date>best))best=x.date;
  return best?{date:best,items:S.logAll.filter(x=>x.person===p&&sameId(x.slot_id,slId)&&x.date===best)}:null;}
const repLabel=d=>d===dayStr(dayNum(todayStr())-1)?"Igual a ontem":"Repetir "+fmtDM(d);
const repTitle=r=>r.items.map(x=>x.name+" ("+Math.round(x.kcal)+" kcal)").join(" + ");
/* o que a pessoa mais come: últimos 30 dias, por quantidade de vezes e depois pela mais recente */
function recentFoods(p){const min=dayStr(dayNum(todayStr())-30),m=new Map();
  for(const x of S.logAll){if(x.person!==p||x.date<min||!x.name)continue;const k=norm(x.name)+"|"+Math.round(x.kcal);
    const c=m.get(k)||{x,n:0,last:""};c.n++;if(x.date>=c.last){c.last=x.date;c.x=x;}m.set(k,c);}
  return [...m.values()].sort((a,b)=>b.n-a.n||(a.last<b.last?1:a.last>b.last?-1:0)).slice(0,8).map(c=>c.x);}
const shortName=n=>{n=String(n);return n.length>38?n.slice(0,36)+"…":n;};
const logRow=(x,slot)=>({person:S.sel,date:todayStr(),slot_id:slot==null?null:slot,name:x.name,kcal:Math.round(x.kcal),protein:r1(x.prot||0),carbs:r1(x.carb||0),fat:r1(x.fat||0),eaten_at:nowHM()});
function renderRecent(){const p=S.sel,list=recentFoods(p);S.recent=list;
  $("#recent").innerHTML=list.length?`<div class="recent"><span class="label">Comer de novo · um toque registra agora</span><div class="pills">${list.map((x,i)=>`<button type="button" class="pill" data-act="relog" data-i="${i}" aria-label="Registrar agora: ${esc(x.name)}, ${Math.round(x.kcal)} kcal"><span>${esc(shortName(x.name))}</span><small class="tnum">${Math.round(x.kcal)} kcal · P ${Math.round(x.prot||0)}</small></button>`).join("")}</div></div>`:"";}
/* tela vazia: ícone, título curto, uma frase e (se houver) o botão que resolve */
const EMPTY_IC={meal:'<path d="M5 11h14a7 7 0 0 1-14 0zM8 7c0-1.5 1-2 1-3M12 7c0-1.5 1-2 1-3M16 7c0-1.5 1-2 1-3"/>',
  scale:'<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 9a4 4 0 0 1 6 0l-2 2"/>',
  money:'<circle cx="12" cy="12" r="8.5"/><path d="M14.6 9.4c-.5-.9-1.5-1.4-2.6-1.4-1.5 0-2.6.8-2.6 2s1.1 1.6 2.6 2 2.6.8 2.6 2-1.1 2-2.6 2c-1.1 0-2.1-.5-2.6-1.4M12 6.4V8M12 16v1.6"/>',
  bill:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  goal:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  gym:'<path d="M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12"/>',
  list:'<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>'};
function emptyBox(ic,title,text,btn){return `<div class="emptybox"><svg viewBox="0 0 24 24" aria-hidden="true">${EMPTY_IC[ic]||""}</svg><b>${title}</b>${text?`<p class="muted small">${text}</p>`:""}${btn||""}</div>`;}
const emptyBtn=(act,extra,label)=>`<button class="btn sm" type="button" data-act="${act}" ${extra}>${label}</button>`;
/* anel de progresso (calorias, proteína) */
function ring(val,goal,label,unit,cls){
  const R=34,C=2*Math.PI*R,pct=goal?Math.min(1,val/goal):0,over=goal&&val>goal;
  return `<div class="ring ${cls}${over?" over":""}" role="img" aria-label="${label}: ${Math.round(val)}${goal?" de "+goal:""} ${unit}"><svg viewBox="0 0 80 80" aria-hidden="true"><circle class="trk" cx="40" cy="40" r="${R}"/><circle class="val" cx="40" cy="40" r="${R}" stroke-dasharray="${(C*pct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 40 40)"/></svg><div class="rc"><b class="tnum">${Math.round(val)}</b><small class="tnum">${goal?"de "+goal:unit}</small></div><span class="rl">${label}${goal?" ("+unit+")":""}</span></div>`;
}
function renderHoje(){
  const p=S.sel,per=S.people[p],s=stats(p),t=totals(p);
  {const tp=typeFor(p,todayStr()),h=new Date().getHours(),hi=h<5?"Boa noite":h<12?"Bom dia":h<18?"Boa tarde":"Boa noite";
   const k=per.kcal,pr=per.protein,left=k?Math.round(k-t.kcal):null;
   const mini=(lab,val,goal,cls)=>`<div class="mini"><div class="row spread"><span class="small">${lab}</span><span class="small muted tnum">${Math.round(val)}${goal?" / "+goal:""} g</span></div><div class="bar ${cls}"><span style="width:${goal?Math.min(100,val/goal*100).toFixed(0):0}%"></span></div></div>`;
   setHTML($("#hoje-day"),"hojeday",`<div><p class="label">${hi}, ${esc(per.name)}</p><h2 class="cap" id="today-label">${esc(new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"})+(tp?" · "+tp.name:""))}</h2></div>
    <div class="rings">${ring(t.kcal,k,"Calorias","kcal","rk")}${ring(t.prot,pr,"Proteína","g","rp")}
      <div class="minis">${mini("Carboidrato",t.carb,per.carbs,"c1")}${mini("Gordura",t.fat,per.fat,"c2")}</div></div>
    <p class="small tnum ${left!=null&&left<0?"late":"muted"}">${left==null?"Sem meta de calorias.":left>=0?"Faltam <b>"+left+" kcal</b> para a meta de hoje.":"Passou <b>"+(-left)+" kcal</b> da meta de hoje."}</p>
    ${!k||!(per.carbs||per.fat)?`<div><button class="btn ghost sm" type="button" data-act="ajopen" data-to="perfil">${k?"Definir metas de carboidrato e gordura":"Definir minhas metas"}</button></div>`:""}`);}
  /* peso: cartão compacto (sem pesagem, o atalho "Hora de se pesar" já aparece) */
  {const el=$("#hoje-top");el.hidden=!s.n;
   if(s.n)setHTML(el,"hojetop",`<div class="row spread"><h2>Peso</h2><button class="btn ghost sm" type="button" data-act="tab" data-tab="peso">Ver evolução</button></div>
     <div class="row spread wrow"><div class="big2 tnum">${f1(s.last.kg)}<small>kg</small></div><span class="muted small">${s.goal?`Meta ${f1(s.goal)} kg · faltam ${f1(Math.max(0,s.toGoal))} kg`:"Sem meta de peso"}</span></div>
     ${s.pct!=null?`<div class="bar" aria-label="Progresso até a meta"><span style="width:${s.pct.toFixed(0)}%"></span></div>`:""}
     <p class="muted small tnum">Variação ${s.lost>=0?"−":"+"}${f1(Math.abs(s.lost))} kg · Ritmo ${s.rate==null?"—":f1(s.rate)+" kg/sem"} · IMC ${s.bmi?f1(s.bmi):"—"}</p>`);}
  const slots=(S.meals[p]||[]).map(m=>({...m,time:effTime(p,m,todayStr())})),now=nowHM(),used=new Set();
  const entry=(x,sl)=>`<div class="ate tnum"><div class="ate-t"><span class="good">Comi às <b>${esc(x.at)}</b></span>${sl?`<span class="muted">${esc(diffTxt(diffMin(x.at,sl.time)))}</span>`:""}<span>${esc(x.name)} · ${Math.round(x.kcal)} kcal</span><span class="mac"><span>P ${Math.round(x.prot)}</span> <span>C ${Math.round(x.carb||0)}</span> <span>G ${Math.round(x.fat||0)}</span></span>${pendTag(x)}</div><button class="x" type="button" data-act="dellog" data-id="${esc(x.id)}" aria-label="Remover ${esc(x.name)}">×</button></div>`;
  $("#slots").innerHTML=slots.length?slots.map(sl=>{
    const done=t.e.filter(x=>x.slot_id===sl.id);done.forEach(x=>used.add(x.id));
    const late=!done.length&&diffMin(now,sl.time)>30;
    return `<li class="slot"><div class="grow"><div class="nm">${esc(sl.name)}</div>
      <div class="muted small tnum">horário ${esc(sl.time)}${sl.remind?" · com lembrete":" · sem lembrete"}${late?' · <span class="late">atrasada</span>':""}</div>${(()=>{const it=dietOf(p,sl.name);if(!it.length)return "";const tt=dietSum(it);return `<div class="muted small" style="margin-top:4px">Plano: ${esc(dietTxt(it))} · <span class="tnum">${Math.round(tt.kcal)} kcal</span></div>`;})()}${(()=>{if(done.length)return "";const rp=lastSlotDay(p,sl.id);if(!rp)return "";const kc=rp.items.reduce((a,x)=>a+x.kcal,0);
        return `<div class="muted small" style="margin-top:4px">${rp.date===dayStr(dayNum(todayStr())-1)?"Ontem":"Em "+fmtDM(rp.date)}: ${esc(shortName(rp.items.map(x=>x.name).join(" + ")))} · <span class="tnum">${Math.round(kc)} kcal</span></div>`;})()}${done.map(x=>entry(x,sl)).join("")}</div>
      <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">${(()=>{
        if(done.length)return `<button class="btn sm ghost" type="button" data-act="regslot" data-id="${esc(sl.id)}">Outra</button>`;
        const plan=dietOf(p,sl.name).length,rp=lastSlotDay(p,sl.id);
        const repBtn=rp?`<button class="btn sm${plan?" ghost":""}" type="button" data-act="repslot" data-id="${esc(sl.id)}" title="${esc(repTitle(rp))}" aria-label="${esc(repLabel(rp.date))}: ${esc(repTitle(rp))}">${repLabel(rp.date)}</button>`:"";
        return (plan?`<button class="btn sm" type="button" data-act="ateplan" data-id="${esc(sl.id)}">Comi o plano</button>`:"")+repBtn+`<button class="btn sm ghost" type="button" data-act="regslot" data-id="${esc(sl.id)}">${plan||rp?"Outra coisa":"Registrar"}</button>`;})()}</div></li>`;}).join(""):`<li>${emptyBox("meal","Nenhuma refeição no plano","Crie café, almoço, jantar… com o horário de cada uma.",emptyBtn("ajopen",'data-to="refeicoes"',"Criar refeições"))}</li>`;
  const extra=t.e.filter(x=>!used.has(x.id));
  $("#extra").innerHTML=extra.length?`<h3 class="label" style="margin:8px 0 0">Fora do plano</h3>${extra.map(x=>entry(x,null)).join("")}`:"";
  fillSlotSelect();renderRecent();
  {const nx=slots.filter(sl=>!t.e.some(x=>x.slot_id===sl.id)&&diffMin(sl.time,now)>=-30).slice(0,3);
   $("#hoje-next").innerHTML=`<div class="row spread"><h2>Próximas refeições</h2><button class="btn ghost sm" type="button" data-act="grp" data-g="dieta">Ver todas</button></div>`+(nx.length?`<ul class="clean">${nx.map(sl=>`<li><span><b class="tnum">${esc(sl.time)}</b> ${esc(sl.name)}</span>${(()=>{if(dietOf(p,sl.name).length)return `<button class="btn sm" type="button" data-act="ateplan" data-id="${esc(sl.id)}">Comi o plano</button>`;const rp=lastSlotDay(p,sl.id);
     return rp?`<button class="btn sm" type="button" data-act="repslot" data-id="${esc(sl.id)}" aria-label="${esc(repLabel(rp.date))}: ${esc(repTitle(rp))}">${repLabel(rp.date)}</button>`:`<button class="btn sm" type="button" data-act="regslot" data-id="${esc(sl.id)}">Registrar</button>`;})()}</li>`).join("")}</ul>`:`<p class="empty">Nada pendente por hoje.</p>`);}
}
function niceTicks(lo,hi){const r=hi-lo;return r<=6?1:r<=14?2:r<=35?5:10;}
function renderPeso(){
  const ws=pw(S.sel);
  if(!ws.length){$("#chart").innerHTML=emptyBox("scale","Sem pesagens ainda","Registre o primeiro peso e o gráfico aparece aqui.",emptyBtn("sheet",'data-id="sh-peso"',"Registrar peso"));$("#legend").innerHTML="";}
  else{
    /* desenhado na largura real do gráfico (1 unidade = 1 px), para o texto ficar com 12 px também no celular */
    const W=Math.round($("#chart").clientWidth||Math.min(innerWidth,720)-60),H=Math.max(200,Math.min(280,Math.round(W*.58))),L=38,R=42,T=14,B=26;
    const ds=ws.map(x=>dayNum(x.date)),minD=Math.min(...ds),maxD=Math.max(...ds,dayNum(todayStr()),minD+14),span=maxD-minD;
    const vals=ws.map(x=>x.kg);{const g=S.people[S.sel].goal;if(g)vals.push(g);}
    const mn=Math.min(...vals),mx=Math.max(...vals);
    /* umas 4 marcas no eixo Y: o menor passo "redondo" que cabe em até 5 linhas */
    let step=50,lo=0,hi=0;for(const st of [.5,1,2,5,10,20,50]){const l=Math.floor(mn/st)*st;let h=Math.ceil(mx/st)*st;if(h-l<st*2)h=l+st*2;if(Math.round((h-l)/st)<=4){step=st;lo=l;hi=h;break;}}
    if(hi===lo){lo=Math.floor(mn/step)*step;hi=Math.ceil(mx/step)*step||lo+step*2;}
    const X=d=>L+(d-minD)/span*(W-L-R),Y=v=>T+(hi-v)/(hi-lo)*(H-T-B);
    let g="";
    for(let v=lo;v<=hi+1e-9;v+=step){g+=`<line class="grid" x1="${L}" x2="${W-R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="${L-6}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end">${Number.isInteger(+v.toFixed(1))?Math.round(v):f1(v)}</text>`;}
    for(let i=0;i<=3;i++){const d=minD+Math.round(span*i/3);g+=`<text x="${X(d).toFixed(1)}" y="${H-6}" text-anchor="${i===0?"start":i===3?"end":"middle"}">${fmtDM(dayStr(d))}</text>`;}
    const q2=S.sel,goal=S.people[q2].goal;
    if(goal)g+=`<line class="g${q2}" x1="${L}" x2="${W-R}" y1="${Y(goal).toFixed(1)}" y2="${Y(goal).toFixed(1)}"/><text class="v${q2}" x="${L+4}" y="${(Y(goal)-5).toFixed(1)}">meta ${f1(goal)}</text>`;
    if(ws.length>1)g+=`<polyline class="l${q2}" points="${ws.map(x=>X(dayNum(x.date)).toFixed(1)+","+Y(x.kg).toFixed(1)).join(" ")}"/>`;
    /* com muitos pesos, só a linha e o último ponto, para não virar uma corrente de bolinhas */
    ws.forEach((x,i)=>{const last=i===ws.length-1;if(!last&&ws.length>40)return;g+=`<circle class="c${q2}" cx="${X(dayNum(x.date)).toFixed(1)}" cy="${Y(x.kg).toFixed(1)}" r="${last?5.5:ws.length>20?2.5:3.5}"/>`;});
    const e=ws[ws.length-1];g+=`<text class="val v${q2}" x="${(X(dayNum(e.date))+9).toFixed(1)}" y="${(Y(e.kg)+4).toFixed(1)}">${f1(e.kg)}</text>`;
    $("#chart").innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc("Gráfico do peso. "+wSummary(S.sel,ws)+" Todos os registros estão no Histórico, abaixo.")}">${g}</svg>`;
    $("#legend").innerHTML=`<span><i class="dot-${S.sel}"></i>${esc(S.people[S.sel].name)}</span><span class="muted">linha tracejada: meta</span>`;
  }
  const c=coach(S.sel);
  $("#coach-card").innerHTML=`<h2>Ajuste do plano</h2><div class="coach ${c.tone}"><p>${esc(c.text)}</p>${c.apply?`<div><button class="btn sm" type="button" data-act="applykcal" data-k="${c.apply}">Baixar a meta para ${c.apply} kcal</button></div>`:""}</div>`;
  const a=ws.slice().reverse();
  $("#wlist").innerHTML=a.length?a.map(x=>`<li><span class="tnum"><b>${f1(x.kg)} kg</b> <span class="muted">· ${fmtDM(x.date)}/${x.date.slice(0,4)}</span>${pendTag(x)}</span><button class="x" type="button" data-act="delw" data-d="${x.date}" aria-label="Apagar peso de ${fmtDM(x.date)}">×</button></li>`).join(""):`<li class="empty">Sem registros de ${esc(S.people[S.sel].name)}.</li>`;
}
const CUSTO=["","bem barata","barata","um pouco mais cara"];
function rcpCard(r){
  const who=esc(S.people[S.sel].name);
  return `<article class="rcp"><div class="row spread" style="flex-wrap:nowrap;align-items:flex-start"><h3>${esc(r.name)}</h3><span class="row" style="gap:6px;flex-wrap:nowrap">${r.tipo==="doce"?`<span class="badge">Doce</span>`:""}${r.custom?`<span class="badge">Minha</span>`:""}</span></div>
   <div class="meta tnum"><span>${r.tempo} min</span><span>${r.porcoes} porç${r.porcoes>1?"ões":"ão"}</span><span>${r.kcal} kcal por porção</span><span>P ${r.prot} g</span><span>C ${r.carb||0} g</span><span>G ${r.fat||0} g</span><span>${CUSTO[r.custo]||""}</span></div>
   <details><summary>Ingredientes e preparo</summary>
    <ul>${r.ing.map(i=>`<li>${esc(i.n)}: ${esc(i.q)}</li>`).join("")}</ul>
    <ol>${r.steps.map(x=>`<li>${esc(x)}</li>`).join("")}</ol>
   </details>
   <div class="row"><button class="btn sm" type="button" data-act="ate" data-id="${esc(r.id)}">Comi (${who})</button><button class="btn ghost sm" type="button" data-act="tolist" data-id="${esc(r.id)}">Adicionar à lista</button>${r.custom?`<button class="btn ghost sm" type="button" data-act="delrcp" data-id="${esc(r.cid)}">Apagar</button>`:""}</div></article>`;
}
function renderReceitas(){
  const own=S.people[S.sel].avoid,other=S.people[S.sel==="a"?"b":"a"].name;
  $("#avoid-title").textContent="O que não entra para "+S.people[S.sel].name;
  $("#avoid-help").textContent=S.both?"Também escondo o que "+other+" não come.":"As receitas já escondem estes alimentos.";
  $("#bothbtn").setAttribute("aria-pressed",S.both?"true":"false");
  document.querySelectorAll("[data-act=rtype]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.t===S.rtype?"true":"false"));
  $("#avoid").innerHTML=own.length?own.map((a,i)=>`<span class="tag">${esc(a)}<button class="x" type="button" data-act="delavoid" data-i="${i}" aria-label="Remover ${esc(a)}">×</button></span>`).join(""):`<span class="empty">Nada na lista.</span>`;
  const tf=r=>S.rtype==="todas"||r.tipo===S.rtype,all=visibleRecipes(allRecipes()).filter(tf);
  $("#rcp-list").innerHTML=all.map(rcpCard).join("")||`<p class="empty">Todas as receitas foram escondidas pela lista de itens que não entram.</p>`;
  $("#rcp-count").textContent=all.length+" receitas";
}
/* ---------- lista de compras a partir da dieta padrão ---------- */
const COOK=/\b(cozid[oa]s?|grelhad[oa]s?|assad[oa]s?|frit[oa]s?|crus?|cruas?|refogad[oa]s?|picad[oa]s?|ralad[oa]s?|desfiad[oa]s?|em cubos|sem pele|sem casca|no vapor)\b/gi;
function shopName(food){let n=String(food).replace(COOK,"").replace(/\s{2,}/g," ").replace(/[\s,(-]+$/,"").trim();return n?n[0].toUpperCase()+n.slice(1):String(food);}
const UNIT_SING={unidades:"unidade",un:"unidade",und:"unidade",unid:"unidade",fatias:"fatia",colheres:"colher",xicaras:"xícara","xícaras":"xícara",copos:"copo",potes:"pote",porcoes:"porção","porções":"porção",ovos:"unidade",ovo:"unidade",conchas:"concha",pedacos:"pedaço","pedaços":"pedaço",latas:"lata",scoops:"scoop"};
const UNIT_PL={"colher":"colheres","porção":"porções"};
/* "150 g" → {v:150,u:"g"}; "2 unidades" → {v:2,u:"unidade"}; sem número → 1 porção */
function parseQty(q){const s=String(q||"").toLowerCase().replace(/(\d),(\d)/g,"$1.$2");
  let m=s.match(/(\d+(?:\.\d+)?)\s*(kg|g|gr|gramas?|ml|l|litros?)(?![a-zà-ú])/);
  if(m){let v=+m[1],u=m[2];if(u==="kg"){v*=1000;u="g";}else if(/^l/.test(u)){v*=1000;u="ml";}else if(u!=="ml")u="g";return{v,u};}
  m=s.match(/(\d+(?:\.\d+)?)\s*([a-zà-ú]+)/);if(m)return{v:+m[1],u:UNIT_SING[m[2]]||m[2]};
  m=s.match(/(\d+(?:\.\d+)?)/);if(m)return{v:+m[1],u:"unidade"};
  return{v:1,u:"porção"};}
function fmtQty(v,u){
  if(u==="g"||u==="ml"){const big=u==="g"?"kg":"L";if(v>=1000)return String(Math.round(v/100)/10).replace(".",",")+" "+big;return Math.max(10,Math.round(v/10)*10)+" "+u;}
  const n=Math.round(v*10)/10;return String(n).replace(".",",")+" "+(n>1?(UNIT_PL[u]||(u.endsWith("s")?u:u+"s")):u);}
const FOODCAT={"Carnes e ovos":"Proteínas","Laticínios":"Laticínios","Frios":"Laticínios","Grãos":"Grãos e massas","Massas":"Grãos e massas","Pães":"Grãos e massas","Legumes":"Verduras e legumes","Frutas":"Frutas"};
function shopCat(food){const f=foodFind(food);if(f&&FOODCAT[f[5]])return FOODCAT[f[5]];
  const n=norm(food);if(/frango|carne|peixe|ovo|atum|patinho|file|tilapia|porco|linguica|peito de peru/.test(n))return "Proteínas";
  if(/leite|queijo|iogurte|requeijao|manteiga|ricota/.test(n))return "Laticínios";
  if(/arroz|feijao|macarrao|pao|aveia|tapioca|cuscuz|farinha|lentilha|grao|milho|torrada|biscoito/.test(n))return "Grãos e massas";
  if(/banana|maca|mamao|laranja|uva|morango|abacaxi|manga|melancia|melao|pera|kiwi|abacate/.test(n))return "Frutas";
  if(/alface|tomate|cenoura|brocolis|abobora|batata|cebola|pepino|couve|espinafre|beterraba|vagem|repolho|legume|salada/.test(n))return "Verduras e legumes";
  return "Outros";}
/* soma a dieta de quem foi escolhido pelos dias pedidos */
function dietShopping(days,who){
  const people=who==="eu"?[S.sel]:["a","b"],acc=new Map();
  for(const p of people)for(const it of (S.diet[p]||[])){const name=shopName(it.food),id=slug(name),q=parseQty(it.qty);
    const e=acc.get(id)||{id,name,food:it.food,units:{}};e.units[q.u]=(e.units[q.u]||0)+q.v*days;acc.set(id,e);}
  return [...acc.values()].map(e=>{const cur=S.shop[e.id];
    return{...e,cat:shopCat(e.food),qty:Object.entries(e.units).map(([u,v])=>fmtQty(v,u)).join(" + "),state:cur?(cur.bought?"comprado":"na lista"):"novo"};})
    .sort((a,b)=>CATS.indexOf(a.cat)-CATS.indexOf(b.cat)||a.name.localeCompare(b.name,"pt-BR"));}
function renderFromDiet(){const el=$("#fd-body");if(!el)return;const fd=S.fd=S.fd||{days:7,who:"casal",off:{}};
  const has=["a","b"].some(p=>(S.diet[p]||[]).length);
  if(!has){el.innerHTML=emptyBox("list","Sem dieta padrão","Monte a dieta de cada um e a lista sai daqui.",emptyBtn("tab",'data-tab="dieta"',"Montar a dieta"));return;}
  const list=dietShopping(fd.days,fd.who),chk=i=>fd.off[i.id]!=null?!fd.off[i.id]:i.state!=="na lista",n=list.filter(chk).length;
  el.innerHTML=`<div class="row" style="gap:8px 16px"><div class="pills" role="group" aria-label="Para quantos dias">${[3,7,14].map(d=>`<button type="button" class="pill" data-act="fddays" data-d="${d}" aria-pressed="${fd.days===d}">${d} dias</button>`).join("")}</div>
    <div class="pills" role="group" aria-label="Dieta de quem">${[["casal","Os dois"],["eu","Só eu"]].map(([k,t])=>`<button type="button" class="pill" data-act="fdwho" data-w="${k}" aria-pressed="${fd.who===k}">${t}</button>`).join("")}</div></div>
    ${list.length?`<div>${list.map(i=>`<div class="item"><input type="checkbox" id="fd-${esc(i.id)}" data-fd="${esc(i.id)}"${chk(i)?" checked":""}><label class="txt" for="fd-${esc(i.id)}"><span class="nm">${esc(i.name)}</span><span class="q">${esc(i.qty)} · ${esc(i.cat)}${i.state==="na lista"?" · já está na lista":i.state==="comprado"?" · comprado antes, volta para a lista":""}</span></label></div>`).join("")}</div>
    <div><button class="btn" type="button" data-act="fdadd"${n?"":" disabled"}>${n?`Adicionar ${n} ${n===1?"item":"itens"} à lista`:"Nada marcado"}</button></div>`:`<p class="empty">${fd.who==="eu"?"Sua dieta padrão está vazia.":"A dieta padrão está vazia."}</p>`}`;}
document.addEventListener("change",e=>{const c=e.target.closest("[data-fd]");if(!c)return;S.fd.off[c.dataset.fd]=!c.checked;renderFromDiet();const n=document.getElementById("fd-"+c.dataset.fd);if(n)n.focus();});
/* preço digitado: "12,50", "R$ 1.234,56" ou "12.5" → número; vazio → null; inválido → NaN */
function parsePrice(v,dec=2){let s=String(v==null?"":v).replace(/r\$|\s/gi,"");if(!s)return null;
  if(s.includes(","))s=s.replace(/\./g,"").replace(",",".");if(!/^\d*\.?\d*$/.test(s))return NaN;
  const n=parseFloat(s);return isFinite(n)&&n>=0?+n.toFixed(dec):NaN;}
/* quantidade digitada: "2" ou "0,755" (kg); vazio → 1; zero ou inválido → NaN */
const parseUnits=v=>{const n=parsePrice(v,3);return n==null?1:n>0&&n<=9999?n:NaN;};
const unitsTxt=n=>String(n==null?1:n).replace(".",",");
/* total do item: valor unitário × quantidade */
const lineTotal=i=>i.price==null||isNaN(i.price)?null:Math.round(i.price*(i.units==null?1:i.units)*100)/100;
const priceTxt=n=>n==null?"":n.toFixed(2).replace(".",",");
/* total: o que já está no carrinho (comprados) e a lista toda; S.priceDraft é o que está sendo digitado: {id:{price,units}} */
function renderShopTotal(){const el=$("#shop-total");if(!el)return;
  const items=Object.entries(S.shop).map(([id,v])=>({id,...v,...(S.priceDraft&&S.priceDraft[id])}));
  const priced=items.filter(i=>i.price!=null&&!isNaN(i.price)),sum=l=>l.reduce((a,i)=>a+lineTotal(i),0);
  items.forEach(i=>{const e=document.getElementById("lt-"+i.id),t=lineTotal(i);if(e)e.textContent=t==null?"":brl(t);});
  const cart=priced.filter(i=>i.bought),miss=items.filter(i=>i.price==null||isNaN(i.price)).length;
  const local=(S.shopPriceOk===false?`<p class="muted small">Os preços estão só neste celular. Para os dois verem os mesmos preços, rode o compras_preco.sql no Supabase.</p>`:"")
    +(S.shopUnitsOk===false?`<p class="muted small">As quantidades estão só neste celular. Para os dois verem as mesmas, rode o compras_quantidade.sql no Supabase.</p>`:"");
  if(!items.length){el.innerHTML="";return;}
  el.innerHTML=priced.length?`<div class="shop-tot"><div class="stat"><span class="muted small">No carrinho${cart.length?" · "+cart.length+(cart.length===1?" item":" itens"):""}</span><b class="tnum" id="shop-cart">${brl(sum(cart))}</b></div>
    <div class="stat r"><span class="muted small">Lista toda</span><b class="tnum" id="shop-all">${brl(sum(priced))}</b></div></div>
    ${miss?`<p class="muted small">${miss} ${miss===1?"item ainda sem preço":"itens ainda sem preço"}.</p>`:""}${local}`
    :`<p class="muted small">Coloque a quantidade e o valor unitário de cada item e o total da compra vai somando aqui.</p>${local}`;}
function renderCompras(){
  renderFromDiet();
  const items=Object.entries(S.shop).map(([id,v])=>({id,...v}));
  const done=items.filter(i=>i.bought).length;
  $("#shop-count").textContent=items.length?done+" de "+items.length+" comprados":"";
  $("#shop-bar").style.width=items.length?(done/items.length*100).toFixed(0)+"%":"0%";
  document.querySelectorAll("#seg button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.f===S.filter?"true":"false"));
  const nw=$("#newweek");nw.textContent=S.confirmWeek?"Confirmar: desmarcar tudo":"Nova semana";nw.disabled=!done;
  renderShopTotal();
  const hist=pricesByItem();renderPrices(hist);
  /* digitando preço ou quantidade: não redesenha a lista (perderia o que está sendo digitado) */
  const ae=document.activeElement;if(ae&&ae.matches&&ae.matches("#shop .buy input"))return;
  if(!items.length){$("#shop").innerHTML=`<p class="empty">A lista está vazia.</p><div><button class="btn" type="button" data-act="genlist">Gerar lista da semana para o casal</button></div>`;return;}
  const vis=items.filter(i=>S.filter==="todos"||(S.filter==="faltam"?!i.bought:i.bought));
  if(!vis.length){$("#shop").innerHTML=`<p class="empty">${S.filter==="faltam"?"Tudo comprado. Boa!":"Nada marcado como comprado ainda."}</p>`;return;}
  const cats=CATS.concat(items.map(i=>i.cat).filter(c=>c&&!CATS.includes(c)).filter((c,i,a)=>a.indexOf(c)===i));
  $("#shop").innerHTML=cats.map(c=>{const l=vis.filter(i=>(i.cat||"Outros")===c).sort((x,y)=>x.name.localeCompare(y.name,"pt-BR"));if(!l.length)return"";
    return `<div class="grp"><h3>${esc(c)}</h3>${l.map(i=>`<div class="item shop-it${i.bought?" done":""}"><input type="checkbox" id="c-${esc(i.id)}" data-shop="${esc(i.id)}"${i.bought?" checked":""}><label class="txt" for="c-${esc(i.id)}"><span class="nm">${esc(i.name)}</span><span class="q">${[i.qty,i.note,i.bought&&i.by&&S.people[i.by]?"comprado por "+S.people[i.by].name:""].filter(Boolean).map(esc).join(" · ")}</span></label><button class="x" type="button" data-act="delitem" data-id="${esc(i.id)}" aria-label="Remover ${esc(i.name)}">×</button>
      <div class="buy"><label>Qtd.<input type="text" class="units tnum" inputmode="decimal" enterkeyhint="done" autocomplete="off" data-units="${esc(i.id)}" value="${unitsTxt(i.units)}" aria-label="Quantidade de ${esc(i.name)}"></label><label><span aria-hidden="true">× R$</span><input type="text" class="price tnum" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="0,00" data-price="${esc(i.id)}" value="${priceTxt(i.price)}" aria-label="Valor unitário de ${esc(i.name)}"></label><b class="tnum" id="lt-${esc(i.id)}">${lineTotal(i)==null?"":brl(lineTotal(i))}</b></div>${priceLine(i,hist.get(i.id))}</div>`).join("")}</div>`;}).join("");
}
function mealRowHTML(m){return `<div class="mrow" data-id="${esc(m.id||"")}"><input type="text" class="m-name" value="${esc(m.name)}" aria-label="Nome da refeição" placeholder="Nome"><input type="time" class="m-time" value="${esc(m.time)}" aria-label="Horário padrão"><label class="sw"><input type="checkbox" class="m-rem"${m.remind?" checked":""}><span>Lembrar</span></label><button type="button" class="x" data-act="delmeal" aria-label="Remover refeição">×</button></div>`;}
function renderMealRows(){$("#mealrows").innerHTML=(S.meals[S.sel]||[]).map(mealRowHTML).join("");S.delIds=[];S.dirtyMeals=false;}
function renderAjustes(){
  renderPush();renderCapture();
  $("#appver").textContent=APP_VERSION;if(S.tab==="ajustes")imgAllState();
  const p=S.sel,per=S.people[p];
  if(!$("#pf").contains(document.activeElement)){$("#pf-name").value=per.name||"";$("#pf-h").value=per.height||"";$("#pf-goal").value=per.goal?String(per.goal).replace(".",","):"";$("#pf-kcal").value=per.kcal||"";$("#pf-prot").value=per.protein||"";$("#pf-carb").value=per.carbs||"";$("#pf-fat").value=per.fat||"";}
  const sig=p+"|"+JSON.stringify(S.meals[p]);
  if(sig!==S.mealSig&&!S.dirtyMeals&&!$("#mf").contains(document.activeElement)){S.mealSig=sig;renderMealRows();}
  $("#topic").textContent=per.topic||"Sem código. Confira o script do banco de dados.";
  $("#ntfylink").href=per.topic?"ntfy://ntfy.sh/"+per.topic:"#";
  $("#meName").textContent=S.people[S.sel].name;
  if(S.calcFor!==S.sel)calcInit();else if(!$("#cf").contains(document.activeElement))calcRender();
  renderAjustes2();renderCouple();
  $("#installbtn").hidden=!S.installEvt;
  $("#installhint").textContent=S.installEvt?"":(window.matchMedia("(display-mode: standalone)").matches?"App instalado.":"Para instalar: menu ⋮ do Chrome, depois Instalar app (ou Adicionar à tela inicial).");
}

/* ---------- ações ---------- */
const ACT={
  grp(b){const g=b.dataset.g;
    /* tocar de novo no grupo em que já está volta ao topo; trocar de grupo volta para onde parou */
    if(grpOf(S.tab)===g&&!S.exv){window.scrollTo({top:0,behavior:"smooth"});return;}
    goTab(g==="hoje"?"hoje":(S.subs[g]||GROUPS[g][0][0]));},
  tab(b){if(b.dataset.tab==="ajustes"&&S.tab==="ajustes"&&S.aj){ACT.ajback();return;}if(b.dataset.tab===S.tab&&!S.exv){window.scrollTo({top:0,behavior:"smooth"});return;}goTab(b.dataset.tab);},
  goimport(){S.tab="receitas";store();renderAll();const d=$("#rc-box");if(d)d.open=true;setTimeout(()=>{const e=$("#rc-import");if(e)e.scrollIntoView({behavior:"smooth"});},50);},
  /* Ajustes: lista de seções; cada uma abre só os seus cartões */
  ajgo(b){const k=b.dataset.to;if(k==="dados"){S.aj=null;goTab("backup");return;}tabScroll.ajustes=window.scrollY;S.aj=k;store();renderAjSec();window.scrollTo({top:0});},
  /* abre uma seção dos Ajustes vindo de outra tela */
  ajopen(b){S.aj=b.dataset.to;goTab("ajustes");},
  ajback(){if(S.tab==="backup"){goTab("ajustes");return;}S.aj=null;store();renderAjSec();window.scrollTo({top:tabScroll.ajustes||0});},
  filter(b){S.filter=b.dataset.f;renderCompras();},
  both(){S.both=!S.both;store();renderReceitas();},
  rtype(b){S.rtype=b.dataset.t;renderReceitas();},
  async delw(b){const d=b.dataset.d,i=OQ.findIndex(o=>o.table==="weights"&&o.row&&o.row.person===S.sel&&o.row.date===d);
    if(i>=0){const op=OQ.splice(i,1)[0];oqSave();applyPending();sched();toastUndo("Peso de "+fmtDM(d)+" removido.",()=>{OQ.push(op);oqSave();applyPending();sched();});return;}
    const w=S.weights.find(x=>x.person===S.sel&&x.date===d);if(!w)return;
    if(await omut({table:"weights",op:"delete",loader:"weights",eq:{person:S.sel,date:d}},null,true))
      toastUndo("Peso de "+fmtDM(d)+" apagado.",()=>omut({table:"weights",op:"upsert",loader:"weights",conflict:"person,date",row:{person:w.person,date:d,kg:w.kg}},"Desfeito.",true));},
  async dellog(b){const x=S.logAll.find(y=>String(y.id)===b.dataset.id),msg=(x?x.name:"Refeição")+" removida.";
    if(delPending(b.dataset.id,msg))return;await delUndo("meal_log",{id:b.dataset.id},["log"],msg);},
  regslot(b){const sl=(S.meals[S.sel]||[]).find(x=>String(x.id)===b.dataset.id);if(!sl)return;fillSlotSelect();$("#lf-slot").value=sl.id;$("#lf-carb").value="";$("#lf-fat").value="";$("#lf-time").value=nowHM();$("#lf-name").value=sl.name;$("#lf-kcal").value="";$("#lf-prot").value="";
    {const it=dietOf(S.sel,sl.name);if(it.length){const t=dietSum(it);$("#lf-name").value=dietTxt(it);$("#lf-kcal").value=Math.round(t.kcal);$("#lf-prot").value=r1(t.prot);$("#lf-carb").value=r1(t.carb);$("#lf-fat").value=r1(t.fat);toast("Preenchi com o plano. Mude o que comeu diferente e registre.");}}$("#lf-name").value=$("#lf-name").value||sl.name;openSheet("sh-meal");setTimeout(()=>$("#lf-kcal").focus({preventScroll:true}),80);},
  async applykcal(b){if(await mut(S.sb.from("people").update({kcal:+b.dataset.k}).eq("id",S.sel),["people"],"Meta ajustada para "+b.dataset.k+" kcal."));},
  async delavoid(b){const a=S.people[S.sel].avoid.slice();a.splice(+b.dataset.i,1);await mut(S.sb.from("people").update({avoid:a}).eq("id",S.sel),["people"]);},
  async ate(b){const r=allRecipes().find(x=>x.id===b.dataset.id);if(!r)return;await omut({table:"meal_log",op:"insert",loader:"log",row:{person:S.sel,date:todayStr(),slot_id:null,name:r.name,kcal:r.kcal,protein:r.prot,carbs:r.carb||0,fat:r.fat||0,eaten_at:nowHM()}},"Registrado para "+S.people[S.sel].name+".");},
  fddays(b){S.fd.days=+b.dataset.d;renderFromDiet();},
  fdwho(b){S.fd.who=b.dataset.w;S.fd.off={};renderFromDiet();},
  async fdadd(){const fd=S.fd,list=dietShopping(fd.days,fd.who).filter(i=>fd.off[i.id]!=null?!fd.off[i.id]:i.state!=="na lista");if(!list.length)return;
    const rows=list.map(i=>({id:i.id,name:i.name,qty:i.qty,cat:i.cat,note:"Pela dieta, "+fd.days+" dias",bought:false,bought_by:null,bought_at:null,...unitsCol(i.id,1)}));
    if(await omut({table:"shopping",op:"upsert",conflict:"id",loader:"shopping",row:rows},rows.length+(rows.length===1?" item adicionado":" itens adicionados")+" pela dieta.")){S.fd.off={};S.filter="faltam";renderCompras();}},
  async tolist(b){const r=allRecipes().find(x=>x.id===b.dataset.id);if(!r)return;
    const rows=r.ing.filter(i=>!S.shop[slug(i.n)]).map(i=>({id:slug(i.n),name:i.n,qty:i.q,cat:CATS.includes(i.cat)?i.cat:"Outros",note:"Para: "+r.name,bought:false}));
    const had=r.ing.length-rows.length;
    if(!rows.length){toast("Tudo já estava na lista.");return;}
    await omut({table:"shopping",op:"upsert",conflict:"id",ignore:true,loader:"shopping",row:rows},rows.length+" item(ns) novo(s) na lista"+(had?", "+had+" já estava(m) lá":"")+".");},
  /* funciona sem internet: a remoção entra na fila, e "Desfazer" devolve o item com preço e tudo */
  async delitem(b){const id=b.dataset.id,it=S.shop[id];if(!it)return;const back=shopDbRow(id,it);
    if(!await omut({table:"shopping",op:"delete",loader:"shopping",eq:{id}},null,true))return;
    toastUndo(it.name+" saiu da lista.",()=>omut({table:"shopping",op:"upsert",conflict:"id",loader:"shopping",row:back},"Desfeito.",true));},
  async genlist(){await omut({table:"shopping",op:"upsert",conflict:"id",ignore:true,loader:"shopping",row:DEFAULT_SHOP.map(x=>({id:slug(x[0]),name:x[0],qty:x[1],cat:x[2],note:x[3]||"",bought:false}))},"Lista criada.");},
  async newweek(){
    if(!S.confirmWeek){S.confirmWeek=true;renderCompras();setTimeout(()=>{S.confirmWeek=false;renderCompras();},4000);return;}
    S.confirmWeek=false;await omut({table:"shopping",op:"update",loader:"shopping",row:{bought:false,bought_by:null,bought_at:null},eq:{bought:true}},"Lista pronta para a nova semana.");
  },
  addmeal(){$("#mealrows").insertAdjacentHTML("beforeend",mealRowHTML({id:"",name:"",time:"12:00",remind:true}));S.dirtyMeals=true;const r=document.querySelectorAll(".mrow .m-name");r[r.length-1].focus();},
  delmeal(b){const row=b.closest(".mrow");if(row.dataset.id)S.delIds.push(row.dataset.id);row.remove();S.dirtyMeals=true;},
  async copytopic(){const t=S.people[S.sel].topic;if(!t)return;try{await navigator.clipboard.writeText(t);toast("Código copiado.");}catch(e){toast("Toque e segure no código para copiar.");}},
  async testnotif(){const t=S.people[S.sel].topic;if(!t){toast("Sem código de aviso.");return;}
    try{await fetch("https://ntfy.sh/"+encodeURIComponent(t)+"?title="+encodeURIComponent("A Dois")+"&tags=white_check_mark",{method:"POST",mode:"no-cors",body:"Teste: se você viu isto, os avisos estão funcionando."});toast("Teste enviado. Olhe as notificações do celular.");}catch(e){toast("Sem conexão para enviar o teste.");}},
  async install(){if(!S.installEvt)return;S.installEvt.prompt();try{await S.installEvt.userChoice;}catch(e){}S.installEvt=null;renderAjustes();},
  async logout(){if(OQ.length&&!confirm(OQ.length+" registro(s) feito(s) sem internet ainda não foram enviados. Se sair agora, eles serão perdidos. Sair mesmo assim?"))return;
    try{await S.sb.auth.signOut();}catch(e){}S.me=null;OQ=[];S.hasData=false;
    try{["dad-me","dad-couple","dad-couple-info","dad-queue"].forEach(k=>localStorage.removeItem(k));await offClear(true);Object.keys(localStorage).filter(k=>/^dad-(snap|hist)-/.test(k)).forEach(k=>localStorage.removeItem(k));}catch(e){}location.reload();},
  async netsync(){if(!navigator.onLine){toast("Sem internet. Envio assim que a conexão voltar.");return;}await flushQueue();await refreshAll();renderNet();},
  lgmode(){S.signup=!S.signup;lgModeUI();},
  async copyinvite(){const c=S.couple;if(!c)return;const t="Entre no nosso espaço do A Dois: abra "+location.origin+location.pathname+" , crie sua conta e use o código de convite "+c.invite_code;
    try{if(navigator.share){await navigator.share({title:"A Dois",text:t});return;}}catch(e){if(e&&e.name==="AbortError")return;}
    try{await navigator.clipboard.writeText(t);toast("Convite copiado. Mande para a outra pessoa.");}catch(e){toast("Toque e segure no código para copiar.");}},
  async newinvite(){if(!confirm("Gerar um código novo? O código antigo para de funcionar."))return;
    try{const code=await q(S.sb.rpc("new_couple_invite"));S.couple.invite_code=code;renderCouple();toast("Código novo gerado.");}catch(e){console.error(e);toast("Não consegui gerar o código.");}}
};
