/* A Dois · Botão "voltar" do celular.
   O app troca de tela sem mudar de endereço, então o histórico do navegador teria uma entrada só e o
   voltar do Android fecharia o app. Mantemos uma entrada "de guarda" no histórico: cada voltar a consome,
   desfaz um nível (menu, subtela, aba anterior) e arma a guarda de novo. No Início, avisa e o próximo voltar sai. */
"use strict";
/* abas visitadas: toda troca de S.tab passa por renderAll, então anotamos ali */
const tabHist=[];let curTab=S.tab,backing=false;
{const _renderAll=renderAll;renderAll=function(){
  if(S.tab!==curTab){if(!backing&&tabHist[tabHist.length-1]!==curTab){tabHist.push(curTab);if(tabHist.length>30)tabHist.shift();}curTab=S.tab;}
  _renderAll();};}
function prevTab(){while(tabHist.length){const t=tabHist.pop();if(t!==S.tab)return t;}return S.tab!=="hoje"?"hoje":null;}
/* O Chrome do Android pula, no voltar, entradas criadas sem toque do usuário (a de quando o app abre e a que
   recriamos depois de cada voltar). Por isso, no primeiro toque depois disso, criamos uma guarda nova, "com toque". */
let armedByTap=false;
const onGuard=()=>!!(history.state&&history.state.dad);
function armBack(tap){
  if(tap){if(armedByTap&&onGuard())return;try{history.pushState({dad:1},"");armedByTap=true;}catch(e){}return;}
  if(!onGuard())try{history.pushState({dad:1},"");armedByTap=false;}catch(e){}
}
function backStep(){
  if(BC.on){bcClose();return true;}
  if(S.sheet){closeSheet();return true;}
  if(S.tab==="ajustes"&&S.aj){ACT.ajback();return true;}
  if(S.tr.pick){ACT.pkback();return true;}
  if(S.exv){ACT.exvback();return true;}
  if(S.tab==="planos"&&S.tr.open){S.tr.open=null;S.tr.eset=null;trRefresh();return true;}
  if(S.tr.menu){S.tr.menu=null;S.confirmDel=null;S.sigs.treino="";renderTreino();return true;}
  if(S.tab==="planos"&&S.tr.plan){ACT.trback();return true;}
  const t=prevTab();
  if(t){goTab(t);return true;}
  return false;
}
window.addEventListener("popstate",()=>{
  if($("#app").hidden)return;
  backing=true;let ok;try{ok=backStep();}finally{backing=false;}
  if(ok){armedByTap=false;armBack();return;}
  armedByTap=false;
  /* sobrou guarda extra embaixo: desce até a base, para o próximo voltar sair de fato */
  if(onGuard()){try{history.back();}catch(e){}return;}
  toast("Toque em voltar de novo para sair",2500);
});
/* depois do aviso de saída (ou se o navegador ignorou a guarda criada sem toque), qualquer toque arma de novo */
document.addEventListener("click",()=>{if(!$("#app").hidden)armBack(true);},true);
armBack();
