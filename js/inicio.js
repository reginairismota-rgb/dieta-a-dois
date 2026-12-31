/* A Dois · Entrada: login, casal, tempo real e início do app.
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
/* ---------- entrada, conta, casal e tempo real ---------- */
function show(id){["boot","need","auth","casal","pick","app"].forEach(x=>{$("#"+x).hidden=x!==id;});
  /* o botão + e as folhas ficam fora do #app: somem nas telas de entrada */
  if(id!=="app"){closeSheet(true);$("#fab").hidden=true;}}
function showAuth(){show("auth");$("#lg-msg").textContent="";lgModeUI();}
function lgModeUI(){const up=S.signup;$("#lg-title").textContent=up?"Criar conta":"Entrar";$("#lg-btn").textContent=up?"Criar conta":"Entrar";
  $("#lg-pass").autocomplete=up?"new-password":"current-password";$("#lg-mode").textContent=up?"Já tenho conta":"Criar conta";$("#lg-msg").textContent=up?"A senha precisa ter pelo menos 6 caracteres.":"";}
$("#loginf").addEventListener("submit",async e=>{e.preventDefault();const msg=$("#lg-msg"),email=$("#lg-email").value.trim(),password=$("#lg-pass").value;
  if(S.signup){msg.textContent="Criando conta…";
    const {data,error}=await S.sb.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}});
    if(error){msg.textContent=/not allowed|disabled/i.test(error.message||"")?"A criação de contas está desligada no Supabase. Peça para quem cuida do app criar a sua conta.":/registered|exists/i.test(error.message||"")?"Esse e-mail já tem conta. Toque em “Já tenho conta: entrar”.":/password/i.test(error.message||"")?"Senha fraca. Use pelo menos 6 caracteres.":"Não consegui criar a conta: "+(error.message||"confira a internet.");return;}
    if(!data.session){msg.textContent="Conta criada. Abra o e-mail que chegou para confirmar e depois entre aqui.";S.signup=false;$("#lg-title").textContent="Entrar";$("#lg-btn").textContent="Entrar";$("#lg-mode").textContent="Criar conta";$("#lg-pass").value="";return;}
    $("#lg-pass").value="";await enter();return;}
  msg.textContent="Entrando…";
  const {error}=await S.sb.auth.signInWithPassword({email,password});
  if(error){msg.textContent=/confirm/i.test(error.message||"")?"Confirme o e-mail primeiro (veja a caixa de entrada) e tente de novo.":"E-mail ou senha incorretos.";return;}
  $("#lg-pass").value="";await enter();});
/* descobre o casal desta conta. false = conta ainda sem casal */
async function loadCouple(){
  const r=await S.sb.from("couples").select("id,name,invite_code").limit(1);
  if(r.error){if(finMissing(r.error)){S.multi=false;S.couple=null;try{localStorage.setItem("dad-couple-info",JSON.stringify({multi:false,couple:null}));}catch(e){}return true;}throw r.error;}
  S.multi=true;S.couple=r.data[0]||null;if(!S.couple)return false;
  try{localStorage.setItem("dad-couple-info",JSON.stringify({multi:true,couple:S.couple}));}catch(e){}
  try{const m=await S.sb.from("couple_members").select("user_id");S.members=m.error?0:m.data.length;}catch(e){S.members=0;}
  let prev=null;try{prev=localStorage.getItem("dad-couple");}catch(e){}
  if(prev&&prev!==S.couple.id){S.me=null;await offClear();try{localStorage.removeItem("dad-me");}catch(e){}}
  return true;
}
function renderCouple(){
  const el=$("#couple-body");if(!el)return;
  if(!S.multi){el.innerHTML=`<p class="muted small">Para separar casais, rode o <b>casais.sql</b> no Supabase e abra o app de novo.</p>`;return;}
  const c=S.couple;if(!c)return;
  const sig=c.id+c.name+c.invite_code+S.members;if(el.dataset.sig===sig&&el.innerHTML)return;el.dataset.sig=sig;
  el.innerHTML=`<form class="f" id="cnf"><label>Nome do casal<input type="text" id="cn-name" value="${esc(c.name)}" autocomplete="off" required></label><button class="btn ghost" type="submit">Salvar nome</button></form>
    <p class="muted small">${S.members>=2?"As duas contas já estão aqui.":"Código para a outra pessoa entrar:"}</p>
    <div class="code">${esc(c.invite_code)}</div>
    <div class="row"><button class="btn ghost sm" type="button" data-act="copyinvite">Enviar convite</button><button class="btn ghost sm" type="button" data-act="newinvite">Gerar código novo</button></div>
    ${info("Outro casal não usa este código: cria a própria conta e toca em “Criar um casal novo”.")}`;
}
document.addEventListener("submit",async e=>{
  const id=e.target.id;if(!["cjf","ccf","cnf"].includes(id))return;e.preventDefault();
  const msg=$("#cc-msg"),btn=e.target.querySelector("button[type=submit]");
  const errTxt=er=>(er&&er.message&&!/fetch|network/i.test(er.message))?er.message:"Não consegui. Confira a internet.";
  if(id==="cnf"){const n=$("#cn-name").value.trim();if(!n)return;
    if(await mut(S.sb.from("couples").update({name:n}).eq("id",S.couple.id),null,"Nome salvo.")){S.couple.name=n;renderCouple();}return;}
  btn.disabled=true;msg.textContent=id==="cjf"?"Entrando no casal…":"Criando o espaço…";
  try{
    if(id==="cjf")await q(S.sb.rpc("join_couple",{code:$("#cj-code").value}));
    else await q(S.sb.rpc("create_couple",{couple_name:$("#cc-name").value,name_a:$("#cc-a").value,name_b:$("#cc-b").value}));
    msg.textContent="";S.me=null;try{localStorage.removeItem("dad-me");}catch(er){}
    await enter();
  }catch(er){console.error(er);msg.textContent=errTxt(er);}
  finally{btn.disabled=false;}
});
let rtStarted=false,rtOk=false,rtDown=false,rtCh=null,rtRetry=null;
function startRealtime(){
  if(rtStarted)return;rtStarted=true;
  const reload=TLOAD,timers={};
  const onChange=p=>{
    const n=reload[p.table];if(!n)return;
    if(TRT[p.table]){trEvent(p);return;}
    clearTimeout(timers[n]);timers[n]=setTimeout(()=>load(n),200);
    if(p.table==="shopping"&&p.eventType==="UPDATE"&&p.new&&p.new.bought&&p.new.bought_by&&p.new.bought_by!==S.me&&S.people[p.new.bought_by]){
      if(S.tab!=="compras")S.dot=true;toast(S.people[p.new.bought_by].name+" comprou: "+p.new.name,5000);}
  };
  /* acompanha a conexão: ao voltar depois de uma queda, recarrega o que pode ter mudado;
     se o canal fechar de vez, abre outro */
  const sub=()=>{
    const ch=rtCh=S.sb.channel("casal").on("postgres_changes",{event:"*",schema:"public"},onChange);
    ch.subscribe(st=>{
      if(ch!==rtCh)return; // aviso de um canal antigo, já trocado
      if(st==="SUBSCRIBED"){rtOk=true;flushQueue();if(rtDown){rtDown=false;refreshAll();}}
      else if(st==="CHANNEL_ERROR"||st==="TIMED_OUT"||st==="CLOSED"){
        rtOk=false;rtDown=true;
        if(st==="CLOSED"&&!rtRetry)rtRetry=setTimeout(()=>{rtRetry=null;const old=rtCh;rtCh=null;S.sb.removeChannel(old).catch(()=>{}).finally(sub);},5000);
      }
    });
  };
  sub();
}
function openApp(){
  show("app");
  $("#wf-date").value=todayStr();$("#lf-time").value=nowHM();
  store();renderAll();startRealtime();
}
/* abertura rápida: com a cópia local e a pessoa já escolhida neste celular, mostra o app na hora
   e atualiza os dados por trás (a tela se redesenha sozinha quando eles chegam) */
function enterFast(){
  let saved=null;try{saved=JSON.parse(localStorage.getItem("dad-couple-info")||"null");}catch(e){}
  if(!saved||!S.me)return false;
  S.multi=!!saved.multi;S.couple=saved.couple||null;
  if(!snapLoad())return false;
  S.hasData=true;openApp();
  (async()=>{
    const was=S.couple&&S.couple.id;
    try{if(!(await loadCouple())||(S.couple&&S.couple.id)!==was){await enter(true);return;}}
    catch(e){console.error(e);if(isNetErr(e)){S.offline=true;offlineBanner();}return;}
    store();await refreshAll();flushQueue();
  })();
  return true;
}
async function enter(slow){
  if(!slow&&enterFast())return;
  show("boot");
  const bootErr=t=>{const b=$("#boot");b.className="center";b.removeAttribute("aria-busy");b.innerHTML="<h1>A <span class='acc'>Dois</span></h1><p class='muted'>"+t+"</p>";};
  try{if(!(await loadCouple())){$("#cc-msg").textContent="";show("casal");return;}}
  catch(e){console.error(e);
    /* sem internet: usa o casal guardado da última vez */
    let saved=null;try{saved=JSON.parse(localStorage.getItem("dad-couple-info")||"null");}catch(er){}
    if(!isNetErr(e)||!saved){bootErr("Não consegui carregar. Confira a internet e abra de novo.");return;}
    S.multi=!!saved.multi;S.couple=saved.couple||null;}
  store();
  await refreshAll();
  if(!S.hasData){bootErr("Sem internet e ainda não há dados guardados neste celular. Conecte e abra de novo.");return;}
  flushQueue();
  if(!S.me){$("#pick-btns").innerHTML=["a","b"].map(p=>`<button class="btn" type="button" data-pick="${p}" style="width:100%;margin-bottom:10px;${p==="b"?"background:var(--b)":"background:var(--a)"}">${esc(S.people[p].name)}</button>`).join("");$("#pick-couple").textContent=S.couple?S.couple.name:"";show("pick");return;}
  openApp();
}
document.addEventListener("click",e=>{const b=e.target.closest("[data-pick]");if(!b)return;S.me=b.dataset.pick;S.sel=S.me;store();openApp();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&S.sb&&!$("#app").hidden)refreshIfStale();});
/* a internet voltou: busca o que mudou enquanto estava sem conexão */
window.addEventListener("online",async()=>{renderNet();if(S.sb&&!$("#app").hidden){await flushQueue();await refreshAll();}});
window.addEventListener("offline",()=>{renderNet();});
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();S.installEvt=e;if(!$("#app").hidden)renderAjustes();});
$("#sf-cat").innerHTML=CATS.map(c=>`<option>${esc(c)}</option>`).join("");
function fillPick(){const sig=allRecipes().map(r=>r.id).join("|");if(S.pickSig===sig)return;S.pickSig=sig;const cur=$("#lf-pick").value;$("#lf-pick").innerHTML=`<option value="">Escolher uma receita…</option>`+allRecipes().map(r=>`<option value="${esc(r.id)}">${esc(r.name)} (${r.kcal} kcal)</option>`).join("");$("#lf-pick").value=cur;}

/* rolar para baixo esconde o cabeçalho e a barra de baixo (mais espaço para o conteúdo); rolar para cima traz de volta.
   --abv é a altura visível do cabeçalho, para o que gruda logo abaixo dele (cronômetro do treino) */
let lastY=window.scrollY,abH=0;
function setBars(off){if(document.body.classList.contains("bars-off")===off)return;document.body.classList.toggle("bars-off",off);document.documentElement.style.setProperty("--abv",(off?0:abH)+"px");}
function showBars(){setBars(false);}
window.addEventListener("scroll",()=>{
  const y=window.scrollY,a=document.querySelector(".appbar");if(a)a.classList.toggle("scrolled",y>4);
  document.body.classList.toggle("scrolled-y",y>40);
  const d=y-lastY;
  if(y<=abH||document.body.classList.contains("sheet-open"))setBars(false);
  else if(d>6)setBars(true);else if(d<-6)setBars(false);
  if(Math.abs(d)>6||y<=abH)lastY=y;
},{passive:true});
/* altura do cabeçalho fixo */
{const ab=document.querySelector(".appbar");if(ab&&window.ResizeObserver)new ResizeObserver(()=>{abH=ab.offsetHeight;document.documentElement.style.setProperty("--abh",abH+"px");if(!document.body.classList.contains("bars-off"))document.documentElement.style.setProperty("--abv",abH+"px");}).observe(ab);}
/* versão nova: o service worker novo assume o controle (skipWaiting + clients.claim) e o app avisa.
   Na primeira instalação não há controle anterior, então não avisa. */
function watchUpdates(reg){
  let prev=navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{if(prev)showUpdate();prev=navigator.serviceWorker.controller;});
  const check=()=>{if(reg)reg.update().catch(()=>{});};
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)check();});
  setInterval(check,60*60*1000);
}
function showUpdate(){const el=$("#update");if(el)el.hidden=false;}
ACT.appupdate=()=>{location.reload();};
async function start(){
  try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});}catch(e){} // pede para o celular não apagar a cópia local
  if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").then(watchUpdates).catch(()=>{});
  const C=window.APP_CONFIG||{};
  if(!C.SUPABASE_URL||!C.SUPABASE_ANON_KEY||/COLE|xxxx/i.test(C.SUPABASE_URL+C.SUPABASE_ANON_KEY)){show("need");return;}
  if(!window.supabase){$("#boot").className="center";$("#boot").innerHTML="<h1>A <span class='acc'>Dois</span></h1><p class='muted'>Sem internet para carregar o app. Conecte e abra de novo.</p>";return;}
  /* sem as novas tentativas automáticas do Supabase (até ~7 s por leitura sem rede): o app tem a própria
     recuperação (fila de gravações, cópia local e recarga ao reconectar) e assim abre logo com a cópia */
  S.sb=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_ANON_KEY,{db:{retry:false},global:{fetch:(u,i)=>{
    /* login vencido e sem rede para renovar: o Supabase mandaria o pedido como visitante, e o banco responderia "nada" */
    if(/\/rest\/v1\//.test(String(u))&&new Headers(i&&i.headers).get("authorization")==="Bearer "+C.SUPABASE_ANON_KEY)return Promise.reject(new TypeError("Failed to fetch (sem login)"));
    return fetch(u,i);}}});
  offInstall(S.sb);
  /* o login foi recusado de vez com o app aberto: pede para entrar de novo (a fila continua guardada) */
  S.sb.auth.onAuthStateChange(ev=>{if(ev==="SIGNED_OUT"&&!$("#app").hidden)showAuth();});
  /* Com o login guardado, abre já e confere o login por trás: o login vence em 1 h e, sem internet, renová-lo
     fica tentando por até 30 s (a tela ficava parada). Só vai para o login se ele foi recusado de verdade. */
  let stored=false;try{stored=Object.keys(localStorage).some(k=>/^sb-.+-auth-token$/.test(k));}catch(e){}
  const sess=S.sb.auth.getSession().then(r=>r,e=>({data:{},error:e}));
  const authOk=({data,error})=>!!(data&&data.session)||(stored&&!!error&&(error.name==="AuthRetryableFetchError"||isNetErr(error)));
  if(!stored){if(!authOk(await sess)){showAuth();return;}await enter();return;}
  sess.then(r=>{if(!authOk(r)){S.sb.auth.signOut({scope:"local"}).catch(()=>{});showAuth();}});
  await enter();
}
start();
