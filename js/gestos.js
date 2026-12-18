/* A Dois · Gestos de toque.
   - Arrastar uma linha para a esquerda apaga (usa o mesmo botão ×, então vale o "Desfazer" de sempre).
   - Arrastar a tela para os lados troca de sub-aba (Refeições ↔ Plano ↔ Receitas…).
   - Arrastar um exercício pela alça muda a ordem do treino.
   - Puxar para baixo no topo da tela atualiza os dados.
   Os arquivos de js/ compartilham o escopo global. */
"use strict";
/* linhas que podem ser apagadas arrastando */
const SWDEL='[data-act=dellog],[data-act=delitem],[data-act=delw],[data-act=fdelexp]';
const ROW="li,.ate,.item";
/* onde o arrastar para os lados não troca de aba: campos, listas que rolam de lado, gráficos, folhas */
function hScrolls(el){for(;el&&el!==document.body;el=el.parentElement){if(el.scrollWidth>el.clientWidth+2){const o=getComputedStyle(el).overflowX;if(o==="auto"||o==="scroll")return true;}}return false;}
const NOSWIPE="input,select,textarea,.sheet,.chartwrap,.calgrid,.dcal,nav.tabs,#rest,.exedit,.stepper,.exgrip";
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
      top:window.scrollY<=0&&!t.closest(".sheet,#rest,.exgrip")};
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
/* ---------- arrastar exercícios ----------
   Ao começar, os cards encolhem para só o nome (a lista cabe na tela). O card arrastado segue o dedo, os
   outros abrem espaço, e perto das bordas a tela rola sozinha. A ordem é gravada ao soltar. */
let exDrag=null;
{
  let wait=null; // alça tocada, ainda sem movimento
  const start=()=>{
    const {id,item:el,y}=wait,body=$("#treino-body");wait=null;
    const a=document.activeElement;if(a&&body.contains(a))a.blur();
    if(!el.isConnected)return; // a lista foi redesenhada entre o toque e o movimento
    document.body.classList.add("ordenando");body.classList.add("sorting");el.classList.add("dragging");
    const els=[...body.querySelectorAll("[data-exid]")];
    const r=el.getBoundingClientRect();window.scrollBy({top:r.top+r.height/2-y,behavior:"instant"});
    const boxes=els.map(e=>{const b=e.getBoundingClientRect();return {top:b.top+window.scrollY,h:b.height};});
    const from=els.indexOf(el),gap=parseFloat(getComputedStyle(body).rowGap)||0;
    exDrag={id,el,els,boxes,from,to:from,step:boxes[from].h+gap,y,raf:0};
    buzz();frame();
  };
  const frame=()=>{
    const d=exDrag;if(!d)return;
    const bar=$(".trbar"),top=(bar?bar.getBoundingClientRect():$(".appbar").getBoundingClientRect()).bottom+36,bot=$("nav.tabs").getBoundingClientRect().top-36;
    const v=d.y<top?-Math.min(12,(top-d.y)/4):d.y>bot?Math.min(12,(d.y-bot)/4):0;
    if(v)window.scrollBy({top:v,behavior:"instant"});
    const me=d.boxes[d.from],first=d.boxes[0],last=d.boxes[d.boxes.length-1];
    const cy=Math.max(first.top,Math.min(last.top+last.h,Math.max(top,Math.min(bot,d.y))+window.scrollY));
    let to=d.from;
    d.els.forEach((e,i)=>{if(i===d.from)return;const mid=d.boxes[i].top+d.boxes[i].h/2;let s=0;
      if(i>d.from&&cy>mid){s=-d.step;to++;}else if(i<d.from&&cy<mid){s=d.step;to--;}
      e.style.transform=s?`translateY(${s}px)`:"";});
    if(to!==d.to){d.to=to;buzz();}
    d.el.style.transform=`translateY(${cy-me.top-me.h/2}px)`;
    d.raf=requestAnimationFrame(frame);
  };
  const end=save=>{
    wait=null;const d=exDrag;if(!d)return;
    cancelAnimationFrame(d.raf);exDrag=null;
    const ids=d.els.map(e=>e.dataset.exid);ids.splice(d.to,0,ids.splice(d.from,1)[0]);
    document.body.classList.remove("ordenando");$("#treino-body").classList.remove("sorting");
    if(save&&d.to!==d.from)orderExs(ids);
    S.sigs.treino="";renderTreino();
    /* os cards voltam ao tamanho normal: mantém na tela o que foi arrastado */
    const el=[...document.querySelectorAll("#treino-body [data-exid]")].find(e=>e.dataset.exid===d.id),bar=$(".trbar");
    if(el)window.scrollBy({top:el.getBoundingClientRect().top-(bar||$(".appbar")).getBoundingClientRect().bottom-12,behavior:"instant"});
  };
  document.addEventListener("pointerdown",e=>{
    const grip=e.target.closest(".exgrip");if(!grip||exDrag||wait||!e.isPrimary||e.button)return;
    const item=grip.closest("[data-exid]");wait={item,id:item.dataset.exid,y:e.clientY,y0:e.clientY};
    try{grip.setPointerCapture(e.pointerId);}catch(err){}
  });
  document.addEventListener("pointermove",e=>{
    if(!e.isPrimary)return;
    if(exDrag)exDrag.y=e.clientY;
    else if(wait){wait.y=e.clientY;if(Math.abs(wait.y-wait.y0)>4)start();}
  });
  document.addEventListener("pointerup",e=>{if(e.isPrimary)end(true);});
  document.addEventListener("pointercancel",e=>{if(e.isPrimary)end(false);});
}
async function pullRefresh(){
  const p=$("#ptr");if(!p||p.classList.contains("busy"))return;
  p.classList.add("busy","on");p.style.transform="";buzz();
  try{await flushQueue();const ok=await refreshAll();sched();toast(ok?"Atualizado.":"Sem internet: mostrando os dados salvos.",2000);}
  catch(e){console.error(e);toast("Não consegui atualizar. Confira a internet.");}
  finally{p.classList.remove("busy","on","ready");}
}
