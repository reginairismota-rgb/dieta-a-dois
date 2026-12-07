/* A Dois · Notificação direta no celular, junto com o ntfy.
   No navegador é Web Push; dentro do app Android é o Firebase (endpoint "fcm:TOKEN").
   O celular se inscreve, a inscrição vai para a tabela push_subscriptions, e o banco manda os avisos
   pela Edge Function "push". Precisa da chave pública VAPID em config.js e, no app, do Firebase (passo a passo no README).
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
/* ---------- dentro do app Android (Capacitor) ---------- */
const nativo=()=>!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
const NATP={};
const natPlugin=n=>{if(!nativo()||!window.capacitorExports)return null;return NATP[n]||(NATP[n]=capacitorExports.registerPlugin(n));};
const fcmTok=()=>{try{return localStorage.getItem("dad-fcm")||"";}catch(e){return "";}};
/* pede o token do Firebase: chega pelo evento "registration" depois do register() */
function fcmRegister(){const P=natPlugin("PushNotifications");
  return new Promise(async(ok,fail)=>{const hs=[],end=()=>hs.forEach(h=>h.remove());
    const t=setTimeout(()=>{end();fail(new Error("o Firebase não respondeu"));},20000);
    hs.push(await P.addListener("registration",r=>{clearTimeout(t);end();ok(r.value);}));
    hs.push(await P.addListener("registrationError",r=>{clearTimeout(t);end();fail(new Error(r.error||"erro no Firebase"));}));
    try{await P.register();}catch(e){clearTimeout(t);end();fail(e);}});}
async function fcmSave(tok){
  await q(S.sb.from("push_subscriptions").upsert({person:S.me,endpoint:"fcm:"+tok,p256dh:"",auth:"",user_agent:navigator.userAgent.slice(0,200)},{onConflict:"endpoint"}));
  try{localStorage.setItem("dad-fcm",tok);}catch(e){}}
/* com o app aberto, o Android não mostra o aviso na barra: aparece aqui */
if(nativo())setTimeout(()=>{const P=natPlugin("PushNotifications");if(P)P.addListener("pushNotificationReceived",n=>toast([n.title,n.body].filter(Boolean).join(": "),6000)).catch(()=>{});},0);
const pushKey=()=>String((window.APP_CONFIG||{}).VAPID_PUBLIC_KEY||"").trim();
const pushSupported=()=>"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const isStandalone=()=>(window.matchMedia&&matchMedia("(display-mode: standalone)").matches)||navigator.standalone===true;
function b64u(s){const p="=".repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(b,c=>c.charCodeAt(0));}
const sameKey=(a,b)=>{if(!a||!b)return false;a=new Uint8Array(a);if(a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true;};
async function pushSub(){try{const reg=await navigator.serviceWorker.getRegistration();return reg?await reg.pushManager.getSubscription():null;}catch(e){return null;}}
/* estado deste celular */
async function pushState(){
  if(nativo()){const G=natPlugin("Gastos"),P=natPlugin("PushNotifications");
    try{if(!(await G.estado()).firebase)return "sem-firebase";const p=await P.checkPermissions();
      if(p.receive==="denied")return "bloqueado-app";return p.receive==="granted"&&fcmTok()?"ativo":"inativo";}
    catch(e){console.warn(e);return "sem-firebase";}}
  if(!pushKey())return "sem-chave";
  if(!pushSupported())return isIOS()&&!isStandalone()?"ios-instalar":"sem-suporte";
  if(Notification.permission==="denied")return "bloqueado";
  return (await pushSub())?"ativo":"inativo";}
/* guarda (ou atualiza) a inscrição no banco */
async function pushSave(sub){const j=sub.toJSON();
  await q(S.sb.from("push_subscriptions").upsert({person:S.me,endpoint:j.endpoint,p256dh:j.keys.p256dh,auth:j.keys.auth,user_agent:navigator.userAgent.slice(0,200)},{onConflict:"endpoint"}));}
const PUSH_TXT={
  "sem-chave":"A notificação direta ainda não foi configurada neste app (falta a chave em config.js; veja o README).",
  "sem-suporte":"Este navegador não aceita. Use o ntfy.",
  "ios-instalar":"No iPhone, instale antes: Compartilhar › “Adicionar à Tela de Início”.",
  "bloqueado":"Bloqueadas. Libere nas configurações do navegador.",
  "sem-firebase":"Os avisos diretos no app ainda não foram configurados (falta o Firebase; veja o README). Use o ntfy.",
  "bloqueado-app":"Bloqueadas. Libere em Configurações › Apps › A Dois › Notificações.",
  "ativo":"Ativada neste celular.",
  "inativo":"Avisos direto no celular, sem o ntfy."};
async function renderPush(){const el=$("#push-box");if(!el)return;const st=await pushState();S.pushSt=st;
  if(st==="ativo"&&!S.pushSynced&&navigator.onLine){S.pushSynced=true;
    if(nativo())fcmRegister().then(fcmSave).catch(e=>console.warn("inscrição",e)); // o token pode ter mudado
    else{const sub=await pushSub();if(sub)pushSave(sub).catch(e=>console.warn("inscrição",e));}}
  const btns=st==="inativo"?`<button class="btn sm" type="button" data-act="pushon">Ativar neste celular</button>`
    :st==="ativo"?`<button class="btn ghost sm" type="button" data-act="pushtest">Enviar teste</button><button class="btn ghost sm" type="button" data-act="pushoff">Desativar</button>`:"";
  setHTML(el,"push",`<h3>Notificação direta</h3><p class="muted small">${PUSH_TXT[st]}</p>${btns?`<div class="row">${btns}</div>`:""}`);}
Object.assign(ACT,{
  async pushon(){
    if(nativo()){const P=natPlugin("PushNotifications");
      try{const p=await P.requestPermissions();
        if(p.receive!=="granted"){toast("Sem permissão, a notificação direta não funciona. Se mudar de ideia, libere em Configurações › Apps › A Dois.",5000);}
        else{await fcmSave(await fcmRegister());S.pushSynced=true;toast("Notificação direta ativada neste celular.");}}
      catch(e){console.error(e);toast(finMissing(e)?"Falta rodar o script avisos_por_casal.sql no Supabase.":isNetErr(e)?"Sem internet: tente de novo com conexão.":"Não consegui ativar: "+(e&&e.message||"erro desconhecido"),5000);}
      S.sigs.push="";renderPush();return;}
    if(!pushSupported()||!pushKey()){renderPush();return;}
    try{
      const perm=await Notification.requestPermission();
      if(perm!=="granted"){toast("Sem permissão, a notificação direta não funciona. Se mudar de ideia, libere nas configurações do navegador.",5000);renderPush();return;}
      const reg=await navigator.serviceWorker.ready,key=b64u(pushKey());
      let sub=await reg.pushManager.getSubscription();
      if(sub&&!sameKey(sub.options&&sub.options.applicationServerKey,key)){await sub.unsubscribe();sub=null;} // a chave do app mudou
      if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
      await pushSave(sub);S.pushSynced=true;toast("Notificação direta ativada neste celular.");
    }catch(e){console.error(e);
      toast(finMissing(e)?"Falta rodar o script avisos_por_casal.sql no Supabase.":isNetErr(e)?"Sem internet: tente de novo com conexão.":"Não consegui ativar: "+(e&&e.message||"erro desconhecido"),5000);}
    S.sigs.push="";renderPush();},
  async pushoff(){
    if(nativo()){const tok=fcmTok();
      try{if(tok)await q(S.sb.from("push_subscriptions").delete().eq("endpoint","fcm:"+tok));
        await natPlugin("PushNotifications").unregister().catch(()=>{});try{localStorage.removeItem("dad-fcm");}catch(e){}
        toast("Notificação direta desativada neste celular.");}
      catch(e){console.error(e);toast(saveErr(e));}
      S.sigs.push="";renderPush();return;}
    const sub=await pushSub();
    try{if(sub){await q(S.sb.from("push_subscriptions").delete().eq("endpoint",sub.endpoint));await sub.unsubscribe();}toast("Notificação direta desativada neste celular.");}
    catch(e){console.error(e);toast(saveErr(e));}
    S.sigs.push="";renderPush();},
  async pushtest(){
    try{const ok=await q(S.sb.rpc("push_test",{p_person:S.me}));
      toast(ok?"Enviado. Deve chegar em alguns segundos.":"O banco não achou este celular ou falta configurar o envio (app_secrets). Veja o README.",5000);}
    catch(e){console.error(e);toast(finMissing(e)?"Falta rodar o script avisos_por_casal.sql no Supabase.":saveErr(e),5000);}}
});
