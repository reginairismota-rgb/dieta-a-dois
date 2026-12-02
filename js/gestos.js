/* A Dois · Gestos de toque.
   - Arrastar uma linha para a esquerda apaga (usa o mesmo botão ×, então vale o "Desfazer" de sempre).
   - Arrastar a tela para os lados troca de sub-aba (Refeições ↔ Plano ↔ Receitas…).
   - Puxar para baixo no topo da tela atualiza os dados.
   Os arquivos de js/ compartilham o escopo global. */
"use strict";
/* linhas que podem ser apagadas arrastando */
const SWDEL='[data-act=dellog],[data-act=delitem],[data-act=delw],[data-act=fdelexp]';
const ROW="li,.ate,.item";
/* onde o arrastar para os lados não troca de aba: campos, listas que rolam de lado, gráficos, folhas */
function hScrolls(el){for(;el&&el!==document.body;el=el.parentElement){if(el.scrollWidth>el.clientWidth+2){const o=getComputedStyle(el).overflowX;if(o==="auto"||o==="scroll")return true;}}return false;}
const NOSWIPE="input,select,textarea,.sheet,.chartwrap,.calgrid,.dcal,nav.tabs,#rest,.exedit,.stepper";
function subNeighbor(d){
  const g=grpOf(S.tab),subs=GROUPS[g],cur=S.tab==="backup"?"ajustes":S.tab,i=subs.findIndex(x=>x[0]===cur);
  if(i<0||subs.length<2)return null;const j=i+d;return j>=0&&j<subs.length?subs[j][0]:null;
}
{
  let g=null;
  const reset=()=>{if(g&&g.row){const r=g.row;r.classList.remove("swiping");r.style.transform="";r.style.removeProperty("--sw");}
    if(g&&g.ptr){const p=$("#ptr");if(p&&!p.classList.contains("busy")){p.style.transform="";p.classList.remove("on","ready");}}g=null;};
  document.addEventListener("touchstart",e=>{
    if($("#app").hidden||S.sheet||e.touches.length!==1){g=null;return;}
    const t=e.target,x=e.touches[0].clientX,y=e.touches[0].clientY;
    const row=t.closest(ROW),btn=row&&[...row.querySelectorAll(SWDEL)].find(b=>b.closest(ROW)===row);
    g={x,y,t0:Date.now(),mode:null,dx:0,dy:0,row:btn?row:null,btn,
      sub:!S.exv&&!t.closest(NOSWIPE)&&!hScrolls(t),
      top:window.scrollY<=0&&!t.closest(".sheet,#rest")};
  },{passive:true});
  document.addEventListener("touchmove",e=>{
    if(!g)return;const dx=e.touches[0].clientX-g.x,dy=e.touches[0].clientY-g.y;g.dx=dx;g.dy=dy;
    if(!g.mode){if(Math.abs(dx)<10&&Math.abs(dy)<10)return;g.mode=Math.abs(dx)>Math.abs(dy)*1.3?"h":"v";}
    if(g.mode==="h"&&g.row&&dx<0){const v=Math.max(dx,-140);g.row.classList.add("swiping");g.row.style.transform=`translateX(${v}px)`;g.row.style.setProperty("--sw",Math.min(1,-v/90));}
    else if(g.mode==="v"&&g.top&&dy>0&&window.scrollY<=0){g.ptr=true;const p=$("#ptr");if(!p||p.classList.contains("busy"))return;const v=Math.min(dy*.5,70);
      p.classList.add("on");p.classList.toggle("ready",v>=55);p.style.transform=`translate(-50%,${v}px) rotate(${v*5}deg)`;}
  },{passive:true});
  document.addEventListener("touchend",()=>{
    if(!g)return;const {mode,dx,dy,row,btn,sub,t0}=g;
    if(mode==="h"&&row&&dx<0){
      if(dx<-90){buzz();row.style.transform="";row.classList.remove("swiping");g=null;btn.click();return;}
    }else if(mode==="h"&&sub&&Math.abs(dx)>70&&Date.now()-t0<700){
      const n=subNeighbor(dx<0?1:-1);
      if(n){reset();document.body.dataset.swdir=dx<0?"l":"r";goTab(n);setTimeout(()=>{delete document.body.dataset.swdir;},300);return;}
    }else if(mode==="v"&&g.ptr&&dy*.5>=55){pullRefresh();g.ptr=false;}
    reset();
  });
  document.addEventListener("touchcancel",reset);
}
async function pullRefresh(){
  const p=$("#ptr");if(!p||p.classList.contains("busy"))return;
  p.classList.add("busy","on");p.style.transform="";buzz();
  try{await flushQueue();const ok=await refreshAll();sched();toast(ok?"Atualizado.":"Sem internet: mostrando os dados salvos.",2000);}
  catch(e){console.error(e);toast("Não consegui atualizar. Confira a internet.");}
  finally{p.classList.remove("busy","on","ready");}
}
