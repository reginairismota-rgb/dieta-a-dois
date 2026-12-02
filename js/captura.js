/* A Dois · Gastos automáticos: o endereço pessoal que o MacroDroid (ou Tasker) chama com o texto da notificação do banco.
   A Edge Function "gasto" lê o valor e a loja e guarda o gasto na caixa de revisão (financas.js, "Gastos detectados").
   Precisa do gastos_detectados.sql e da função publicada (passo a passo no README).
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
S.cap={token:null,for:null,busy:false,err:""};
const capUrl=t=>String((window.APP_CONFIG||{}).SUPABASE_URL||"").replace(/\/+$/,"")+"/functions/v1/gasto?k="+t;
const CAP_BODY='{"app":"NOME DO APP","title":"TÍTULO DA NOTIFICAÇÃO","text":"TEXTO DA NOTIFICAÇÃO"}';
async function capFetch(renew){
  S.cap.busy=true;S.cap.err="";S.sigs.cap="";renderCapture();
  try{const t=await q(S.sb.rpc("fin_capture_key",{p_person:S.me,p_renew:!!renew}));
    if(!t)throw new Error("sem casal");S.cap.token=t;S.cap.for=S.me;}
  catch(e){console.error(e);S.cap.err=finMissing(e)?"Falta rodar o script gastos_detectados.sql no Supabase (veja o README).":isNetErr(e)?"Sem internet: abra esta tela de novo com conexão.":"Não consegui buscar o endereço.";}
  S.cap.busy=false;S.sigs.cap="";renderCapture();}
function renderCapture(){const el=$("#cap-box");if(!el||!S.me)return;const C=S.cap;
  if(C.for!==S.me){C.token=null;C.for=null;}
  /* busca o endereço quando a seção é aberta */
  if(S.tab==="ajustes"&&S.aj==="gastos"&&!C.token&&!C.busy&&!C.err&&S.fin.capOk&&navigator.onLine)setTimeout(()=>capFetch(false),0);
  const who=esc(pname(S.me));
  if(!S.fin.capOk){setHTML(el,"cap",`<p class="small">Para usar, rode uma vez o script <b>gastos_detectados.sql</b> no Supabase e publique a função <b>gasto</b>. O passo a passo está no README.</p>`);return;}
  const url=C.token?capUrl(C.token):"";
  setHTML(el,"cap",`<h3>Endereço de ${who}</h3>
    ${C.err?`<p class="small late">${esc(C.err)}</p><div><button class="btn ghost sm" type="button" data-act="caprefresh">Tentar de novo</button></div>`
      :url?`<div class="code" id="cap-url">${esc(url)}</div>
    <div class="row"><button class="btn sm" type="button" data-act="capcopy">Copiar endereço</button><button class="btn ghost sm" type="button" data-act="captest">Enviar teste</button><button class="btn ghost sm${armCls("caprenew")}" type="button" data-act="caprenew">${armTxt("caprenew","Trocar endereço")}</button></div>
    <p class="muted small">Este endereço é só seu e funciona como uma senha: quem tiver ele consegue pôr gastos na sua caixa. Se vazar, toque em Trocar endereço.</p>`
      :`<p class="muted small">Buscando…</p>`}
    <h3>Configurar no MacroDroid</h3>
    <ol class="steps small">
      <li>Instale o <b>MacroDroid</b> (grátis na Play Store) e, quando ele pedir, permita o acesso às notificações.</li>
      <li>Crie uma macro. Gatilho: <b>Notificação → Notificação recebida</b>, escolhendo os apps do seu banco e da carteira (Nubank, Itaú, Google Wallet…).</li>
      <li>Ação: <b>Web → Requisição HTTP</b>. Método <b>POST</b>, o endereço acima e o corpo em <b>JSON</b>:</li>
    </ol>
    <div class="code">${esc(CAP_BODY)}</div>
    <p class="muted small">Troque cada texto em maiúsculas pelo <b>texto mágico</b> correspondente do MacroDroid (botão "…" ao lado do campo): nome do app, título e texto da notificação.</p>
    <div><button class="btn ghost sm" type="button" data-act="capcopybody">Copiar corpo</button></div>
    <p class="muted small">Reconhece Nubank, Itaú, Bradesco, Santander, Inter, C6, PicPay, Mercado Pago, Google Wallet e Samsung Wallet, e tenta ler os outros bancos. Pix e transferências recebidas, estornos e avisos de fatura são ignorados. Nada é lançado sozinho: os gastos esperam sua confirmação em Finanças › Gastos.</p>`);}
async function capCopy(t,ok){try{await navigator.clipboard.writeText(t);toast(ok);}catch(e){toast("Toque e segure no texto para copiar.");}}
Object.assign(ACT,{
  capcopy(){if(S.cap.token)capCopy(capUrl(S.cap.token),"Endereço copiado. Cole na ação Requisição HTTP do MacroDroid.");},
  capcopybody(){capCopy(CAP_BODY,"Corpo copiado.");},
  caprefresh(){S.cap.err="";capFetch(false);},
  async caprenew(){if(S.confirmDel!=="caprenew"){armConfirm("caprenew");return;}S.confirmDel=null;
    await capFetch(true);if(S.cap.token&&!S.cap.err)toast("Endereço novo criado. Troque também no MacroDroid: o antigo parou de funcionar.",5000);},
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
