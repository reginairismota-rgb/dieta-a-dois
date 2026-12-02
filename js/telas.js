/* A Dois · Desenho das telas principais (Início, Refeições, Corpo, Receitas, Compras, Ajustes) e ações gerais.
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
/* ---------- render ---------- */
let pend=false;function sched(){if(pend)return;pend=true;requestAnimationFrame(()=>{pend=false;renderAll();});}
function renderAll(){
  if($("#app").hidden)return;
  if(S.me)S.sel=S.me;
  document.body.className=S.sel==="a"?"pa":"pb";
  renderWho();renderNet();renderHoje();renderHojeTreino();renderNos();renderAgenda();fillPick();renderTreino();renderHistorico();renderStTreinos();renderBackup();renderPeso();renderReceitas();renderCompras();renderAjustes();renderFin();renderDiet();
  const grp=grpOf(S.tab);S.subs[grp]=S.tab;
  const subs=GROUPS[grp];$("#subnav").hidden=subs.length<2||!!S.exv;
  if(subs.length>1)$("#subnav").innerHTML=subs.map(([k,n])=>`<button type="button" data-act="tab" data-tab="${k}" aria-pressed="${S.tab===k}"${S.tab===k?' aria-current="page"':""}>${n}</button>`).join("");
  document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("on",t.id==="tab-"+S.tab));
  document.querySelectorAll("nav.tabs button").forEach(b=>{if(b.dataset.g===grp)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
  $("nav.tabs [data-g=dieta]").classList.toggle("nw",S.dot);
}
function renderWho(){
  $("#who").innerHTML=`<span class="me-tag" title="Este celular está no espaço de ${esc(S.people[S.sel].name)}"><i class="dot-${S.sel}" aria-hidden="true"></i>${esc(S.people[S.sel].name)}</span>`;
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
function renderHoje(){
  const p=S.sel,per=S.people[p],s=stats(p),t=totals(p);
  {const tp=typeFor(p,todayStr());$("#today-label").textContent=new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"})+(tp?" · "+tp.name:"");}
  let top;
  if(!s.n){top=`<p class="label">${esc(per.name)}</p><p class="empty">Nenhum peso registrado ainda. Use o formulário “Registrar peso” abaixo para começar.</p>`;}
  else{
    const goalTxt=s.goal?`Meta ${f1(s.goal)} kg, faltam ${f1(Math.max(0,s.toGoal))} kg`:"Defina uma meta em Ajustes, Perfil e metas";
    top=`<p class="label">${esc(per.name)} · peso atual</p>
     <div class="big tnum">${f1(s.last.kg)}<small>kg</small></div>
     <p class="muted">${goalTxt}</p>
     ${s.pct!=null?`<div class="bar" aria-label="Progresso até a meta"><span style="width:${s.pct.toFixed(0)}%"></span></div>`:""}
     <div class="stats">
       <div class="stat"><span class="muted small">Variação</span><b class="tnum">${s.lost>=0?"−":"+"}${f1(Math.abs(s.lost))} kg</b></div>
       <div class="stat"><span class="muted small">Ritmo</span><b class="tnum">${s.rate==null?"—":f1(s.rate)+" kg/sem"}</b></div>
       <div class="stat"><span class="muted small">IMC</span><b class="tnum">${s.bmi?f1(s.bmi):"—"}</b></div>
     </div>`;
  }
  $("#hoje-top").innerHTML=top;
  const k=per.kcal,pr=per.protein,pctK=k?Math.min(100,t.kcal/k*100):0,over=k&&t.kcal>k;
  const mrow=(lab,val,goal,cls,unit)=>`<div class="macro"><div class="row"><span class="tnum"><b>${Math.round(val)}</b>${goal?" de "+goal:""} ${unit}${lab?" · "+lab:""}</span>${goal?`<span class="muted small">${val>=goal?(cls?"meta atingida":"acima em "+Math.round(val-goal)+" kcal"):"faltam "+Math.round(goal-val)+(cls?" g":" kcal")}</span>`:""}</div><div class="bar ${cls}${goal&&val>goal&&!cls?" over":""}"><span style="width:${goal?Math.min(100,val/goal*100).toFixed(0):0}%"></span></div></div>`;
  $("#hoje-day").innerHTML=mrow("",t.kcal,k,"","kcal")+mrow("proteína",t.prot,pr,"c0","g")+mrow("carboidrato",t.carb,per.carbs,"c1","g")+mrow("gordura",t.fat,per.fat,"c2","g")+(k?`<p class="muted small tnum">${Math.round(t.kcal/k*100)}% da meta de calorias${per.carbs||per.fat?"":". Defina as metas de carboidrato e gordura em Mais, Ajustes."}</p>`:`<p class="muted small">Defina as metas em Mais, Ajustes.</p>`);
  const slots=(S.meals[p]||[]).map(m=>({...m,time:effTime(p,m,todayStr())})),now=nowHM(),used=new Set();
  const entry=(x,sl)=>`<div class="ate tnum"><span class="good">Comi às <b>${esc(x.at)}</b></span>${sl?`<span class="muted">${esc(diffTxt(diffMin(x.at,sl.time)))}</span>`:""}<span>${esc(x.name)} · ${Math.round(x.kcal)} kcal · P ${Math.round(x.prot)} C ${Math.round(x.carb||0)} G ${Math.round(x.fat||0)}${pendTag(x)}</span><button class="x" type="button" data-act="dellog" data-id="${esc(x.id)}" aria-label="Remover ${esc(x.name)}">×</button></div>`;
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
        return (plan?`<button class="btn sm" type="button" data-act="ateplan" data-id="${esc(sl.id)}">Comi o plano</button>`:"")+repBtn+`<button class="btn sm ghost" type="button" data-act="regslot" data-id="${esc(sl.id)}">${plan||rp?"Outra coisa":"Registrar"}</button>`;})()}</div></li>`;}).join(""):`<li class="empty">Nenhuma refeição no plano. Crie em Ajustes, Horários das refeições.</li>`;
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
  if(!ws.length){$("#chart").innerHTML=`<p class="empty">Registre o primeiro peso na aba Início para ver o gráfico.</p>`;$("#legend").innerHTML="";}
  else{
    const W=640,H=260,L=46,R=50,T=14,B=30;
    const ds=ws.map(x=>dayNum(x.date)),minD=Math.min(...ds),maxD=Math.max(...ds,dayNum(todayStr()),minD+14),span=maxD-minD;
    const vals=ws.map(x=>x.kg);{const g=S.people[S.sel].goal;if(g)vals.push(g);}
    const mn=Math.min(...vals),mx=Math.max(...vals),step=niceTicks(mn,mx);
    const lo=Math.floor((mn-.5)/step)*step;let hi=Math.ceil((mx+.5)/step)*step;if(hi-lo<step*2)hi=lo+step*2;
    const X=d=>L+(d-minD)/span*(W-L-R),Y=v=>T+(hi-v)/(hi-lo)*(H-T-B);
    let g="";
    for(let v=lo;v<=hi+1e-9;v+=step){g+=`<line class="grid" x1="${L}" x2="${W-R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="${L-8}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end">${v}</text>`;}
    for(let i=0;i<=4;i++){const d=minD+Math.round(span*i/4);g+=`<text x="${X(d).toFixed(1)}" y="${H-8}" text-anchor="${i===0?"start":i===4?"end":"middle"}">${fmtDM(dayStr(d))}</text>`;}
    const q2=S.sel,goal=S.people[q2].goal;
    if(goal)g+=`<line class="g${q2}" x1="${L}" x2="${W-R}" y1="${Y(goal).toFixed(1)}" y2="${Y(goal).toFixed(1)}"/><text class="v${q2}" x="${L+4}" y="${(Y(goal)-5).toFixed(1)}">meta ${f1(goal)}</text>`;
    if(ws.length>1)g+=`<polyline class="l${q2}" points="${ws.map(x=>X(dayNum(x.date)).toFixed(1)+","+Y(x.kg).toFixed(1)).join(" ")}"/>`;
    ws.forEach((x,i)=>{g+=`<circle class="c${q2}" cx="${X(dayNum(x.date)).toFixed(1)}" cy="${Y(x.kg).toFixed(1)}" r="${i===ws.length-1?5.5:3.5}"/>`;});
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
  $("#avoid-help").textContent=S.both?"Cozinhando para os dois: também escondo o que "+other+" não come.":"Alergias e alimentos que "+S.people[S.sel].name+" não come. As receitas abaixo já escondem tudo isso.";
  $("#bothbtn").setAttribute("aria-pressed",S.both?"true":"false");
  document.querySelectorAll("[data-act=rtype]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.t===S.rtype?"true":"false"));
  $("#avoid").innerHTML=own.length?own.map((a,i)=>`<span class="tag">${esc(a)}<button class="x" type="button" data-act="delavoid" data-i="${i}" aria-label="Remover ${esc(a)}">×</button></span>`).join(""):`<span class="empty">Nada na lista.</span>`;
  const tf=r=>S.rtype==="todas"||r.tipo===S.rtype,all=visibleRecipes(allRecipes()).filter(tf);
  $("#rcp-list").innerHTML=all.map(rcpCard).join("")||`<p class="empty">Todas as receitas foram escondidas pela lista de itens que não entram.</p>`;
  $("#rcp-count").textContent=all.length+" receitas";
}
function renderCompras(){
  const items=Object.entries(S.shop).map(([id,v])=>({id,...v}));
  const done=items.filter(i=>i.bought).length;
  $("#shop-count").textContent=items.length?done+" de "+items.length+" comprados":"";
  $("#shop-bar").style.width=items.length?(done/items.length*100).toFixed(0)+"%":"0%";
  document.querySelectorAll("#seg button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.f===S.filter?"true":"false"));
  const nw=$("#newweek");nw.textContent=S.confirmWeek?"Confirmar: desmarcar tudo":"Nova semana";nw.disabled=!done;
  if(!items.length){$("#shop").innerHTML=`<p class="empty">A lista está vazia.</p><div><button class="btn" type="button" data-act="genlist">Gerar lista da semana para o casal</button></div>`;return;}
  const vis=items.filter(i=>S.filter==="todos"||(S.filter==="faltam"?!i.bought:i.bought));
  if(!vis.length){$("#shop").innerHTML=`<p class="empty">${S.filter==="faltam"?"Tudo comprado. Boa!":"Nada marcado como comprado ainda."}</p>`;return;}
  const cats=CATS.concat(items.map(i=>i.cat).filter(c=>c&&!CATS.includes(c)).filter((c,i,a)=>a.indexOf(c)===i));
  $("#shop").innerHTML=cats.map(c=>{const l=vis.filter(i=>(i.cat||"Outros")===c).sort((x,y)=>x.name.localeCompare(y.name,"pt-BR"));if(!l.length)return"";
    return `<div class="grp"><h3>${esc(c)}</h3>${l.map(i=>`<div class="item${i.bought?" done":""}"><input type="checkbox" id="c-${esc(i.id)}" data-shop="${esc(i.id)}"${i.bought?" checked":""}><label class="txt" for="c-${esc(i.id)}"><span class="nm">${esc(i.name)}</span><span class="q">${[i.qty,i.note,i.bought&&i.by&&S.people[i.by]?"comprado por "+S.people[i.by].name:""].filter(Boolean).map(esc).join(" · ")}</span></label><button class="x" type="button" data-act="delitem" data-id="${esc(i.id)}" aria-label="Remover ${esc(i.name)}">×</button></div>`).join("")}</div>`;}).join("");
}
function mealRowHTML(m){return `<div class="mrow" data-id="${esc(m.id||"")}"><input type="text" class="m-name" value="${esc(m.name)}" aria-label="Nome da refeição" placeholder="Nome"><input type="time" class="m-time" value="${esc(m.time)}" aria-label="Horário padrão"><label class="sw"><input type="checkbox" class="m-rem"${m.remind?" checked":""}><span>Lembrar</span></label><button type="button" class="x" data-act="delmeal" aria-label="Remover refeição">×</button></div>`;}
function renderMealRows(){$("#mealrows").innerHTML=(S.meals[S.sel]||[]).map(mealRowHTML).join("");S.delIds=[];S.dirtyMeals=false;}
function renderAjustes(){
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
  grp(b){const g=b.dataset.g;S.exv=null;S.tab=g==="hoje"?"hoje":(S.subs[g]||GROUPS[g][0][0]);if(S.tab==="compras")S.dot=false;store();renderAll();window.scrollTo({top:0});},
  tab(b){S.exv=null;S.tab=b.dataset.tab;if(S.tab==="compras")S.dot=false;store();renderAll();window.scrollTo({top:0});},
  goimport(){S.tab="receitas";store();renderAll();const d=$("#rc-box");if(d)d.open=true;setTimeout(()=>{const e=$("#rc-import");if(e)e.scrollIntoView({behavior:"smooth"});},50);},
  ajgo(b){const e=document.getElementById(b.dataset.to);if(e)e.scrollIntoView({behavior:"smooth",block:"start"});},
  filter(b){S.filter=b.dataset.f;renderCompras();},
  both(){S.both=!S.both;store();renderReceitas();},
  rtype(b){S.rtype=b.dataset.t;renderReceitas();},
  async delw(b){const d=b.dataset.d,i=OQ.findIndex(o=>o.table==="weights"&&o.row.person===S.sel&&o.row.date===d);
    if(i>=0){const op=OQ.splice(i,1)[0];oqSave();applyPending();sched();toastUndo("Peso de "+fmtDM(d)+" removido.",()=>{OQ.push(op);oqSave();applyPending();sched();});return;}
    await delUndo("weights",{person:S.sel,date:d},["weights"],"Peso de "+fmtDM(d)+" apagado.");},
  async dellog(b){const x=S.logAll.find(y=>String(y.id)===b.dataset.id),msg=(x?x.name:"Refeição")+" removida.";
    if(delPending(b.dataset.id,msg))return;await delUndo("meal_log",{id:b.dataset.id},["log"],msg);},
  regslot(b){const sl=(S.meals[S.sel]||[]).find(x=>String(x.id)===b.dataset.id);if(!sl)return;S.tab="refeicoes";renderAll();$("#lf-slot").value=sl.id;$("#lf-carb").value="";$("#lf-fat").value="";$("#lf-time").value=nowHM();$("#lf-name").value=sl.name;$("#lf-kcal").value="";$("#lf-prot").value="";
    {const it=dietOf(S.sel,sl.name);if(it.length){const t=dietSum(it);$("#lf-name").value=dietTxt(it);$("#lf-kcal").value=Math.round(t.kcal);$("#lf-prot").value=r1(t.prot);$("#lf-carb").value=r1(t.carb);$("#lf-fat").value=r1(t.fat);toast("Preenchi com o plano. Mude o que comeu diferente e registre.");}}$("#lf").scrollIntoView({behavior:"smooth",block:"center"});$("#lf-kcal").focus({preventScroll:true});},
  async applykcal(b){if(await mut(S.sb.from("people").update({kcal:+b.dataset.k}).eq("id",S.sel),["people"],"Meta ajustada para "+b.dataset.k+" kcal."));},
  async delavoid(b){const a=S.people[S.sel].avoid.slice();a.splice(+b.dataset.i,1);await mut(S.sb.from("people").update({avoid:a}).eq("id",S.sel),["people"]);},
  async ate(b){const r=allRecipes().find(x=>x.id===b.dataset.id);if(!r)return;await omut({table:"meal_log",op:"insert",loader:"log",row:{person:S.sel,date:todayStr(),slot_id:null,name:r.name,kcal:r.kcal,protein:r.prot,carbs:r.carb||0,fat:r.fat||0,eaten_at:nowHM()}},"Registrado para "+S.people[S.sel].name+".");},
  async tolist(b){const r=allRecipes().find(x=>x.id===b.dataset.id);if(!r)return;
    const rows=r.ing.filter(i=>!S.shop[slug(i.n)]).map(i=>({id:slug(i.n),name:i.n,qty:i.q,cat:CATS.includes(i.cat)?i.cat:"Outros",note:"Para: "+r.name,bought:false}));
    const had=r.ing.length-rows.length;
    if(!rows.length){toast("Tudo já estava na lista.");return;}
    await mut(S.sb.from("shopping").upsert(rows,{onConflict:oc("id"),ignoreDuplicates:true}),["shopping"],rows.length+" item(ns) novo(s) na lista"+(had?", "+had+" já estava(m) lá":"")+".");},
  async delitem(b){const it=S.shop[b.dataset.id];await delUndo("shopping",{id:b.dataset.id},["shopping"],(it?it.name:"Item")+" saiu da lista.");},
  async genlist(){await mut(S.sb.from("shopping").upsert(DEFAULT_SHOP.map(x=>({id:slug(x[0]),name:x[0],qty:x[1],cat:x[2],note:x[3]||"",bought:false})),{onConflict:oc("id"),ignoreDuplicates:true}),["shopping"],"Lista criada.");},
  async newweek(){
    if(!S.confirmWeek){S.confirmWeek=true;renderCompras();setTimeout(()=>{S.confirmWeek=false;renderCompras();},4000);return;}
    S.confirmWeek=false;await mut(S.sb.from("shopping").update({bought:false,bought_by:null,bought_at:null}).eq("bought",true),["shopping"],"Lista pronta para a nova semana.");
  },
  addmeal(){$("#mealrows").insertAdjacentHTML("beforeend",mealRowHTML({id:"",name:"",time:"12:00",remind:true}));S.dirtyMeals=true;const r=document.querySelectorAll(".mrow .m-name");r[r.length-1].focus();},
  delmeal(b){const row=b.closest(".mrow");if(row.dataset.id)S.delIds.push(row.dataset.id);row.remove();S.dirtyMeals=true;},
  async copytopic(){const t=S.people[S.sel].topic;if(!t)return;try{await navigator.clipboard.writeText(t);toast("Código copiado.");}catch(e){toast("Toque e segure no código para copiar.");}},
  async testnotif(){const t=S.people[S.sel].topic;if(!t){toast("Sem código de aviso.");return;}
    try{await fetch("https://ntfy.sh/"+encodeURIComponent(t)+"?title="+encodeURIComponent("A Dois")+"&tags=white_check_mark",{method:"POST",mode:"no-cors",body:"Teste: se você viu isto, os avisos estão funcionando."});toast("Teste enviado. Olhe as notificações do celular.");}catch(e){toast("Sem conexão para enviar o teste.");}},
  async install(){if(!S.installEvt)return;S.installEvt.prompt();try{await S.installEvt.userChoice;}catch(e){}S.installEvt=null;renderAjustes();},
  async logout(){if(OQ.length&&!confirm(OQ.length+" registro(s) feito(s) sem internet ainda não foram enviados. Se sair agora, eles serão perdidos. Sair mesmo assim?"))return;
    try{await S.sb.auth.signOut();}catch(e){}S.me=null;OQ=[];
    try{["dad-me","dad-couple","dad-couple-info","dad-queue"].forEach(k=>localStorage.removeItem(k));Object.keys(localStorage).filter(k=>k.startsWith("dad-snap-")).forEach(k=>localStorage.removeItem(k));}catch(e){}location.reload();},
  async netsync(){if(!navigator.onLine){toast("Sem internet. Envio assim que a conexão voltar.");return;}await flushQueue();await refreshAll();renderNet();},
  lgmode(){S.signup=!S.signup;lgModeUI();},
  async copyinvite(){const c=S.couple;if(!c)return;const t="Entre no nosso espaço do A Dois: abra "+location.origin+location.pathname+" , crie sua conta e use o código de convite "+c.invite_code;
    try{if(navigator.share){await navigator.share({title:"A Dois",text:t});return;}}catch(e){if(e&&e.name==="AbortError")return;}
    try{await navigator.clipboard.writeText(t);toast("Convite copiado. Mande para a outra pessoa.");}catch(e){toast("Toque e segure no código para copiar.");}},
  async newinvite(){if(!confirm("Gerar um código novo? O código antigo para de funcionar."))return;
    try{const code=await q(S.sb.rpc("new_couple_invite"));S.couple.invite_code=code;renderCouple();toast("Código novo gerado.");}catch(e){console.error(e);toast("Não consegui gerar o código.");}}
};
