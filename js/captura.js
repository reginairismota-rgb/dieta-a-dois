/* A Dois · Gastos automáticos: o endereço pessoal que o app Android A Dois (pasta android/) chama com o texto
   da notificação do banco. Aberta dentro do app, esta tela passa o endereço sozinha e mostra os ajustes do leitor
   (plugin nativo "Gastos"); no navegador, ensina a instalar o app. Outro app de automação (Tasker, MacroDroid…) também pode chamar o mesmo endereço.
   A Edge Function "gasto" lê o valor e a loja e guarda o gasto na caixa de revisão (financas.js, "Gastos detectados").
   Precisa do gastos_detectados.sql e da função publicada (passo a passo no README).
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
S.cap={token:null,for:null,busy:false,err:"",nat:null};
const capUrl=t=>String((window.APP_CONFIG||{}).SUPABASE_URL||"").replace(/\/+$/,"")+"/functions/v1/gasto?k="+t;
/* dentro do app: lê o estado do leitor (acesso, bateria, bancos, últimos envios) e entrega o endereço */
async function capNat(){const G=natPlugin("Gastos");if(!G)return;
  try{let st=await G.estado();
    if(S.cap.token&&st.url!==capUrl(S.cap.token)){await G.salvarEndereco({url:capUrl(S.cap.token)});st=await G.estado();}
    S.cap.nat=st;}catch(e){console.error(e);S.cap.nat=null;}
  /* a caixa de banco que acabou de ser tocada segura o foco, e a tela não se redesenharia (setHTML) */
  const a=document.activeElement;if(a&&a.type==="checkbox"&&a.closest("#cap-box"))a.blur();
  S.sigs.cap="";renderCapture();}
/* voltando das configurações do Android (acesso, bateria): atualiza o que mudou */
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&nativo()&&S.tab==="ajustes"&&S.aj==="gastos")capNat();});
/* APK gerado pelo GitHub (.github/workflows/android.yml); dá para trocar em config.js (GASTOS_APK_URL) */
const capApk=()=>(window.APP_CONFIG||{}).GASTOS_APK_URL||"https://github.com/reginairismota-rgb/dieta-a-dois/releases/download/gastos-android/a-dois-gastos.apk";
const capLink=t=>"adois://gasto?url="+encodeURIComponent(capUrl(t));
const CAP_BODY='{"app":"NOME DO APP","title":"TÍTULO DA NOTIFICAÇÃO","text":"TEXTO DA NOTIFICAÇÃO"}';
async function capFetch(renew){
  S.cap.busy=true;S.cap.err="";S.sigs.cap="";renderCapture();
  try{const t=await q(S.sb.rpc("fin_capture_key",{p_person:S.me,p_renew:!!renew}));
    if(!t)throw new Error("sem casal");S.cap.token=t;S.cap.for=S.me;if(nativo())capNat();}
  catch(e){console.error(e);S.cap.err=finMissing(e)?"Falta rodar o script gastos_detectados.sql no Supabase (veja o README).":isNetErr(e)?"Sem internet: abra esta tela de novo com conexão.":"Não consegui buscar o endereço.";}
  S.cap.busy=false;S.sigs.cap="";renderCapture();}
/* no navegador: como instalar o app Android */
const capWebHTML=(url,C)=>`<h3>No celular (Android)</h3>
    <ol class="steps small">
      <li>Baixe e instale o app <b>A Dois</b> para Android (grátis, sem anúncios). É este mesmo app, com o leitor dos avisos do banco.</li>
      <li>Abra o app, entre na sua conta e volte a esta tela (Ajustes › Gastos automáticos) <b>dentro dele</b>: o endereço vai sozinho.</li>
      <li>Siga os passos que aparecem lá: permitir o acesso às notificações e enviar um teste.</li>
    </ol>
    <div class="row"><a class="btn sm" id="cap-apk" href="${esc(capApk())}">Baixar o app</a>${url?`<a class="btn ghost sm" id="cap-open" href="${esc(capLink(C.token))}">Abrir no app</a>`:""}</div>`;
/* dentro do app: o leitor das notificações, passo a passo */
function capNatHTML(){const n=S.cap.nat;if(!n)return `<p class="muted small">Lendo os ajustes deste celular…</p>`;
  const ok=t=>`<span class="good">${t}</span>`,late=t=>`<p class="small late">${t}</p>`;
  const outros=(n.outros||[]).map(o=>`<label class="sw"><input type="checkbox" data-capapp="${esc(o.pkg)}"${o.on?" checked":""}><span>${esc(o.nome)}</span></label>`).join("");
  return `<h3>Neste celular</h3>
    <p class="small">1. Endereço: ${n.enderecoOk?ok("pronto, os gastos vão para o seu A Dois."):"esperando o endereço acima."}</p>
    <p class="small">2. Acesso às notificações: ${n.acesso?ok("permitido."):"ainda não permitido."}</p>
    ${n.acesso?"":`<div class="row"><button class="btn sm" type="button" data-act="capacesso">Permitir</button><button class="btn ghost sm" type="button" data-act="capinfo">Informações do app</button></div>
    <p class="muted small">Toque em Permitir e ligue <b>A Dois</b> na lista. Se o Android disser que é uma “configuração restrita”, toque em Informações do app, no menu ⋮ do canto, em “Permitir configurações restritas”, e volte para Permitir.</p>`}
    ${n.bateria?"":`${late("A economia de bateria pode segurar os gastos no celular.")}<div><button class="btn ghost sm" type="button" data-act="capbateria">Liberar a bateria</button></div>`}
    <h3>Bancos e carteiras</h3>
    <p class="muted small">Desmarque os que você não quer repassar.</p>
    <div class="stack-sm">${(n.bancos||[]).map(b=>`<label class="sw"><input type="checkbox" data-capbank="${esc(b.nome)}"${b.on?" checked":""}><span>${esc(b.nome)}</span></label>`).join("")}</div>
    ${outros?`<p class="muted small">Outros apps que mostraram valores em R$. Marque se for o app do seu banco:</p><div class="stack-sm">${outros}</div>`
      :`<p class="muted small">Seu banco não está na lista? Quando ele mandar uma notificação com valor em R$, ele aparece aqui para você marcar.</p>`}
    <h3>Últimos envios</h3>
    ${n.fila?late(n.fila+(n.fila===1?" aviso guardado":" avisos guardados")+" esperando internet."):""}
    <p class="muted small" style="white-space:pre-line">${esc(n.historico||"Nada enviado ainda.")}</p>`;}
document.addEventListener("change",async e=>{const t=e.target,G=natPlugin("Gastos");if(!G)return;
  if(t.dataset.capbank!=null)await G.marcar({nome:t.dataset.capbank,on:t.checked}).catch(er=>console.error(er));
  else if(t.dataset.capapp!=null)await G.marcar({pkg:t.dataset.capapp,on:t.checked}).catch(er=>console.error(er));
  else return;
  capNat();});
function renderCapture(){const el=$("#cap-box");if(!el||!S.me)return;const C=S.cap;
  if(C.for!==S.me){C.token=null;C.for=null;}
  /* busca o endereço quando a seção é aberta */
  if(S.tab==="ajustes"&&S.aj==="gastos"&&!C.token&&!C.busy&&!C.err&&S.fin.capOk&&navigator.onLine)setTimeout(()=>capFetch(false),0);
  if(S.tab==="ajustes"&&S.aj==="gastos"&&nativo()&&!C.nat&&!C.natBusy){C.natBusy=true;setTimeout(()=>capNat().finally(()=>{C.natBusy=false;}),0);}
  const who=esc(pname(S.me));
  if(!S.fin.capOk){setHTML(el,"cap",`<p class="small">Para usar, rode uma vez o script <b>gastos_detectados.sql</b> no Supabase e publique a função <b>gasto</b>. O passo a passo está no README.</p>`);return;}
  const url=C.token?capUrl(C.token):"";
  setHTML(el,"cap",`<h3>Endereço de ${who}</h3>
    ${C.err?`<p class="small late">${esc(C.err)}</p><div><button class="btn ghost sm" type="button" data-act="caprefresh">Tentar de novo</button></div>`
      :url?`<div class="code" id="cap-url">${esc(url)}</div>
    <div class="row"><button class="btn sm" type="button" data-act="capcopy">Copiar endereço</button><button class="btn ghost sm" type="button" data-act="captest">Enviar teste</button><button class="btn ghost sm${armCls("caprenew")}" type="button" data-act="caprenew">${armTxt("caprenew","Trocar endereço")}</button></div>
    <p class="muted small">Funciona como senha. Se vazar, troque.</p>`
      :`<p class="muted small">Buscando…</p>`}
    ${nativo()?capNatHTML():capWebHTML(url,C)}
    <details class="small"><summary>Usar outro app de automação (Tasker, MacroDroid…)</summary>
      <p class="muted small"><b>POST</b> para o endereço acima a cada notificação do banco, com este <b>JSON</b> (troque o que está em maiúsculas).</p>
      <div class="code">${esc(CAP_BODY)}</div>
      <div><button class="btn ghost sm" type="button" data-act="capcopybody">Copiar corpo</button></div>
    </details>
    ${info("Reconhece Nubank, Itaú, Bradesco, Santander, Inter, C6, PicPay, Mercado Pago, Google Wallet e Samsung Wallet, e tenta os outros. Ignora Pix recebido, estornos e faturas. Nada é lançado sem sua confirmação, menos as contas fixas: se o nome da conta aparece na compra e o valor bate, ela já fica paga.")}`);}
async function capCopy(t,ok){try{await navigator.clipboard.writeText(t);toast(ok);}catch(e){toast("Toque e segure no texto para copiar.");}}
Object.assign(ACT,{
  capacesso(){const G=natPlugin("Gastos");if(G)G.abrirAcesso().catch(()=>toast("Abra Configurações › Notificações › Acesso às notificações."));},
  capinfo(){const G=natPlugin("Gastos");if(G)G.abrirInfo().catch(()=>{});},
  capbateria(){const G=natPlugin("Gastos");if(G)G.liberarBateria().catch(()=>toast("Abra Configurações › Bateria e tire o A Dois da economia."));},
  capcopy(){if(S.cap.token)capCopy(capUrl(S.cap.token),"Endereço copiado.");},
  capcopybody(){capCopy(CAP_BODY,"Corpo copiado.");},
  caprefresh(){S.cap.err="";capFetch(false);},
  async caprenew(){if(S.confirmDel!=="caprenew"){armConfirm("caprenew");return;}S.confirmDel=null;
    await capFetch(true);if(S.cap.token&&!S.cap.err)toast(nativo()?"Endereço novo criado e já trocado neste celular. O antigo parou de funcionar.":"Endereço novo criado. Abra esta tela no app A Dois para ele pegar o novo: o antigo parou de funcionar.",6000);},
  async captest(){if(!S.cap.token)return;
    const cents=String(Math.floor(Math.random()*90)+10);
    try{const r=await fetch(capUrl(S.cap.token),{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({app:"teste",title:"Compra aprovada",text:"Compra de R$ 1,"+cents+" aprovada em TESTE DO A DOIS"})});
      const j=await r.json().catch(()=>({}));
      if(r.ok&&j.status){await load("fin");toast("Funcionou: o teste de R$ 1,"+cents+" apareceu em Finanças › Gastos. Descarte por lá.",6000);}
      else if(r.status===404)toast("A função gasto ainda não foi publicada no Supabase. Veja o README.",6000);
      else toast("O teste não passou: "+(j.error||"erro "+r.status)+".",6000);}
    catch(e){console.error(e);toast(isNetErr(e)?"Sem internet para enviar o teste.":"Não consegui falar com a função gasto. Ela foi publicada? Veja o README.",6000);}}
});
