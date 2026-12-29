/* A Dois · Treino sem depender da internet: toda mudança vale na hora no celular e vai para o banco por trás.
   Usa a mesma fila (OQ) do nucleo.js. Os arquivos de js/ compartilham o escopo global. */
"use strict";
/* tabelas do treino → parte dos dados que cada uma recarrega */
const TRT={workout_plans:"plans",plan_exercises:"plans",workout_schedule:"wsched",workout_sets:"sets",workout_sessions:"sessions"};
/* coluna do banco → campo na tela */
const TR_F={
  workout_plans:{id:"id",name:"name"},
  plan_exercises:{id:"id",position:"pos",ex_key:"key",ex_name:"name",sets:"sets",reps:"reps",rest_s:"rest",img_key:"img",superset:"ss"},
  workout_schedule:{id:"id",dow:"dow",time:"time",plan_id:"plan",remind:"remind"},
  workout_sets:{id:"id",person:"person",date:"date",plan_id:"plan",ex_key:"key",ex_name:"name",set_no:"no",reps:"reps",kg:"kg",created_at:"at"},
  workout_sessions:{id:"id",person:"person",date:"date",plan_id:"plan",plan_name:"planName",started_at:"start",ended_at:"end"}};
/* o que identifica uma linha já gravada, para não duplicar quando a resposta de um envio se perdeu */
const TR_KEY={workout_plans:["person","name","position"],plan_exercises:["plan_id","ex_name","position"],workout_schedule:["person","dow","time","plan_id"],workout_sets:["person","created_at"],workout_sessions:["person","started_at"]};
function trRow(t,r){const o={},F=TR_F[t];Object.keys(F).forEach(c=>{if(c in r)o[F[c]]=c==="kg"?Number(r[c]):c==="time"?String(r[c]).slice(0,5):r[c];});return o;}
/* listas em que a tabela aparece: fn(lista, pessoa, treino) */
function trLists(t,fn){
  if(t==="workout_sets")fn(S.sets);else if(t==="workout_sessions")fn(S.sessions);
  else for(const p of ["a","b"]){
    if(t==="workout_plans")fn(S.plans[p],p);else if(t==="workout_schedule")fn(S.wsched[p],p);
    else S.plans[p].forEach(pl=>fn(pl.exs,p,pl));}}
/* id provisório ("tmp-…") → id do banco, para botões desenhados antes de a resposta chegar */
const trAlias=new Map();
const rid=id=>{id=id==null?id:String(id);return trAlias.has(id)?trAlias.get(id):id;};
/* mostra na tela uma mudança (também repõe as que esperam na fila depois de cada recarga) */
function trApply(o){
  const t=o.table,r=o.row;
  if(o.op==="insert"){
    const id="tmp-"+o.qid,x={...trRow(t,r),id,pend:true};
    if(t==="workout_sets"&&S.sets.some(s=>!s.pend&&s.person===r.person&&Date.parse(s.at)===Date.parse(r.created_at)))return;
    if(t==="workout_sessions"&&S.sessions.some(s=>!s.pend&&s.person===r.person&&Date.parse(s.start)===Date.parse(r.started_at)))return;
    if(t==="workout_sessions"&&!("end" in x))x.end=null;
    if(t==="workout_plans")x.exs=[];
    trLists(t,(l,p,pl)=>{if(pl?String(pl.id)!==String(r.plan_id):p&&p!==r.person)return;l.push(x);if(pl)l.sort((a,b)=>a.pos-b.pos);});
    return;}
  const F=TR_F[t],eq=o.eq||{},hit=x=>Object.keys(eq).every(c=>String(x[F[c]]==null?"":x[F[c]])===String(eq[c]==null?"":eq[c]));
  trLists(t,l=>{
    if(o.op==="delete"){for(let i=l.length-1;i>=0;i--)if(hit(l[i]))l.splice(i,1);return;}
    l.forEach(x=>{if(hit(x))Object.assign(x,trRow(t,r));});
    if(t==="plan_exercises"&&"position" in r)l.sort((a,b)=>a.pos-b.pos);});
}
/* tira da tela o que é provisório, antes de repor a fila */
function trStrip(){for(const p of ["a","b"]){S.plans[p]=(S.plans[p]||[]).filter(x=>!x.pend);S.plans[p].forEach(pl=>{pl.exs=pl.exs.filter(x=>!x.pend);});S.wsched[p]=(S.wsched[p]||[]).filter(x=>!x.pend);}}
function trPaint(){renderNet();if(S.tab==="planos"&&!S.exv)renderTreino();else sched();}
function trPush(o){
  o.qid=Date.now().toString(36)+Math.random().toString(36).slice(2,7);o.at=new Date().toISOString();o.loader=TRT[o.table];
  OQ.push(o);trApply(o);oqSave();snapSoon();setTimeout(flushQueue,0);return o;}
const trIns=(table,row)=>"tmp-"+trPush({table,op:"insert",row}).qid;
/* criação que ainda nem tentou ser enviada: dá para corrigir na própria fila */
const trNew=id=>OQ.find(o=>o.op==="insert"&&!o.sent&&"tmp-"+o.qid===String(id));
function trUpd(table,id,row){id=rid(id);
  const o=trNew(id)||OQ.find(x=>x.table===table&&x.op==="update"&&!x.sent&&x.eq&&String(x.eq.id)===String(id));
  if(o){Object.assign(o.row,row);trApply({table,op:"update",row,eq:{id}});oqSave();snapSoon();}
  else trPush({table,op:"update",row,eq:{id}});}
/* apaga na hora; "Desfazer" devolve */
function trDel(table,id,msg,after){
  id=rid(id);let row=null,back=null;
  trLists(table,(l,p,pl)=>{const x=l.find(y=>String(y.id)===String(id));if(!x)return;
    row={};Object.entries(TR_F[table]).forEach(([c,f])=>{if(c!=="id"&&x[f]!==undefined)row[c]=x[f];});
    if(pl)row.plan_id=pl.id;else if(p)row.person=p;
    if(S.exImgOk!==true)delete row.img_key;if(S.exSsOk!==true)delete row.superset;
    /* a lista pode ter sido recarregada entre apagar e desfazer: procura de novo onde devolver */
    back=()=>trLists(table,(l2,p2,pl2)=>{if(p2!==p||(pl&&String(pl2.id)!==String(pl.id))||l2.some(y=>String(y.id)===String(x.id)))return;
      l2.push(x);if(pl)l2.sort((a,b)=>a.pos-b.pos);});});
  if(!row)return;
  const o=trNew(id);
  if(o){OQ.splice(OQ.indexOf(o),1);trApply({table,op:"delete",eq:{id}});oqSave();}
  const d=o?null:trPush({table,op:"delete",eq:{id}});
  if(after)after();trPaint();
  toastUndo(msg,()=>{
    if(o){OQ.push(o);trApply(o);oqSave();setTimeout(flushQueue,0);}
    else if(OQ.includes(d)&&!d.sent){OQ.splice(OQ.indexOf(d),1);oqSave();back();snapSoon();}
    else trIns(table,row);
    if(after)after();trPaint();toast("Desfeito.");});}

/* ----- envio ----- */
let trVer=0; // muda a cada gravação concluída: uma leitura feita no meio dela é refeita
async function trFresh(read){for(let i=0;;i++){const v=trVer,r=await read();if(v===trVer||i>3)return r;}}
const withTimeout=(p,ms)=>{let t;return Promise.race([p,new Promise((_,no)=>{t=setTimeout(()=>no(new Error("timeout")),ms);})]).finally(()=>clearTimeout(t));};
async function trSend(o){
  const retry=!!o.sent;o.sent=true;oqSave();
  return withTimeout((async()=>{
    if(o.op!=="insert")return oqQuery(o);
    if(retry){ // a tentativa anterior pode ter chegado ao banco sem a resposta voltar
      let b=S.sb.from(o.table).select("*");TR_KEY[o.table].forEach(c=>{b=o.row[c]==null?b.is(c,null):b.eq(c,o.row[c]);});
      const r=await b.limit(1);if(r.error||r.data.length)return r;}
    return S.sb.from(o.table).insert(o.row).select();})(),20000);}
/* erro do banco que dá para contornar sem perder o registro: true = tenta de novo */
function trFix(o,e){
  const r=o.row;if(!r)return false;
  if(r.plan_id&&(e.code==="23503"||String(r.plan_id).startsWith("tmp-"))&&(o.table==="workout_sets"||o.table==="workout_sessions")){r.plan_id=null;return true;} // o treino foi apagado: a série continua no histórico
  if(o.table==="plan_exercises"&&finMissing(e))for(const [c,ok,setL] of [["superset","exSsOk",localSsSet],["img_key","exImgOk",localExImgSet]])
    if(c in r&&(e.message||"").includes(c)){S[ok]=false;setL(o.op==="insert"?"tmp-"+o.qid:o.eq.id,r[c]);delete r[c];return true;}
  return false;}
/* gravou: troca o id provisório pelo do banco em tudo que aponta para ele */
function trDone(o,data){
  trVer++;const row=o.op==="insert"&&data&&data[0];
  trOwn(o.table,row?row.id:o.eq&&o.eq.id);
  if(o.op!=="insert")return;
  const tmp="tmp-"+o.qid;if(!row){load(o.loader);return;}
  const id=row.id,sw=v=>String(v)===tmp?id:v;trAlias.set(tmp,id);
  trLists(o.table,l=>{const i=l.findIndex(x=>x.id===tmp);if(i<0)return;
    if(l.some(x=>String(x.id)===String(id)))l.splice(i,1);else{l[i].id=id;delete l[i].pend;}});
  OQ.forEach(x=>{if(x.eq&&x.eq.id!=null)x.eq.id=sw(x.eq.id);if(x.eq&&x.eq.plan_id)x.eq.plan_id=sw(x.eq.plan_id);if(x.row&&x.row.plan_id)x.row.plan_id=sw(x.row.plan_id);});
  if(o.table==="workout_plans")[S.sets,S.sessions,S.wsched.a,S.wsched.b].forEach(l=>l.forEach(x=>{x.plan=sw(x.plan);}));
  if(o.table==="plan_exercises"){
    const ss=localSs(),im=localExImgs();if(ss[tmp]){localSsSet(id,ss[tmp]);localSsSet(tmp,null);}if(im[tmp]){localExImgSet(id,im[tmp]);localExImgSet(tmp,null);}
    ["kg-","rp-"].forEach(k=>{if(k+tmp in S.draft){S.draft[k+id]=S.draft[k+tmp];delete S.draft[k+tmp];}});}
  ["plan","open","eset","swap","imgFor","menu"].forEach(k=>{if(S.tr[k]!=null)S.tr[k]=sw(S.tr[k]);});
  if(S.confirmDel!=null)S.confirmDel=sw(S.confirmDel);
}
/* o tempo real avisa também das nossas próprias gravações: essas já estão na tela, não recarrega */
const trMine=new Map();let trEv=[],trEvT=null;
function trOwn(t,id){if(id==null)return;const k=t+":"+id,m=trMine.get(k)||{n:0};m.n++;m.t=Date.now();trMine.set(k,m);}
function trEvent(p){
  const r=p.eventType==="DELETE"?p.old:p.new;trEv.push([p.table,r&&r.id]);clearTimeout(trEvT);trEvT=setTimeout(trEvents,1000);}
function trEvents(){
  if(flushing){trEvT=setTimeout(trEvents,1000);return;}
  const need=new Set();
  trMine.forEach((m,k)=>{if(Date.now()-m.t>30000)trMine.delete(k);});
  trEv.forEach(([t,id])=>{const k=t+":"+id,m=trMine.get(k);if(!m)need.add(TRT[t]);else if(--m.n<=0)trMine.delete(k);});
  trEv=[];if(need.size)load(...need);}
/* cópia local logo depois de mudar algo (e ao sair do app): reabrir sem internet mostra tudo */
let snapT=null;
function snapSoon(){clearTimeout(snapT);snapT=setTimeout(snapNow,1500);}
function snapNow(){if(!snapT)return;clearTimeout(snapT);snapT=null;if(S.hasData)snapSave(true);}
document.addEventListener("visibilitychange",()=>{if(document.hidden)snapNow();});
window.addEventListener("pagehide",snapNow);
/* guarda as imagens dos exercícios dos treinos, para aparecerem sem internet mesmo sem nunca terem sido abertas */
let imgT=null;
function cacheExImgs(){clearTimeout(imgT);imgT=setTimeout(async()=>{
  if(!window.caches||!navigator.serviceWorker||!navigator.serviceWorker.controller||!navigator.onLine)return;
  try{const c=await caches.open("dieta-a-dois-extras"),urls=new Set();
    [...S.plans.a,...S.plans.b].forEach(pl=>pl.exs.forEach(x=>{const e=exMetaFor(x);if(e)for(let i=0;i<Math.min(2,e.im);i++)urls.add(EXB+encodeURIComponent(e.id)+"/"+i+".jpg");}));
    for(const u of urls){if(await c.match(u,{ignoreVary:true}))continue;const r=await fetch(u,{mode:"cors",credentials:"omit"});if(r.ok)await c.put(u,r);}
  }catch(e){console.warn("imagens",e);}},3000);}

/* ----- superserie: exercícios vizinhos com o mesmo código na coluna superset (superserie.sql); sem ela, só neste celular ----- */
const ssKey=()=>"dad-exss-"+(S.couple?S.couple.id:"single");
function localSs(){try{const o=JSON.parse(localStorage.getItem(ssKey())||"{}");return o&&typeof o==="object"?o:{};}catch(e){return{};}}
function localSsSet(id,v){try{const o=localSs();if(v==null)delete o[id];else o[id]=v;localStorage.setItem(ssKey(),JSON.stringify(o));}catch(e){}}
function ssSet(ex,g){if(S.exSsOk===false){localSsSet(ex.id,g);return;}trUpd("plan_exercises",ex.id,{superset:g});}
/* o script foi rodado depois: manda para o banco o que estava só no celular */
function ssMigrate(){if(S.exSsOk!==true)return;const lo=localSs(),ids=Object.keys(lo);if(!ids.length)return;
  ids.forEach(id=>{const x=findPlanEx(id);if(x&&!x.ss)trUpd("plan_exercises",id,{superset:lo[id]});localSsSet(id,null);});}
/* para cada exercício do treino: null, ou {l:"A", i:posição, n:quantos, from:índice do primeiro} */
function ssRuns(pl){
  const lo=S.exSsOk===true?{}:localSs(),g=pl.exs.map(x=>x.ss||lo[x.id]||null),out=g.map(()=>null);let k=0;
  for(let i=0;i<g.length;){let j=i+1;while(g[i]&&j<g.length&&g[j]===g[i])j++;
    if(j-i>1){for(let m=i;m<j;m++)out[m]={l:String.fromCharCode(65+k%26),i:m-i,n:j-i,from:i,g:g[i]};k++;}i=j;}
  return out;}
/* grava os grupos a partir de quais vizinhos estão ligados (link[i]: i com i+1) */
function ssWrite(pl,link){
  const lo=S.exSsOk===true?{}:localSs(),cur=pl.exs.map(x=>x.ss||lo[x.id]||null),used=new Set();
  for(let i=0;i<pl.exs.length;){let j=i;while(link[j]&&j<pl.exs.length-1)j++;
    let g=null;if(j>i){g=cur.slice(i,j+1).find(v=>v&&!used.has(v))||Math.random().toString(36).slice(2,8);used.add(g);}
    for(let m=i;m<=j;m++)if(cur[m]!==g)ssSet(pl.exs[m],g);
    i=j+1;}}
const ssLinks=pl=>{const r=ssRuns(pl);return pl.exs.map((x,i)=>!!(r[i]&&r[i].i<r[i].n-1));};
/* vizinho com quem o botão do exercício liga ou desliga: o próximo; no último, o anterior */
function ssBtn(pl,ex){
  const i=pl.exs.indexOf(ex);if(pl.exs.length<2||i<0)return "";
  const b=i<pl.exs.length-1?i:i-1,o=pl.exs[b===i?i+1:i-1],on=ssLinks(pl)[b];
  return `<button class="btn ghost sm ssbtn" type="button" data-act="sslink" data-id="${esc(ex.id)}" aria-pressed="${on}">${on?"Separar de ":"Superserie com "}${esc(o.name)}</button>`;}
