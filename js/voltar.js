/* A Dois · Botão "voltar" do celular.
   O app troca de tela sem mudar de endereço, então o histórico do navegador teria uma entrada só e o
   voltar do Android fecharia o app. Mantemos uma entrada "de guarda" no histórico: cada voltar a consome,
   desfaz um nível (menu, subtela, aba) e arma a guarda de novo. No Início, avisa e o próximo voltar sai. */
"use strict";
function armBack(){if(!(history.state&&history.state.dad))try{history.pushState({dad:1},"");}catch(e){}}
function backStep(){
  if(S.tab==="planos"&&S.tr.open){S.tr.open=null;S.tr.eset=null;trRefresh();return true;}
  if(S.tr.menu){S.tr.menu=null;S.confirmDel=null;S.sigs.treino="";renderTreino();return true;}
  if(S.tr.pick){ACT.pkback();return true;}
  if(S.exv){ACT.exvback();return true;}
  if(S.tab==="planos"&&S.tr.plan){ACT.trback();return true;}
  if(S.tab!=="hoje"){S.exv=null;S.tab="hoje";store();renderAll();window.scrollTo({top:0});return true;}
  return false;
}
window.addEventListener("popstate",()=>{
  if($("#app").hidden)return;
  if(backStep())armBack();
  else toast("Toque em voltar de novo para sair",2500);
});
/* depois do aviso de saída (ou se o navegador ignorou a guarda criada sem toque), qualquer toque arma de novo */
document.addEventListener("click",()=>{if(!$("#app").hidden)armBack();},true);
armBack();
