/* A Dois · Calendário, tipos de dia, Nós, cronômetro de descanso e ajustes de dias e lembretes.
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
/* ---------- calendário, tipos de dia e treinos ---------- */
const DOW=["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];
const dowOf=s=>new Date(dayNum(s)*864e5).getUTCDay();
const EXC=window.EX_CATALOG||[],EXB=window.EX_BASE||"";
const exByKey=k=>EXC.find(e=>e.k===k);
/* ---------- imagem de referência de exercícios sem item do catálogo (digitados à mão ou vindos de CSV) ----------
   compara as palavras do nome com o nome e os apelidos (a) de cada item; empate fica com o mais comum (primeiro da lista) */
const EX_STOP=new Set("a o e as os de da do das dos com sem no na nos nas em ao aos para pela pelo por um uma".split(" "));
const exToks=s=>norm(s).replace(/\(.*?\)/g," ").replace(/[^a-z0-9]+/g," ").split(" ").filter(w=>w&&!EX_STOP.has(w)).map(w=>w.length>5&&w.endsWith("es")?w.slice(0,-2):w.length>3&&w.endsWith("s")?w.slice(0,-1):w);
let exIdx=null;const exGuessMemo=new Map();
function exGuess(name){
  const k=norm(name||"");if(!k)return null;if(exGuessMemo.has(k))return exGuessMemo.get(k);
  if(!exIdx)exIdx=EXC.map(e=>({e,c:[e.n,norm(e.n).replace(/\s*\(.*?\)\s*/g," ")].concat(e.a||[]).map(x=>({full:norm(x).trim(),t:new Set(exToks(x))}))}));
  const q=exToks(name),qs=new Set(q);let best=null,bs=0;
  if(q.length)for(const {e,c} of exIdx)for(const x of c){
    let sc;if(x.full===k)sc=2;else{let n=0;x.t.forEach(w=>{if(qs.has(w))n++;});sc=x.t.size?2*n/(qs.size+x.t.size):0;}
    if(sc>bs){bs=sc;best=e;}}
  const r=bs>=0.6?best:null;exGuessMemo.set(k,r);return r;}
/* imagem escolhida à mão: coluna img_key do exercício do treino (exercicio_imagem.sql); sem ela, guardada neste celular. "-" = sem imagem */
const exImgKey=()=>"dad-eximg-"+(S.couple?S.couple.id:"single");
function localExImgs(){try{const o=JSON.parse(localStorage.getItem(exImgKey())||"{}");return o&&typeof o==="object"?o:{};}catch(e){return{};}}
function localExImgSet(id,v){try{const o=localExImgs();if(v==null)delete o[id];else o[id]=v;localStorage.setItem(exImgKey(),JSON.stringify(o));}catch(e){}}
function exPinned(ex){
  if(ex.id!=null){const v=ex.img||(!ex.hj&&localExImgs()[ex.id]);if(v)return v;}
  /* telas do histórico: usa a escolha feita no treino para o mesmo exercício */
  const k=skey(ex),lo=localExImgs();
  for(const p of ["a","b"])for(const pl of S.plans[p]||[])for(const x of pl.exs){const v=x.img||lo[x.id];if(v&&skey(x)===k)return v;}
  return null;}
/* o item do catálogo que dá imagem (e grupo) ao exercício: escolhido à mão → do catálogo → pelo nome */
function exMetaFor(ex){if(!ex)return null;const pin=exPinned(ex);if(pin==="-")return null;
  return (pin&&exByKey(pin))||exByKey(ex.key)||exGuess(ex.name);}
/* cardio (esteira, bicicleta, corda…): a série guarda o tempo em minutos em reps e a distância em km em kg.
   Os do grupo Cardio feitos com carga (marretada, medicine ball, thruster, arremesso) continuam em kg × repetições. */
const CARDIO_LOAD=new Set(["ex308","ex309","ex310","ex311"]),CARDIO_RE=/\b(esteira|corrida|correr|caminhada|bicicleta|bike|eliptico|ergometrica|transport|spinning|pedal\w*|trote|natacao|cardio|aerobico)\b/;
const cardioMemo=new Map();
function isCardio(x){
  const e=exByKey(x.key);if(e)return e.g==="Cardio"&&!CARDIO_LOAD.has(e.k);
  const n=norm(x.name||"");if(cardioMemo.has(n))return cardioMemo.get(n);
  const g=exGuess(n),v=g?g.g==="Cardio"&&!CARDIO_LOAD.has(g.k)&&(CARDIO_RE.test(n)||[g.n].concat(g.a||[]).some(a=>norm(a)===n)):CARDIO_RE.test(n);
  cardioMemo.set(n,v);return v;}
const kmTxt=n=>String(Math.round(n*100)/100).replace(".",",")+" km";
/* uma série por extenso: "40 kg × 10" ou, no cardio, "30 min · 5 km" */
const setTxt=s=>isCardio(s)?[s.reps?fmtDur(s.reps):"",s.kg?kmTxt(s.kg):""].filter(Boolean).join(" · ")||"0 min":kgTxt(s.kg)+" kg × "+s.reps;
/* a meta do exercício no treino: "3 × 12" ou "20 min" */
const goalTxt=x=>isCardio(x)?(x.sets>1?x.sets+" × ":"")+fmtDur(x.reps):x.sets+" × "+x.reps;
const setVol=s=>isCardio(s)?0:s.kg*s.reps;
function cardioSum(l){const c=l.filter(isCardio),min=c.reduce((a,s)=>a+s.reps,0),km=c.reduce((a,s)=>a+s.kg,0);return{n:c.length,min,km,txt:[min?fmtDur(min):"",km?kmTxt(km):""].filter(Boolean).join(" · ")};}
const skey=x=>x.key||("n:"+x.name);
const mmss=n=>Math.floor(n/60)+":"+pad(n%60);
const kgTxt=n=>String(Math.round(n*10)/10).replace(".",",");
const fmtLong=s=>new Date(dayNum(s)*864e5).toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long",timeZone:"UTC"});
function typeFor(p,date){const id=(S.over[p]||{})[date]||(S.week[p]||{})[dowOf(date)];return (S.dayTypes[p]||[]).find(t=>t.id===id)||null;}
function typeIdx(p,t){return t?Math.max(0,(S.dayTypes[p]||[]).findIndex(x=>x.id===t.id)):0;}
function effTime(p,m,date){const t=typeFor(p,date);return (t&&S.mealTimes[t.id]&&S.mealTimes[t.id][m.id])||m.time;}
function groupSets(list){const g=new Map();list.slice().sort((a,b)=>a.at<b.at?-1:a.at>b.at?1:0).forEach(s=>{const k=skey(s);if(!g.has(k))g.set(k,{name:s.name,key:s.key,sets:[]});g.get(k).sets.push(s);});return [...g.values()];}
function lastTime(p,key,name,before){
  const k=key||("n:"+name),rows=S.sets.filter(s=>s.person===p&&skey(s)===k&&s.date<before);if(!rows.length)return null;
  const d=rows.reduce((m,s)=>s.date>m?s.date:m,"");return{date:d,sets:rows.filter(s=>s.date===d).sort((a,b)=>a.no-b.no)};}
/* busca da lista de exercícios: o texto inteiro ou todas as palavras, no nome, grupo, equipamento ou apelidos */
const exHay=e=>e._h||(e._h=norm(e.n+" "+e.g+" "+e.e+" "+(e.a||[]).join(" ")));
function exHit(e,q){const qn=norm(q||""),qt=exToks(q||"");return !qn||exHay(e).includes(qn)||(qt.length>0&&qt.every(w=>exHay(e).includes(w)));}
function exImg(ex){const e=exMetaFor(ex);if(!e)return "";
  return `<div class="exim">${[0,1].slice(0,e.im).map(i=>`<img loading="lazy" decoding="async" src="${EXB}${encodeURIComponent(e.id)}/${i}.jpg" alt="${esc(e.n)}: ${i?"posição final":"posição inicial"}" onerror="this.style.display='none'">`).join("")}</div>`;}
function setHTML(el,key,html){
  if(S.sigs[key]===html)return;
  const a=document.activeElement;if(a&&el.contains(a)&&a.matches("input,select"))return;
  el.innerHTML=html;S.sigs[key]=html;}

async function ensureFrom(d){if(d<S.histFrom){S.histFrom=d;await load("log","sets","sessions","over");}}
async function ensureMonth(y,m){
  const first=y+"-"+pad(m+1)+"-01";
  if(first<S.histFrom){S.histFrom=first;await load("log","sets","sessions","over");}
}

/* Início: os treinos agendados para hoje ou, sem agenda, o treino da vez (o "Próximo" de Meus treinos).
   Com séries hoje, aponta para o treino em que elas foram feitas e o botão vira "Continuar". */
function renderHojeTreino(){
  const p=S.sel,el=$("#hoje-treino"),plans=S.plans[p]||[],today=todayStr(),dw=dowOf(today);
  if(!plans.length){el.hidden=true;return;}
  const sch=(S.wsched[p]||[]).filter(s=>s.dow===dw),todays=S.sets.filter(s=>s.person===p&&s.date===today),done=todays.length;
  el.hidden=false;
  const head=`<div class="row spread"><h2>Treino de hoje</h2>${done?`<span class="muted small tnum">${done} série${done===1?"":"s"} registrada${done===1?"":"s"}</span>`:""}</div>`;
  if(sch.length){
    el.innerHTML=head+sch.map(s=>{const pl=plans.find(x=>x.id===s.plan);return `<div class="row spread"><span><b>${esc(pl?pl.name:"Treino")}</b> <span class="muted small tnum">às ${esc(s.time)}${s.remind?" · com lembrete":""}</span></span>${pl?`<button class="btn sm" type="button" data-act="gotreino" data-id="${esc(pl.id)}">Abrir</button>`:""}</div>`;}).join("");
    return;}
  const act=activeSess(),last=todays.reduce((m,s)=>!m||s.at>m.at?s:m,null);
  const id=[act&&act.plan,last&&last.plan,nextPlanId(p)].find(x=>x&&plans.some(pl=>pl.id===x));
  const pl=plans.find(x=>x.id===id),n=pl.exs.length;
  el.innerHTML=head+`<div class="row spread"><span><b>${esc(pl.name)}</b> <span class="muted small tnum">${done?"em andamento":n+" exercício"+(n===1?"":"s")}</span></span><button class="btn sm" type="button" data-act="gotreino" data-id="${esc(pl.id)}">${done?"Continuar":"Começar"}</button></div>`;
}

function renderAgenda(){
  const p=S.sel,{y,m}=S.cal,first=Date.UTC(y,m,1),lead=new Date(first).getUTCDay(),dim=new Date(Date.UTC(y,m+1,0)).getUTCDate(),today=todayStr();
  $("#cal-title").textContent=new Date(first).toLocaleDateString("pt-BR",{month:"long",year:"numeric",timeZone:"UTC"});
  let cells=DOW.map(d=>`<span class="cal-h">${d}</span>`).join("");
  for(let i=0;i<lead;i++)cells+=`<span></span>`;
  const wSet=new Set(pw(p).map(w=>w.date)),mCnt={},sSet=new Set();
  S.logAll.forEach(x=>{if(x.person===p)mCnt[x.date]=(mCnt[x.date]||0)+1;});
  S.sets.forEach(x=>{if(x.person===p)sSet.add(x.date);});
  for(let d=1;d<=dim;d++){
    const ds=y+"-"+pad(m+1)+"-"+pad(d),t=typeFor(p,ds),i=typeIdx(p,t),ov=!!(S.over[p]||{})[ds];
    const mk=(wSet.has(ds)?`<i class="mk-w"></i>`:"")+(mCnt[ds]?`<i class="mk-m"></i>`:"")+(sSet.has(ds)?`<i class="mk-t"></i>`:"");
    cells+=`<button type="button" class="cal-d t${i%4}${ds===today?" today":""}${ov?" ov":""}" data-act="calday" data-d="${ds}" aria-label="${esc(fmtLong(ds))}${t?", "+esc(t.name):""}" aria-pressed="${ds===S.cal.sel}"><b>${d}</b><span class="tp">${t?esc(t.name.slice(0,5)):""}</span><span class="mks">${mk}</span></button>`;
  }
  $("#calgrid").innerHTML=cells;
  $("#cal-legend").innerHTML=(S.dayTypes[p]||[]).map((t,i)=>`<span class="lg t${i%4}"><i></i>${esc(t.name)}</span>`).join("");
  // detalhe do dia
  const ds=S.cal.sel,t=typeFor(p,ds),ovId=(S.over[p]||{})[ds],types=S.dayTypes[p]||[];
  const meals=(S.meals[p]||[]).map(ml=>{
    const tm=effTime(p,ml,ds),done=S.logAll.filter(x=>x.person===p&&x.date===ds&&x.slot_id===ml.id);
    const st=done.length?`<span class="good">comi às ${esc(done.map(x=>x.at).join(", "))}</span>`:(ds<today?`<span class="muted">sem registro</span>`:ds===today?`<span class="muted">ainda não registrada</span>`:"");
    return `<li><span><b class="tnum">${esc(tm)}</b> ${esc(ml.name)}</span>${st}</li>`;}).join("");
  const extra=S.logAll.filter(x=>x.person===p&&x.date===ds&&!x.slot_id).length;
  const w=pw(p).find(x=>x.date===ds);
  const wk=groupSets(S.sets.filter(x=>x.person===p&&x.date===ds));
  $("#ag-detail").innerHTML=`<h2 class="cap">${esc(fmtLong(ds))}</h2>
    <div><p class="label">Tipo de dia${ovId?" (só esta data)":" (semana padrão)"}</p>
    <div class="row" style="margin-top:6px">${types.map(x=>`<button type="button" class="chip" data-act="setover" data-t="${esc(x.id)}" aria-pressed="${t&&t.id===x.id}">${esc(x.name)}</button>`).join("")||`<span class="empty">Crie tipos em Mais, Ajustes.</span>`}${ovId?`<button type="button" class="btn ghost sm" data-act="clearover">Voltar ao padrão</button>`:""}</div>
    ${info("Muda só este dia. Horários e lembretes seguem o tipo escolhido.")}</div>
    <div><p class="label">Refeições</p><ul class="clean">${meals||`<li class="empty">Sem refeições no plano.</li>`}</ul>${extra?`<p class="muted small">Fora do plano: ${extra} registro${extra>1?"s":""}.</p>`:""}</div>
    ${w?`<p><span class="label">Peso</span> <b class="tnum">${f1(w.kg)} kg</b></p>`:""}
    <div><p class="label">Treino</p>${wk.length?`<ul class="clean">${wk.map(g=>`<li style="align-items:flex-start"><span>${esc(g.name)}</span><span class="muted small tnum" style="text-align:right">${g.sets.map(setTxt).join(" · ")}</span></li>`).join("")}</ul>`:`<p class="empty">Nenhum treino registrado.</p>`}</div>`;
}

/* ----- Nós: peso dos dois ----- */
function drawChart(series){
  const all=series.flatMap(x=>x.ws);if(!all.length)return null;
  const W=640,H=260,L=46,R=50,T=14,B=30;
  const ds=all.map(x=>dayNum(x.date)),minD=Math.min(...ds),maxD=Math.max(...ds,dayNum(todayStr()),minD+14),span=maxD-minD;
  const vals=all.map(x=>x.kg);series.forEach(x=>{const g=S.people[x.p].goal;if(g)vals.push(g);});
  const mn=Math.min(...vals),mx=Math.max(...vals),step=niceTicks(mn,mx);
  const lo=Math.floor((mn-.5)/step)*step;let hi=Math.ceil((mx+.5)/step)*step;if(hi-lo<step*2)hi=lo+step*2;
  const X=d=>L+(d-minD)/span*(W-L-R),Y=v=>T+(hi-v)/(hi-lo)*(H-T-B);
  let g="";
  for(let v=lo;v<=hi+1e-9;v+=step)g+=`<line class="grid" x1="${L}" x2="${W-R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="${L-8}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end">${v}</text>`;
  for(let i=0;i<=4;i++){const d=minD+Math.round(span*i/4);g+=`<text x="${X(d).toFixed(1)}" y="${H-8}" text-anchor="${i===0?"start":i===4?"end":"middle"}">${fmtDM(dayStr(d))}</text>`;}
  series.forEach(({p,ws})=>{
    const goal=S.people[p].goal;
    if(goal)g+=`<line class="g${p}" x1="${L}" x2="${W-R}" y1="${Y(goal).toFixed(1)}" y2="${Y(goal).toFixed(1)}"/>`;
    if(ws.length>1)g+=`<polyline class="l${p}" points="${ws.map(x=>X(dayNum(x.date)).toFixed(1)+","+Y(x.kg).toFixed(1)).join(" ")}"/>`;
    ws.forEach((x,i)=>{g+=`<circle class="c${p}" cx="${X(dayNum(x.date)).toFixed(1)}" cy="${Y(x.kg).toFixed(1)}" r="${i===ws.length-1?5.5:3.5}"/>`;});
    if(ws.length){const e=ws[ws.length-1];g+=`<text class="val v${p}" x="${(X(dayNum(e.date))+9).toFixed(1)}" y="${(Y(e.kg)+4).toFixed(1)}">${f1(e.kg)}</text>`;}
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc("Gráfico do peso dos dois. "+series.map(x=>wSummary(x.p,x.ws)).join(" "))}">${g}</svg>`;
}
function renderNos(){
  renderRelatorio();
  const el=$("#nos-chart");if(!el)return;
  const sa=pw("a"),sb=pw("b"),svg=drawChart([{p:"a",ws:sa},{p:"b",ws:sb}]);
  el.innerHTML=svg||`<p class="empty">Quando um de vocês registrar o peso, o gráfico aparece aqui.</p>`;
  $("#nos-legend").innerHTML=["a","b"].map(p=>`<span><i class="${p==="a"?"la":"lb"}" style="background:var(--${p})"></i>${esc(S.people[p].name)}</span>`).join("")+`<span class="muted">tracejado: meta</span>`;
  $("#nos-cards").innerHTML=["a","b"].map(p=>{const s=stats(p),n=S.people[p].name;
    if(!s.n)return `<div class="card"><p class="label"><i class="dot-${p}" style="display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px"></i>${esc(n)}</p><p class="empty">Sem peso registrado.</p></div>`;
    return `<div class="card"><p class="label"><i class="dot-${p}" style="display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px"></i>${esc(n)}</p>
      <div class="tnum" style="font-family:var(--font-display);font-weight:700;font-size:34px;line-height:1;color:var(--${p})">${f1(s.last.kg)}<small style="font-size:16px;color:var(--ink2);margin-left:4px">kg</small></div>
      <div class="stat"><span class="muted small">Variação</span><b class="tnum">${s.lost>=0?"−":"+"}${f1(Math.abs(s.lost))} kg</b></div>
      <div class="stat"><span class="muted small">Ritmo</span><b class="tnum">${s.rate==null?"—":f1(s.rate)+" kg/sem"}</b></div>
      ${s.goal?`<div class="stat"><span class="muted small">Falta para a meta</span><b class="tnum">${f1(Math.max(0,s.toGoal))} kg</b></div>`:""}</div>`;}).join("");
  const dates=[...new Set(sa.concat(sb).map(w=>w.date))].sort().reverse().slice(0,40);
  const kgOf=(arr,d)=>{const w=arr.find(x=>x.date===d);return w?f1(w.kg)+" kg":"—";};
  $("#nos-list").innerHTML=dates.length?dates.map(d=>`<li><span class="tnum"><b>${fmtDM(d)}</b> <span class="muted">${d.slice(0,4)}</span></span><span class="tnum small"><span class="va">${esc(S.people.a.name)} ${kgOf(sa,d)}</span> · <span class="vb">${esc(S.people.b.name)} ${kgOf(sb,d)}</span></span></li>`).join(""):`<li class="empty">Nada registrado ainda.</li>`;
}

/* ----- treino (ver módulo v4 abaixo) ----- */
function pkGroups(){return ["Todos"].concat(EXC.map(e=>e.g).filter((g,i,a)=>a.indexOf(g)===i));}
function pkRefresh(){
  const ch=$("#pk-g"),ls=$("#pk-list");if(!ch||!ls)return;
  ch.innerHTML=pkGroups().map(g=>`<button type="button" class="chip" data-act="pkg" data-g="${esc(g)}" aria-pressed="${S.tr.g===g}">${esc(g)}</button>`).join("");
  const qn=norm(S.tr.q||""),rank=e=>{if(!qn)return 0;const ns=[norm(e.n)].concat((e.a||[]).map(norm));return ns.includes(qn)?0:ns.some(x=>x.startsWith(qn))?1:2;};
  const l=EXC.filter(e=>(S.tr.g==="Todos"||e.g===S.tr.g)&&exHit(e,S.tr.q)).map((e,i)=>[rank(e),i,e]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(x=>x[2]);
  ls.innerHTML=l.map(e=>`<button type="button" class="pk" data-act="pickex" data-k="${esc(e.k)}"><img loading="lazy" decoding="async" src="${EXB}${encodeURIComponent(e.id)}/0.jpg" alt="" onerror="this.style.visibility='hidden'"><span class="t"><b>${esc(e.n)}</b><span class="muted small">${esc(e.g)} · ${esc(e.e)}</span></span></button>`).join("")||`<p class="empty">Nenhum exercício com esse nome. Use o campo de exercício personalizado.</p>`;
}
function trPickerShell(){
  const im=S.tr.imgFor?trEx(S.tr.imgFor):null;
  if(im)return `<div class="row spread"><button class="btn ghost sm" type="button" data-act="pkback">← Voltar</button><h2>Escolher imagem</h2></div>
    <p class="muted small">Imagem de referência para <b>${esc(im.name)}</b>. O nome e o histórico continuam iguais.</p>
    <div class="card"><input type="text" id="pk-q" placeholder="Buscar (ex.: agachamento, rosca, prancha)" autocomplete="off" value="${esc(S.tr.q)}"><div class="row" id="pk-g"></div></div>
    <div id="pk-list" style="display:flex;flex-direction:column;gap:8px"></div>
    <div><button class="btn ghost sm" type="button" data-act="exnoimg">Deixar sem imagem</button></div>`;
  return `<div class="row spread"><button class="btn ghost sm" type="button" data-act="pkback">← Voltar</button><h2>${S.tr.swap?"Trocar exercício":"Escolher exercício"}</h2></div>
    <div class="card"><input type="text" id="pk-q" placeholder="Buscar (ex.: agachamento, rosca, prancha)" autocomplete="off" value="${esc(S.tr.q)}"><div class="row" id="pk-g"></div></div>
    <div id="pk-list" style="display:flex;flex-direction:column;gap:8px"></div>
    <div class="card"><h3>Exercício personalizado</h3><div class="row"><input type="text" id="pk-custom" placeholder="Nome do exercício" autocomplete="off" class="grow"><button class="btn ghost" type="button" data-act="pkcustom">Adicionar</button></div></div>`;
}
/* ----- cronômetro de descanso ----- */
let restT=null,actx=null,wl=null;
function unlockAudio(){try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();if(actx.state==="suspended")actx.resume();}catch(e){}}
function beep(){try{unlockAudio();[0,.25,.5].forEach(t=>{const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=880;g.gain.value=.2;o.connect(g);g.connect(actx.destination);o.start(actx.currentTime+t);o.stop(actx.currentTime+t+.15);});}catch(e){}}
async function lockScreen(){try{if(navigator.wakeLock)wl=await navigator.wakeLock.request("screen");}catch(e){}}
function unlockScreen(){try{if(wl){wl.release();wl=null;}}catch(e){}}
function startRest(sec){if(!sec||sec<1)return;unlockAudio();lockScreen();S.rest={end:Date.now()+sec*1000,total:sec};clearInterval(restT);restT=setInterval(tickRest,250);tickRest();}
function tickRest(){const el=$("#rest");if(!S.rest){el.hidden=true;return;}const left=Math.ceil((S.rest.end-Date.now())/1000);if(left<=0){endRest(true);return;}el.hidden=false;$("#rest-t").textContent=mmss(left);$("#rest-b").style.width=Math.max(0,Math.min(100,left/S.rest.total*100)).toFixed(1)+"%";}
function endRest(ring){clearInterval(restT);S.rest=null;$("#rest").hidden=true;unlockScreen();if(ring){beep();try{if(navigator.vibrate)navigator.vibrate([300,150,300]);}catch(e){}toast("Descanso acabou. Próxima série!",4500);}}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&S.rest)tickRest();});

/* ----- ajustes: tipos de dia, semana, horários por tipo, lembretes de treino ----- */
function renderAjustes2(){
  const p=S.sel,types=S.dayTypes[p]||[],meals=S.meals[p]||[],plans=S.plans[p]||[];
  setHTML($("#dt-list"),"dt",types.map(t=>`<div class="dtrow"><input type="text" value="${esc(t.name)}" data-chg="dtname" data-id="${esc(t.id)}" aria-label="Nome do tipo de dia"><button class="btn ghost sm${armCls(t.id)}" type="button" data-act="deltype" data-id="${esc(t.id)}">${armTxt(t.id,"Apagar")}</button></div>`).join("")||`<p class="empty">Nenhum tipo ainda.</p>`);
  const opt=cur=>`<option value="">—</option>`+types.map(t=>`<option value="${esc(t.id)}"${t.id===cur?" selected":""}>${esc(t.name)}</option>`).join("");
  setHTML($("#wk-grid"),"wk",[1,2,3,4,5,6,0].map(d=>`<label>${DOW[d]}<select data-chg="wk" data-dow="${d}">${opt((S.week[p]||{})[d])}</select></label>`).join(""));
  if(!types.some(t=>t.id===S.mtType))S.mtType=types.length?types[0].id:null;
  setHTML($("#mt-types"),"mtt",types.map(t=>`<button type="button" data-act="mttype" data-id="${esc(t.id)}" aria-pressed="${t.id===S.mtType}">${esc(t.name)}</button>`).join(""));
  const mt=S.mtType&&S.mealTimes[S.mtType]||{};
  setHTML($("#mt-rows"),"mtr",S.mtType?meals.map(m=>`<div class="mtrow"><label>${esc(m.name)} <span class="small">(padrão ${esc(m.time)})</span><input type="time" value="${esc(mt[m.id]||"")}" data-chg="mt" data-t="${esc(S.mtType)}" data-m="${esc(m.id)}"></label><span></span><button class="btn ghost sm" type="button" data-act="mtclear" data-t="${esc(S.mtType)}" data-m="${esc(m.id)}">Usar padrão</button></div>`).join("")||`<p class="empty">Sem refeições.</p>`:`<p class="empty">Crie um tipo de dia primeiro.</p>`);
  const dopt=cur=>[1,2,3,4,5,6,0].map(d=>`<option value="${d}"${d===cur?" selected":""}>${DOW[d]}</option>`).join("");
  setHTML($("#ws-rows"),"ws",(S.wsched[p]||[]).map(w=>`<div class="wsrow"><select data-chg="ws" data-f="dow" data-id="${esc(w.id)}" aria-label="Dia da semana">${dopt(w.dow)}</select><input type="time" value="${esc(w.time)}" data-chg="ws" data-f="time" data-id="${esc(w.id)}" aria-label="Hora"><select data-chg="ws" data-f="plan_id" data-id="${esc(w.id)}" aria-label="Treino"><option value="">Qualquer treino</option>${plans.map(pl=>`<option value="${esc(pl.id)}"${pl.id===w.plan?" selected":""}>${esc(pl.name)}</option>`).join("")}</select><label class="sw"><input type="checkbox" data-chg="ws" data-f="remind" data-id="${esc(w.id)}"${w.remind?" checked":""}><span>Lembrar</span></label><button class="x" type="button" data-act="delws" data-id="${esc(w.id)}" aria-label="Remover lembrete">×</button></div>`).join("")||`<p class="empty">Nenhum lembrete de treino.</p>`);
}

function armConfirm(id){S.confirmDel=id;renderAll();toast("Toque de novo para confirmar.",2500);setTimeout(()=>{if(S.confirmDel===id){S.confirmDel=null;S.sigs.treino="";renderAll();}},4000);}
/* padrão de exclusão:
   - itens simples: apagam com um toque e o aviso traz "Desfazer";
   - o que leva outras coisas junto (treino inteiro, tipo de dia, categoria, meta): pedem um segundo toque. */
const armTxt=(key,normal,x)=>S.confirmDel!=null&&String(S.confirmDel)===String(key)?(x?"Apagar?":"Toque de novo para apagar"):normal;
const armCls=key=>S.confirmDel!=null&&String(S.confirmDel)===String(key)?" armed":"";
function toastUndo(t,fn){const el=$("#toast");el.textContent="";const sp=document.createElement("span");sp.textContent=t;
  const bt=document.createElement("button");bt.type="button";bt.className="undo";bt.textContent="Desfazer";let used=false;
  bt.addEventListener("click",async()=>{if(used)return;used=true;clearTimeout(tt);el.hidden=true;await fn();});
  el.append(sp,bt);el.hidden=false;clearTimeout(tt);tt=setTimeout(()=>{el.hidden=true;},7000);}
/* apaga e guarda o que foi apagado (o servidor devolve as linhas); "Desfazer" insere de volta */
async function delUndo(table,eq,loaders,msg,after){
  const bb=busyBtn;busyBtn=null;if(bb){bb.disabled=true;bb.setAttribute("aria-busy","true");}
  let rows;
  try{let b=S.sb.from(table).delete();Object.keys(eq).forEach(k=>{b=b.eq(k,eq[k]);});rows=await q(b.select());}
  catch(e){console.error(e);toast(saveErr(e));return false;}
  finally{if(bb){bb.disabled=false;bb.removeAttribute("aria-busy");}}
  await load(...loaders);if(after)after();
  if(!rows||!rows.length){toast(msg);return true;}
  toastUndo(msg,async()=>{const back=rows.map(r=>{const o={...r};if(typeof o.id==="number")delete o.id;return o;});
    if(await mut(S.sb.from(table).insert(back),loaders,"Desfeito.")&&after)after();});
  return true;}
/* item ainda na fila (feito sem internet): tira da fila, e "Desfazer" devolve */
function delPending(id,msg,after){let op=null;if(!pendEdit(id,(o,i)=>{op=OQ.splice(i,1)[0];}))return false;if(after)after();
  if(op)toastUndo(msg,()=>{OQ.push(op);oqSave();applyPending();sched();if(after)after();});return true;}
Object.assign(ACT,{
  async calprev(){let{y,m}=S.cal;m--;if(m<0){m=11;y--;}S.cal.y=y;S.cal.m=m;await ensureMonth(y,m);renderAgenda();},
  calnext(){let{y,m}=S.cal;m++;if(m>11){m=0;y++;}S.cal.y=y;S.cal.m=m;renderAgenda();},
  caltoday(){const t=todayStr();S.cal={y:+t.slice(0,4),m:+t.slice(5,7)-1,sel:t};renderAgenda();},
  calday(b){S.cal.sel=b.dataset.d;renderAgenda();},
  async setover(b){await mut(S.sb.from("day_overrides").upsert({person:S.sel,date:S.cal.sel,day_type_id:b.dataset.t},{onConflict:oc("person,date")}),["over"],"Dia alterado só nesta data.");},
  async clearover(){await mut(S.sb.from("day_overrides").delete().eq("person",S.sel).eq("date",S.cal.sel),["over"],"Voltou ao padrão da semana.");},
  addex(){S.tr.pick=true;S.tr.built=false;S.tr.q="";S.tr.g="Todos";renderTreino();window.scrollTo({top:0});},
  pkback(){S.tr.pick=false;S.tr.built=false;S.tr.swap=null;S.tr.imgFor=null;S.sigs.treino="";renderTreino();},
  pkg(b){S.tr.g=b.dataset.g;pkRefresh();},
  async pickex(b){const e=exByKey(b.dataset.k),pl=(S.plans[S.sel]||[]).find(x=>x.id===S.tr.plan);if(!e||!pl)return;
    if(S.tr.imgFor){await setExImg(S.tr.imgFor,e.k,"Imagem de "+e.n+" escolhida.");return;}
    S.tr.pick=false;S.tr.built=false;S.sigs.treino="";
    putEx(pl,e.k,e.n);},
  pkcustom(){const n=$("#pk-custom").value.trim(),pl=(S.plans[S.sel]||[]).find(x=>x.id===S.tr.plan);if(!n||!pl){toast("Escreva o nome do exercício.");return;}
    S.tr.pick=false;S.tr.built=false;S.sigs.treino="";putEx(pl,null,n);},
  exdel(b){trDel("plan_exercises",b.dataset.id,"Exercício removido do treino.");},
  plmenu(b){const id=b.dataset.id;S.tr.menu=S.tr.menu===id?null:id;S.confirmDel=null;S.sigs.treino="";renderTreino();},
  pledit(b){S.tr.menu=null;S.tr.plan=rid(b.dataset.id);S.tr.edit=true;S.sigs.treino="";renderTreino();window.scrollTo({top:0});},
  async delplan(b){if(S.confirmDel!==b.dataset.id){armConfirm(b.dataset.id);return;}S.confirmDel=null;S.tr.menu=null;S.tr.plan=null;S.tr.edit=false;S.sigs.treino="";
    trPush({table:"workout_plans",op:"delete",eq:{id:rid(b.dataset.id)}});sched();toast("Treino apagado.");},
  freerest(b){startRest(+b.dataset.s);},
  restadd(){if(S.rest){S.rest.end+=15000;S.rest.total+=15;tickRest();}},
  restskip(){endRest(false);},
  mttype(b){S.mtType=b.dataset.id;S.sigs.mtt="";S.sigs.mtr="";renderAjustes2();},
  async mtclear(b){await mut(S.sb.from("meal_times").delete().eq("day_type_id",b.dataset.t).eq("meal_id",b.dataset.m),["mealTimes"]);S.sigs.mtr="";renderAjustes2();},
  async deltype(b){if(S.confirmDel!==b.dataset.id){armConfirm(b.dataset.id);return;}S.confirmDel=null;
    await mut(S.sb.from("day_types").delete().eq("id",b.dataset.id),["dayTypes","mealTimes","week","over"],"Tipo apagado.");},
  addws(){const pl=(S.plans[S.sel]||[])[0];trIns("workout_schedule",{person:S.sel,dow:dowOf(todayStr()),time:"18:00",plan_id:pl?pl.id:null,remind:true});sched();toast("Lembrete criado. Ajuste o dia e a hora.");},
  delws(b){trDel("workout_schedule",b.dataset.id,"Lembrete removido.",sched);}
});
/* exercício escolhido na lista (ou digitado): troca o que estava marcado para trocar, ou entra no fim do treino */
function putEx(pl,key,name){
  const hj=hjSess(),x=S.tr.swap&&trPl().exs.find(y=>String(y.id)===String(rid(S.tr.swap)));let to=null;
  if(hj&&x){S.tr.swap=null;S.tr.open=null;S.tr.cur=to=x.id;hjSet(x.id,{key,name,img:null});toast("Hoje: "+name+" no lugar de "+x.name+".");}
  else if(S.tr.swap){const id=rid(S.tr.swap);S.tr.swap=null;S.tr.open=null;localExImgSet(id,null);
    trUpd("plan_exercises",id,{ex_key:key,ex_name:name,...(S.exImgOk===true?{img_key:null}:{})});toast("Trocado por "+name+".");window.scrollTo({top:0});}
  else{const c=isCardio({key,name});
    if(hj){to=hjAdd({key,name,pos:trPl().exs.reduce((m,y)=>Math.max(m,y.pos||0),0)+1,sets:c?1:3,reps:c?20:12,rest:60});toast(name+" adicionado ao treino de hoje.");}
    else{trIns("plan_exercises",{plan_id:pl.id,ex_key:key,ex_name:name,position:pl.exs.reduce((m,x)=>Math.max(m,x.pos||0),0)+1,sets:c?1:3,reps:c?20:12,rest_s:60});toast(name+" adicionado.");}}
  cacheExImgs();S.sigs.treino="";renderTreino();if(to)showEx({id:to});}
/* nova ordem dos exercícios depois de arrastar. Quem foi solto no meio de uma superserie entra nela;
   quem saiu de perto do par deixa de fazer parte. */
let exSaving=Promise.resolve();
function orderExs(ids){
  const pl=trPl();if(!pl)return;
  const runs=ssRuns(pl),grp=new Map(pl.exs.map((x,i)=>[x.id,runs[i]&&runs[i].g]));
  ids=ids.map(i=>String(rid(i)));const at=x=>{const i=ids.indexOf(String(x.id));return i<0?ids.length:i;};
  const list=[...pl.exs].sort((a,b)=>at(a)-at(b)),before=list.map(x=>x.pos);
  list.forEach((x,i)=>{x.pos=i+1;});pl.exs=list;
  const g=list.map(x=>grp.get(x.id));g.forEach((v,i)=>{if(i&&i<g.length-1&&g[i-1]&&g[i-1]===g[i+1])g[i]=g[i-1];});
  const link=g.map((v,i)=>!!v&&v===g[i+1]);
  list.filter((x,i)=>before[i]!==x.pos).forEach(x=>exSet(x.id,{pos:x.pos}));
  if(g.some(Boolean)||runs.some(Boolean))ssWrite(pl,link);
  exSaving=flushQueue();
}
document.addEventListener("change",async e=>{
  const c=e.target.closest("[data-chg]");if(!c)return;const k=c.dataset.chg,v=c.type==="checkbox"?c.checked:c.value;
  if(k==="dtname"){const n=String(v).trim();if(!n)return;await mut(S.sb.from("day_types").update({name:n}).eq("id",c.dataset.id),["dayTypes"]);}
  else if(k==="wk"){await mut(S.sb.from("week_plan").upsert({person:S.sel,dow:+c.dataset.dow,day_type_id:v||null},{onConflict:oc("person,dow")}),["week"]);}
  else if(k==="mt"){if(!v)await mut(S.sb.from("meal_times").delete().eq("day_type_id",c.dataset.t).eq("meal_id",c.dataset.m),["mealTimes"]);
    else await mut(S.sb.from("meal_times").upsert({day_type_id:c.dataset.t,meal_id:c.dataset.m,time:v},{onConflict:"day_type_id,meal_id"}),["mealTimes"],"Horário salvo.");}
  else if(k==="ws"){const f=c.dataset.f;if(f==="time"&&!v)return;const val=f==="dow"?+v:f==="plan_id"?(v||null):v;trUpd("workout_schedule",c.dataset.id,{[f]:val});sched();}
  else if(k==="exedit"){const f=c.dataset.f,max=f==="rest_s"?600:f==="sets"?20:99,min=f==="rest_s"?0:1,n=Math.max(min,Math.min(max,parseInt(v,10)||min));trUpd("plan_exercises",c.dataset.id,{[f]:n});S.sigs.treino="";sched();}
  else if(k==="plname"){const n=String(v).trim();if(!n)return;trUpd("workout_plans",c.dataset.id,{name:n});sched();}
});
document.addEventListener("input",e=>{
  const i=e.target;if(i.id&&/^(kg|rp)-/.test(i.id))S.draft[i.id.slice(0,3)+rid(i.id.slice(3))]=i.value;
  if(i.id==="pk-q"){S.tr.q=i.value;pkRefresh();}
});
document.addEventListener("submit",async e=>{
  if(e.target.id==="np-form"){e.preventDefault();const n=$("#np-name").value.trim();if(!n)return;
    S.tr.plan=trIns("workout_plans",{person:S.sel,name:n,position:(S.plans[S.sel]||[]).length+1});S.tr.edit=true;trRefresh();toast("Treino criado. Adicione os exercícios.");}
  else if(e.target.id==="dtf"){e.preventDefault();const n=$("#dtf-name").value.trim();if(!n)return;
    if(await mut(S.sb.from("day_types").insert({person:S.sel,name:n,position:(S.dayTypes[S.sel]||[]).length+1}),["dayTypes"],"Tipo criado."))$("#dtf-name").value="";}
});
