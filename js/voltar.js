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
function armBack(){if(!(history.state&&history.state.dad))try{history.pushState({dad:1},"");}catch(e){}}
function backStep(){
  if(S.tab==="planos"&&S.tr.open){S.tr.open=null;S.tr.eset=null;trRefresh();return true;}
  if(S.tr.menu){S.tr.menu=null;S.confirmDel=null;S.sigs.treino="";renderTreino();return true;}
  if(S.tr.pick){ACT.pkback();return true;}
  if(S.exv){ACT.exvback();return true;}
  if(S.tab==="planos"&&S.tr.plan){ACT.trback();return true;}
  const t=prevTab();
  if(t){S.exv=null;S.tab=t;if(t==="compras")S.dot=false;store();renderAll();window.scrollTo({top:0});return true;}
  return false;
}
window.addEventListener("popstate",()=>{
  if($("#app").hidden)return;
  backing=true;let ok;try{ok=backStep();}finally{backing=false;}
  if(ok)armBack();
  else toast("Toque em voltar de novo para sair",2500);
});
/* depois do aviso de saída (ou se o navegador ignorou a guarda criada sem toque), qualquer toque arma de novo */
document.addEventListener("click",()=>{if(!$("#app").hidden)armBack();},true);
armBack();
