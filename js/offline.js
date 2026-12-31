/* A Dois · O app inteiro sem internet: cópia do banco no celular (IndexedDB) e mudanças guardadas na fila.
   Fica entre o supabase-js e a rede (offInstall, chamado no inicio.js), então as telas usam S.sb do mesmo jeito:
   - leitura: com rede, vem do banco e atualiza a cópia; sem rede, vem da cópia;
   - gravação: com rede, vai direto; sem rede (ou com algo ainda na fila), entra na fila OQ do nucleo.js como {gen:true}
     e já vale nas próximas leituras. Item criado sem internet tem um número provisório, trocado pelo do banco no envio.
   Peso, refeições, compras e treino têm a própria gravação (omut e trPush); aqui passam só as importações deles.
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
const OFF_RAW="x-a-dois-direto"; // pedido da própria fila: vai para o banco sem passar pela cópia
/* parte dos dados (LOAD) que cada tabela recarrega */
const TLOAD={foods_custom:"foods",people:"people",weights:"weights",meals:"meals",meal_log:"log",shopping:"shopping",shop_prices:"prices",day_types:"dayTypes",meal_times:"mealTimes",week_plan:"week",day_overrides:"over",workout_plans:"plans",plan_exercises:"plans",workout_schedule:"wsched",workout_sets:"sets",workout_sessions:"sessions",recipes_custom:"custom",diet_plan:"diet",fin_income:"fin",fin_income_months:"fin",fin_categories:"fin",fin_expenses:"fin",fin_settlements:"fin",fin_bills:"fin",fin_bill_payments:"fin",fin_goals:"fin",fin_goal_moves:"fin",fin_inbox:"fin",fin_merchant_rules:"fin"};
/* o que o banco preenche sozinho e a tela usa (at: hora em que foi criado) */
const OFF_DEF={meals:()=>({remind:true}),fin_income:()=>({active:true}),fin_categories:()=>({position:0,monthly_limit:null}),fin_expenses:()=>({category_id:null,share_a:null,bill_id:null,scope:"casal"}),
  fin_settlements:()=>({note:""}),fin_bills:at=>({category_id:null,scope:"casal",remind_days:3,active:true,created_at:at}),fin_bill_payments:()=>({expense_id:null}),fin_goals:()=>({deadline:null,archived:false}),recipes_custom:at=>({created_at:at})};
/* ao apagar um item: [tabela, tabela ligada, coluna, o que acontece com ela], igual ao banco */
const OFF_CASC=[["fin_categories","fin_expenses","category_id","null"],["fin_categories","fin_bills","category_id","null"],["fin_categories","fin_merchant_rules","category_id","null"],
  ["fin_goals","fin_goal_moves","goal_id","del"],["fin_expenses","fin_bill_payments","expense_id","null"],["fin_bills","fin_bill_payments","bill_id","del"],["fin_income","fin_income_months","income_id","del"],
  ["day_types","meal_times","day_type_id","del"],["day_types","week_plan","day_type_id","del"],["day_types","day_overrides","day_type_id","del"],["meals","meal_times","meal_id","del"],["meals","meal_log","slot_id","null"]];
/* ligações que podem ficar vazias: se o item ligado sumiu, o registro entra sem ele em vez de se perder */
const OFF_NULL={fin_expenses:["category_id","bill_id"],fin_bills:["category_id"],fin_merchant_rules:["category_id"],fin_inbox:["expense_id"],week_plan:["day_type_id"],meal_log:["slot_id"],workout_sets:["plan_id"],workout_sessions:["plan_id"],workout_schedule:["plan_id"]};
const OFF_TXT=new Set(["day_types","workout_plans","plan_exercises","recipes_custom","shopping"]); // o id é texto no banco

/* ---------- cópia do banco: "t:tabela" = {rows} ou {miss} (tabela que não existe); "u:endereço" = resposta de uma consulta pequena ---------- */
const offMem=new Map();
let offHits=0,offQueued=0,offSlow=0,offPages=new Map();
const offDb=new Promise(ok=>{try{const r=indexedDB.open("a-dois",1);r.onupgradeneeded=()=>r.result.createObjectStore("copia");r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(null);r.onblocked=()=>ok(null);}catch(e){ok(null);}});
const offReady=offDb.then(db=>db&&new Promise(ok=>{const s=db.transaction("copia").objectStore("copia"),k=s.getAllKeys(),v=s.getAll();
  v.onsuccess=()=>{k.result.forEach((x,i)=>{if(!offMem.has(x))offMem.set(x,v.result[i]);});ok();};k.onerror=v.onerror=()=>ok();})).catch(e=>console.warn("cópia",e));
function offStore(fn){return offDb.then(db=>db&&new Promise(ok=>{const t=db.transaction("copia","readwrite");fn(t.objectStore("copia"));t.oncomplete=ok;t.onerror=t.onabort=()=>{console.warn("Não consegui guardar a cópia",t.error);ok();};})).catch(e=>console.warn("cópia",e));}
function offPut(k,v){offMem.set(k,v);return offStore(s=>s.put(v,k));}
/* outro casal ou saiu da conta: nada do anterior pode ficar */
function offClear(all){offPages.clear();const ks=[...offMem.keys()].filter(k=>all||k.startsWith("t:"));ks.forEach(k=>offMem.delete(k));return offStore(s=>{if(all)s.clear();else ks.forEach(k=>s.delete(k));});}

/* ---------- números provisórios ---------- */
let offSeq=0;
const offNewId=t=>{const n=-(Date.now()*1000+(offSeq++%1000));return OFF_TXT.has(t)?String(n):n;};
const offIsTmp=v=>/^-1\d{15}$/.test(String(v));
/* troca um número provisório pelo definitivo, em qualquer lugar do objeto */
function offSwap(o,from,to){if(!o||typeof o!=="object")return;
  Object.keys(o).forEach(k=>{const v=o[k];if(v&&typeof v==="object")offSwap(v,from,to);else if(v!=null&&v!==""&&String(v)===String(from))o[k]=typeof v==="string"?String(to):to;});}
/* botões desenhados antes da troca ainda mandam o provisório */
const offAlias=v=>{const a=(typeof v==="string"||typeof v==="number")&&trAlias.get(String(v));return a==null||a===false?v:typeof v==="string"?String(a):a;};
function offAliasIn(o){if(o&&typeof o==="object")Object.keys(o).forEach(k=>{if(o[k]&&typeof o[k]==="object")offAliasIn(o[k]);else o[k]=offAlias(o[k]);});return o;}

/* ---------- consulta na cópia ---------- */
const OFF_PAR=new Set(["select","order","offset","limit","on_conflict","columns"]);
function offFilters(u){return [...u.searchParams].filter(([k])=>!OFF_PAR.has(k)).map(([k,v])=>{const i=v.indexOf("."),op=v.slice(0,i),a=v.slice(i+1);
  return [k,op,op==="in"?[...a.slice(1,-1).matchAll(/"((?:[^"\\]|\\.)*)"|([^,]+)/g)].map(m=>offAlias(m[1]!=null?m[1].replace(/\\(.)/g,"$1"):m[2])):offAlias(a)];});}
const offEq=(v,a)=>v!=null&&(String(v)===String(a)||(typeof v==="number"&&a!==""&&v===Number(a)));
function offMatch(r,f){return f.every(([k,op,a])=>{const v=r[k];
  if(op==="is")return a==="null"?v==null:String(v)===a;if(op==="eq")return offEq(v,a);if(op==="in")return a.some(x=>offEq(v,x));if(op==="neq")return v!=null&&!offEq(v,a);
  if(v==null)return false;const c=typeof v==="number"?v-Number(a):v<a?-1:v>a?1:0;
  return op==="gte"?c>=0:op==="lte"?c<=0:op==="gt"?c>0:op==="lt"?c<0:true;});}
/* o provisório conta como o mais novo */
const offCmp=(a,b)=>{if(a==null||b==null)return a==null?(b==null?0:1):-1;const k=v=>offIsTmp(v)?1e16-Number(v):v;a=k(a);b=k(b);return a<b?-1:a>b?1:0;};
/* repete, por cima das linhas do banco, o que ainda está na fila */
function offOverlay(t,base){let rows=base.map(r=>({...r}));for(const o of OQ)if(o.gen&&o.op!=="rpc")rows=offApply(t,rows,o);return rows;}
function offApply(t,rows,o){
  if(o.table!==t){if(o.op==="delete"&&o.ids)OFF_CASC.forEach(([p,c,col,how])=>{if(p!==o.table||c!==t)return;const hit=r=>o.ids.some(i=>offEq(r[col],i));
      if(how==="del")rows=rows.filter(r=>!hit(r));else rows.forEach(r=>{if(hit(r))r[col]=null;});});return rows;}
  if(o.op==="update"){rows.forEach(r=>{if(offMatch(r,o.f))Object.assign(r,o.set);});return rows;}
  if(o.op==="delete")return rows.filter(r=>!offMatch(r,o.f));
  o.rows.forEach(r=>{const old=o.op==="upsert"&&offTwin(rows,r,o.conflict);
    if(old){if(!o.ignore)Object.assign(old,{...r,id:old.id===undefined?r.id:old.id});}else rows.push({...(OFF_DEF[t]?OFF_DEF[t](o.at):{}),...r});});
  return rows;}
const offKeys=c=>String(c||"id").split(",").map(k=>k.trim()).filter(k=>k!=="couple_id");
const offTwin=(rows,r,conflict)=>rows.find(x=>offKeys(conflict).every(k=>offEq(x[k],r[k])));
const offPend=t=>OQ.some(o=>o.gen&&(o.table===t||OFF_CASC.some(c=>c[0]===o.table&&c[1]===t)));
function offRows(t,u){
  const f=offFilters(u),ord=(u.searchParams.get("order")||"").split(",").filter(Boolean).map(x=>x.split("."));
  let rows=offOverlay(t,offMem.get("t:"+t).rows).filter(r=>offMatch(r,f));
  if(ord.length)rows.sort((a,b)=>{for(const [k,d] of ord){const c=offCmp(a[k],b[k]);if(c)return d==="desc"?-c:c;}return 0;});
  const off=+(u.searchParams.get("offset")||0),lim=u.searchParams.get("limit");return rows.slice(off,lim?off+ +lim:undefined);}
const offJson=(status,body)=>new Response(body===undefined?null:JSON.stringify(body),{status,headers:{"content-type":"application/json"}});
function offOne(rows,one,status){if(!one)return offJson(status,rows);
  return rows.length===1?offJson(status,rows[0]):offJson(406,{code:"PGRST116",message:"Cannot coerce the result to a single JSON object",details:"The result contains "+rows.length+" rows"});}

/* ---------- a rede ---------- */
const offNet=()=>new TypeError("Failed to fetch");
/* prazo para a resposta começar e, depois, para terminar de chegar: rede "conectada" que não responde não trava a tela */
async function offTry(net,url,init,ms){
  if(!navigator.onLine)throw offNet();
  const ab=new AbortController();
  try{const text=await withTimeout((async()=>{const r=await withTimeout(net(url,{...init,signal:ab.signal}),ms);const t=await r.text();return{r,t};})(),ms+30000);offSlow=0;
    return{status:text.r.status,ok:text.r.ok,text:text.t,res:()=>new Response([204,205,304].includes(text.r.status)?null:text.t,{status:text.r.status,statusText:text.r.statusText,headers:text.r.headers})};}
  catch(e){ab.abort();if(e&&e.message==="timeout")offSlow=Date.now()+20000;throw e;}}
/* a resposta não veio há pouco: usa a cópia por uns segundos em vez de esperar de novo a cada leitura */
const offDown=()=>!navigator.onLine||Date.now()<offSlow;
function offInstall(sb){const net=sb.rest.fetch;sb.rest.fetch=(url,init)=>offFetch(net,url,init||{});return sb;}
async function offFetch(net,url,init){
  const u=new URL(String(url)),h=new Headers(init.headers),m=(init.method||"GET").toUpperCase(),t=decodeURIComponent(u.pathname.split("/rest/v1/")[1]||"");
  if(h.has(OFF_RAW)){h.delete(OFF_RAW);return(await offTry(net,url,{...init,headers:h},20000)).res();}
  await offReady;
  if(t.startsWith("rpc/"))return offRpc(net,url,init,t.slice(4));
  if(m==="GET")return offGetReq(net,u,init,h,t);
  if(["POST","PATCH","DELETE"].includes(m))return offWrite(net,u,init,h,m,t);
  return(await offTry(net,url,init,15000)).res();}

async function offGetReq(net,u,init,h,t){
  const one=/vnd\.pgrst\.object/.test(h.get("accept")||""),full=(u.searchParams.get("select")||"*")==="*",ukey="u:"+t+u.search;
  let r;
  try{if(offDown())throw offNet();r=await offTry(net,u.href,init,15000);}
  catch(e){return offLocal(e,u,t,one,full,ukey);}
  if(!r.ok){let b=null;try{b=JSON.parse(r.text);}catch(e){}
    if(r.status>=500||r.status===429)return offLocal(null,u,t,one,full,ukey)||r.res();
    if(full&&finMissing(b))offPut("t:"+t,{miss:{status:r.status,body:b}});
    else if(!full&&b&&(finMissing(b)||b.code==="42703"||b.code==="PGRST204"))offPut(ukey,{status:r.status,body:b});
    return r.res();}
  const body=JSON.parse(r.text||"null");
  if(!full){offPut(ukey,{status:r.status,body});return offPend(t)&&Array.isArray(body)?offOne(offOverlay(t,body),one,200):r.res();}
  if(one||!Array.isArray(body))return r.res();
  const off=u.searchParams.get("offset"),lim=+(u.searchParams.get("limit")||0);
  if(lim&&off==null)return r.res();
  const f=offFilters(u);
  if(!lim)offCommit(t,f,body);
  else{ /* em páginas: só troca a cópia quando a última chega. Com algo na fila, busca todas já: as contas da página mudariam */
    const p=new URL(u.href);p.searchParams.delete("offset");const k=p.href,buf=+off===0?[]:offPages.get(k);
    if(buf&&buf.length===+off){buf.push(...body);offPages.set(k,buf);let last=body.length<lim;
      while(!last&&offPend(t)){p.searchParams.set("offset",buf.length);const x=await offTry(net,p.href,init,15000);if(!x.ok)return x.res();const l=JSON.parse(x.text);buf.push(...l);last=l.length<lim;}
      if(last){offPages.delete(k);offCommit(t,f,buf);}}
    else offPages.delete(k);
    if(!offPend(t))return r.res();}
  return offPend(t)&&offMem.get("t:"+t)?offJson(200,offRows(t,u)):r.res();}
/* resposta tirada da cópia. e: o erro da rede; sem cópia, ele segue para a tela */
function offLocal(e,u,t,one,full,ukey){
  const c=offMem.get("t:"+t),s=offMem.get(ukey);
  if(full?!c:!s){if(e)throw e;return null;}
  offHits++;
  if(full)return c.miss?offJson(c.miss.status,c.miss.body):offOne(offRows(t,u),one,200);
  return Array.isArray(s.body)?offOne(offOverlay(t,s.body),one,200):offJson(s.status,s.body);}
/* troca, na cópia, as linhas que a leitura cobriu */
function offCommit(t,f,rows){const c=offMem.get("t:"+t),ids=new Set(rows.map(r=>r.id).filter(x=>x!=null).map(String));
  offPut("t:"+t,{rows:(f.length&&c&&c.rows?c.rows.filter(r=>!offMatch(r,f)&&!(r.id!=null&&ids.has(String(r.id)))):[]).concat(rows)});}

/* ---------- gravar ---------- */
async function offWrite(net,u,init,h,m,t){
  const body=init.body?offAliasIn(JSON.parse(init.body)):null,prefer=h.get("prefer")||"",c=offMem.get("t:"+t);
  if(c&&c.miss)return offJson(c.miss.status,c.miss.body);
  const o={gen:true,table:t,row:null,eq:{},at:new Date().toISOString()};
  if(m==="POST"){o.op=/resolution=/.test(prefer)?"upsert":"insert";o.rows=[].concat(body).map(r=>({...r}));
    if(o.op==="upsert"){o.conflict=u.searchParams.get("on_conflict")||"";o.ignore=/ignore-duplicates/.test(prefer);}}
  else{o.op=m==="PATCH"?"update":"delete";o.f=offFilters(u);if(body)o.set=body;}
  /* o que está na fila vai antes, para manter a ordem */
  if(OQ.length&&!offDown())await Promise.race([flushQueue(),new Promise(r=>setTimeout(r,6000))]);
  let err=offNet();
  if(!OQ.length&&!offDown()){
    /* o provisório pode ter virado definitivo enquanto a fila era enviada */
    offAliasIn(o);if(o.op==="insert")o.known=offSame(t,o.rows);
    const q=new URL(u.href);offFilters(u).forEach(([k,op,a])=>{if(op==="eq")q.searchParams.set(k,"eq."+a);else if(op==="in")q.searchParams.set(k,"in.("+a.map(x=>/[,()"\\]/.test(x)?'"'+String(x).replace(/(["\\])/g,"\\$1")+'"':x).join(",")+")");});
    const b=body?JSON.stringify(m==="POST"?(Array.isArray(body)?o.rows:o.rows[0]):o.set):init.body;
    try{return(await offTry(net,q.href,{...init,body:b},12000)).res();}
    catch(e){err=e;o.sent=true;} // pode ter chegado ao banco: a fila confere antes de repetir
  }
  if(!c&&t!=="couples")throw err; // nunca foi lida neste celular: não dá para mostrar a mudança
  const now=offOverlay(t,c?c.rows:[]);let out;
  if(o.rows){o.rows.forEach(r=>{if(r.id==null||offIsTmp(r.id))r.id=offNewId(t);});
    const all=offApply(t,now,o);out=o.op==="insert"?all.slice(-o.rows.length):o.rows.map(r=>offTwin(all,r,o.conflict));}
  else{const hit=now.filter(r=>offMatch(r,o.f));if(o.op==="delete")o.ids=hit.map(r=>r.id).filter(x=>x!=null);out=o.set?hit.map(r=>({...r,...o.set})):hit;}
  offEnqueue(o);
  if(!/return=representation/.test(prefer))return offJson(m==="POST"?201:204,undefined);
  return offOne(out,/vnd\.pgrst\.object/.test(h.get("accept")||""),m==="POST"?201:200);}
function offEnqueue(o){
  o.qid=Date.now().toString(36)+Math.random().toString(36).slice(2,7);OQ.push(o);
  if(!oqSave()){OQ.splice(OQ.indexOf(o),1);oqSave();const e=new Error("O celular está sem espaço para guardar isto.");e.name="SemEspaco";throw e;}
  offQueued++;snapSoon();clearTimeout(oqT);if(navigator.onLine)oqT=setTimeout(flushQueue,5000);}
/* funções do banco precisam de internet; importar extrato pode esperar na fila */
async function offRpc(net,url,init,fn){
  const wait=fn==="fin_import";
  try{if(wait&&(OQ.length||offDown()))throw offNet();return(await offTry(net,url,init,25000)).res();}
  catch(e){if(!wait||!isNetErr(e))throw e;
    offEnqueue({gen:true,table:"fin_inbox",op:"rpc",fn,args:JSON.parse(init.body),row:null,eq:{},at:new Date().toISOString()});return offJson(200,{na_fila:true});}}

/* ---------- enviar a fila ---------- */
const offPrim=r=>Object.entries(r).filter(([k,v])=>k!=="id"&&(v===null||typeof v!=="object"));
/* ids na cópia com o mesmo conteúdo, anteriores a esta gravação (dois gastos iguais no mesmo dia são dois gastos) */
function offSame(t,rows){const c=offMem.get("t:"+t);if(!c||!c.rows)return[];
  return c.rows.filter(x=>x.id!=null&&rows.some(r=>offPrim(r).every(([k,v])=>v===null?x[k]==null:offEq(x[k],v)))).map(x=>String(x.id));}
/* a tentativa anterior chegou ao banco sem a resposta voltar? devolve as linhas gravadas, ou null */
async function offFound(t,rows,known){
  const used=new Set(known||[]),out=[];
  for(const r of rows){let b=S.sb.from(t).select("*");offPrim(r).forEach(([k,v])=>{b=v===null?b.is(k,null):b.eq(k,v);});
    const x=await b.setHeader(OFF_RAW,"1");if(x.error)return x;
    const hit=x.data.find(y=>!used.has(String(y.id)));if(!hit)return null;used.add(String(hit.id));out.push(hit);}
  return{data:out,error:null};}
const offBare=r=>{const x={...r};if(offIsTmp(x.id))delete x.id;return x;};
async function offSend(o){
  if(o.op==="rpc")return S.sb.rpc(o.fn,o.args).setHeader(OFF_RAW,"1");
  const nul=OFF_NULL[o.table]||[];
  /* aponta para algo que o banco recusou */
  const lost=(o.rows||[o.set||{}]).map(r=>Object.keys(r).filter(k=>k!=="id"&&offIsTmp(r[k])));
  if(lost.flat().some(k=>!nul.includes(k)))return{error:{message:"ligado a um item que não foi salvo"}};
  (o.rows||[o.set||{}]).forEach((r,i)=>lost[i].forEach(k=>{r[k]=null;}));
  if((o.f||[]).some(([,op,a])=>op==="eq"&&offIsTmp(a)))return{data:[],error:null};
  const retry=!!o.sent,rows=o.rows&&o.rows.map(offBare);
  if(o.op==="insert"&&!retry)o.known=offSame(o.table,rows);
  o.sent=true;oqSave();
  if(o.op==="insert"&&retry){const f=await offFound(o.table,rows,o.known);if(f)return f;}
  const go=()=>{const T=S.sb.from(o.table);let b;
    if(o.op==="insert")b=T.insert(o.rows.map(offBare)).select();
    else if(o.op==="upsert")b=T.upsert(o.rows.map(offBare),{onConflict:o.conflict||undefined,ignoreDuplicates:!!o.ignore}).select();
    else{b=o.op==="update"?T.update(o.set):T.delete();o.f.forEach(([k,op,a])=>{b=op==="in"?b.in(k,a.filter(x=>!offIsTmp(x))):op==="is"?b.is(k,a==="null"?null:a==="true"):b.filter(k,op,a);});}
    return b.setHeader(OFF_RAW,"1");};
  let r=await go();
  /* o item ligado foi apagado no outro celular */
  if(r.error&&r.error.code==="23503"&&nul.length){const txt=(r.error.details||"")+(r.error.message||""),cols=nul.filter(k=>txt.includes(k));
    (o.rows||[o.set||{}]).forEach(x=>(cols.length?cols:nul).forEach(k=>{if(k in x)x[k]=null;}));oqSave();r=await go();}
  if(r.error&&r.error.code==="23505"&&o.op==="insert"&&o.rows.length===1){const x=o.rows[0];
    /* os dois criaram a mesma categoria: usa a que já existe */
    if(o.table==="fin_categories"){const e=await S.sb.from(o.table).select("*").eq("name",x.name).limit(1).setHeader(OFF_RAW,"1");if(!e.error&&e.data.length)r=e;}
    /* os dois pagaram a mesma conta: vale o primeiro, e o gasto repetido sai */
    else if(o.table==="fin_bill_payments"&&x.expense_id!=null){const d=await S.sb.from("fin_expenses").delete().eq("id",x.expense_id).setHeader(OFF_RAW,"1");if(d.error)return d;}
  }
  return r;}
/* gravou: provisórios viram definitivos em tudo que espera na fila, e a cópia recebe o que o banco devolveu */
function offDone(o,data){
  const t=o.table,c=offMem.get("t:"+t);if(o.op==="rpc")return;
  if(o.rows){(data||[]).forEach((d,i)=>{const r=o.op==="upsert"?offTwin(o.rows,d,o.conflict):o.rows[i];if(!r||d.id==null||!offIsTmp(r.id))return;
      const tmp=String(r.id);trAlias.set(tmp,d.id);OQ.forEach(x=>{if(x!==o)offSwap(x,tmp,d.id);});
      if(t==="plan_exercises")hjRename(tmp,String(d.id));["plan","open","eset","swap","imgFor","menu","cur"].forEach(k=>{if(String(S.tr[k])===tmp)S.tr[k]=String(d.id);});if(String(S.mtType)===tmp)S.mtType=String(d.id);});}
  if(!c||!c.rows)return;
  let rows=c.rows;
  if(o.rows)(data||[]).forEach(d=>{const old=d.id!=null?rows.find(x=>offEq(x.id,d.id)):offTwin(rows,d,o.conflict);rows=old?rows.map(x=>x===old?d:x):rows.concat([d]);});
  else rows=offApply(t,rows.map(r=>({...r})),o);
  offPut("t:"+t,{rows});}
const offLoaders=o=>[TLOAD[o.table]].concat(o.op==="delete"?OFF_CASC.filter(c=>c[0]===o.table).map(c=>TLOAD[c[1]]):[]).filter(Boolean);

/* ---------- deixar tudo pronto antes de cair a internet ---------- */
const EXTRAS="dieta-a-dois-extras"; // o mesmo nome do sw.js
/* uma vez por dia: o histórico inteiro (as telas carregam só os últimos meses) */
async function offFull(){
  const k="dad-hist-"+(S.couple?S.couple.id:"single"),d=todayStr();try{if(localStorage.getItem(k)===d)return;}catch(e){}
  for(const [t,...ord] of [["meal_log","date","id"],["workout_sets","date","id"],["workout_sessions","date","id"],["day_overrides","date","person"]])
    await qAll(()=>ord.reduce((b,c)=>b.order(c),S.sb.from(t).select("*")));
  if(!S.offline)try{localStorage.setItem(k,d);}catch(e){}}
async function offCache(c,u){const hit=await c.match(u,{ignoreVary:true});if(hit)return hit;const r=await fetch(u,{mode:"cors",credentials:"omit"});if(r.ok)await c.put(u,r.clone());return r;}
/* leitor de código de barras e fontes */
async function offWarm(){
  if(!window.caches||!navigator.serviceWorker||!navigator.serviceWorker.controller||!navigator.onLine)return;
  const c=await caches.open(EXTRAS);
  for(const u of [ZX_URL+"iife/reader/index.js",ZX_URL+"reader/zxing_reader.wasm"])await offCache(c,u);
  const l=document.querySelector('link[href*="fonts.googleapis.com/css"]');if(!l)return;
  const css=await(await offCache(c,l.href)).text();
  for(const b of css.split("@font-face"))if(/U\+0000-00FF/i.test(b)){const m=b.match(/url\((https:[^)]+)\)/);if(m)await offCache(c,m[1]);}}
let offPrepT=null;
function offPrep(){clearTimeout(offPrepT);offPrepT=setTimeout(()=>{if(S.offline||!navigator.onLine)return;
  offFull().catch(e=>console.warn("histórico",e));offWarm().catch(e=>console.warn("arquivos",e));},4000);}

/* imagens de todos os exercícios (Ajustes › Este celular): só quando a pessoa pede, porque são uns 50 MB */
const exAllUrls=()=>[...new Set((window.EX_CATALOG||[]).flatMap(e=>[0,1].slice(0,e.im||0).map(i=>EXB+encodeURIComponent(e.id)+"/"+i+".jpg")))];
async function imgAllState(){const el=$("#imgall-msg");if(!el||!window.caches||S.imgAll)return;
  try{const c=await caches.open(EXTRAS),have=new Set((await c.keys()).map(r=>r.url)),all=exAllUrls(),n=all.filter(u=>have.has(u)).length;if(S.imgAll)return;
    $("#imgall").hidden=n===all.length;el.textContent=n===all.length?"As imagens de todos os exercícios estão neste celular.":"As imagens dos seus treinos já ficam no celular. Para ver as dos outros exercícios sem internet, baixe todas (cerca de 50 MB, melhor no Wi-Fi).";}catch(e){console.warn(e);}}
ACT.imgall=async b=>{
  if(S.imgAll)return;if(!navigator.onLine){toast("Sem internet. Baixe quando tiver conexão.");return;}
  S.imgAll=true;b.disabled=true;const el=$("#imgall-msg"),all=exAllUrls();let i=0,done=0,bad=0;
  try{const c=await caches.open(EXTRAS);
    await Promise.all([0,1,2,3].map(async()=>{while(i<all.length&&bad<10){const u=all[i++];try{if(!(await offCache(c,u)).ok)bad++;}catch(e){bad++;}done++;el.textContent="Baixando: "+done+" de "+all.length;}}));
    toast(bad?"Algumas imagens não baixaram. Toque de novo para continuar.":"Imagens guardadas neste celular.",5000);}
  catch(e){console.error(e);toast("Não consegui guardar as imagens. Confira o espaço do celular.");}
  finally{S.imgAll=false;b.disabled=false;imgAllState();}};
