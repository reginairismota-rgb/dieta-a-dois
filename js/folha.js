/* A Dois · Folha inferior (painel que sobe de baixo) e botão "+" de cada tela.
   Os formulários de criar (registrar refeição e peso, item de compra, gasto, conta e meta) moram em folhas
   no fim do index.html; o botão "+" abre a da aba atual. Os arquivos de js/ compartilham o escopo global. */
"use strict";
/* aba → [folha, texto do botão] */
const FAB={refeicoes:["sh-meal","Registrar"],peso:["sh-peso","Registrar peso"],compras:["sh-shop","Adicionar item"],
  fgastos:["sh-gasto","Lançar gasto"],fcontas:["sh-conta","Nova conta"],fmetas:["sh-meta","Nova meta"]};
let sheetFrom=null;
const shown=el=>!!(el&&el.offsetParent!==null);
/* noFocus: não põe o cursor num campo (o teclado cobriria a câmera do leitor) */
function openSheet(id,noFocus){
  if(S.sheet===id)return;
  closeSheet(true);
  const el=document.getElementById(id);if(!el)return;
  if(id==="sh-meal"&&!$("#lf-name").value)$("#lf-time").value=nowHM();
  if(id==="sh-peso"&&!$("#wf-date").value)$("#wf-date").value=todayStr();
  sheetFrom=document.activeElement;S.sheet=id;el.hidden=false;el.querySelector(".sheet-body").scrollTop=0;
  document.body.classList.add("sheet-open");renderFab();
  /* o primeiro campo de texto já vem com o cursor, para digitar direto (menos se a pessoa já tocou em outro campo) */
  const first=[...el.querySelectorAll("input[type=text],input[type=number],input:not([type])")].find(shown);
  if(first&&!noFocus)setTimeout(()=>{if(S.sheet===id&&!(el.contains(document.activeElement)&&document.activeElement.matches("input,select,textarea")))try{first.focus({preventScroll:true});}catch(e){}},60);
}
function closeSheet(quiet){
  if(S.fin)S.fin.inboxId=null; // gasto detectado sendo lançado pela folha (financas.js)
  if(!S.sheet)return;if(S.sheet==="sh-meal"||S.sheet==="sh-shop")bcReset();const el=document.getElementById(S.sheet);if(el)el.hidden=true;S.sheet=null;
  document.body.classList.remove("sheet-open");renderFab();
  if(!quiet&&sheetFrom&&document.contains(sheetFrom))try{sheetFrom.focus({preventScroll:true});}catch(e){}
  sheetFrom=null;
}
/* depois de salvar com sucesso */
function sheetDone(){closeSheet();}
function renderFab(){
  const b=$("#fab");if(!b)return;const f=FAB[S.tab],finOff=/^f/.test(S.tab)&&S.fin&&!S.fin.ok;
  b.hidden=!f||!!S.sheet||!!S.exv||finOff||$("#app").hidden;if(f)$("#fab-t").textContent=f[1];
}
ACT.fab=()=>{const f=FAB[S.tab];if(f)openSheet(f[0]);};
ACT.sheet=b=>openSheet(b.dataset.id);
ACT.sheetclose=()=>closeSheet();
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&S.sheet)closeSheet();});
/* arrastar a alça (ou o título) para baixo fecha */
{let y0=null,panel=null;
  document.addEventListener("touchstart",e=>{const h=e.target.closest(".sheet-grab,.sheet-head");if(!h||!S.sheet)return;panel=h.closest(".sheet-panel");y0=e.touches[0].clientY;},{passive:true});
  document.addEventListener("touchmove",e=>{if(y0==null)return;const dy=Math.max(0,e.touches[0].clientY-y0);panel.style.transform=dy?`translateY(${dy}px)`:"";},{passive:true});
  document.addEventListener("touchend",e=>{if(y0==null)return;const dy=e.changedTouches[0].clientY-y0;panel.style.transform="";y0=null;if(dy>80)closeSheet();panel=null;});
}
/* ---------- aparência: escuro, claro ou automático (pelo sistema) ---------- */
function curTheme(){return document.documentElement.dataset.theme||"dark";}
function applyTheme(){
  const t=curTheme(),light=t==="light"||(t==="auto"&&window.matchMedia&&matchMedia("(prefers-color-scheme: light)").matches);
  const m=document.querySelector('meta[name="theme-color"]');if(m)m.content=light?"#F6F4F5":"#09090B";
  document.querySelectorAll("#theme-seg [data-t]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.t===t)));
}
ACT.theme=b=>{document.documentElement.dataset.theme=b.dataset.t;try{localStorage.setItem("dad-theme",b.dataset.t);}catch(e){}applyTheme();};
try{matchMedia("(prefers-color-scheme: light)").addEventListener("change",applyTheme);}catch(e){}
applyTheme();
