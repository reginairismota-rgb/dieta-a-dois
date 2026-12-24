/* A Dois · Navegação, gráficos, treinos, detalhe do exercício, histórico e estatísticas.
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
/* ---------- v4: navegação, treino (estilo Gym Day), histórico, estatísticas, backup ---------- */
const GROUPS={hoje:[["hoje","Início"]],dieta:[["refeicoes","Refeições"],["dieta","Plano"],["receitas","Receitas"],["compras","Compras"]],treino:[["planos","Treinos"],["historico","Histórico"],["sttreinos","Estatísticas"],["peso","Corpo"]],fin:[["fgastos","Gastos"],["forc","Orçamento"],["fcontas","Contas"],["fmetas","Metas"]],mais:[["agenda","Agenda"],["nos","Nós"],["ajustes","Ajustes"]]};
const grpOf=t=>t==="backup"?"mais":Object.keys(GROUPS).find(g=>GROUPS[g].some(x=>x[0]===t))||"hoje";
const MCOL={"Pernas":"#F97316","Glúteos":"#EC4899","Panturrilha":"#EAB308","Peito":"#EF4444","Costas":"#3B82F6","Ombros":"#8B5CF6","Bíceps":"#14B8A6","Tríceps":"#22C55E","Abdômen":"#06B6D4","Cardio":"#94A3B8","Outros":"#64748B"};
const grpOfKey=(key)=>{const e=key&&exByKey(key);return e?e.g:"Outros";};
const fmtDur=m=>{m=Math.round(m);return m>=60?Math.floor(m/60)+"h "+pad(m%60)+"min":m+" min";};
const durOf=s=>s.end?Math.max(0,(new Date(s.end)-new Date(s.start))/60000):0;
const e1rm=(kg,r)=>kg*36/(37-Math.min(Math.max(r,1),30));
const mySets=()=>S.sets.filter(s=>s.person===S.sel);
const mySess=()=>S.sessions.filter(s=>s.person===S.sel);
const activeSess=plan=>mySess().find(s=>s.date===todayStr()&&!s.end&&(!plan||s.plan===plan));
/* o treino da vez de p: o agendado para hoje, ou o seguinte ao último feito (o primeiro, se nunca treinou) */
function nextPlanId(p){
  const plans=S.plans[p]||[];if(!plans.length)return null;
  const dw=dowOf(todayStr()),sp=(S.wsched[p]||[]).filter(s=>s.dow===dw).map(s=>s.plan).find(id=>plans.some(x=>x.id===id));
  if(sp)return sp;
  const mine=S.sets.filter(s=>s.person===p),lastOf=plans.map(pl=>mine.filter(s=>s.plan===pl.id).reduce((m,s)=>s.date>m?s.date:m,""));
  let li=-1;lastOf.forEach((d,i)=>{if(d&&(li<0||d>lastOf[li]))li=i;});
  return plans[li<0?0:(li+1)%plans.length].id;}
const kFmt=v=>v>=1000?(Math.round(v/100)/10).toString().replace(".",",")+"k":String(Math.round(v));
const monthName=(y,m)=>new Date(Date.UTC(y,m,1)).toLocaleDateString("pt-BR",{month:"long",year:"numeric",timeZone:"UTC"});
function needFrom(d){if(d<S.histFrom)ensureFrom(d);}
function planName(id){const pl=(S.plans[S.sel]||[]).find(x=>x.id===id);return pl?pl.name:"";}

/* ----- gráficos em SVG ----- */
const TX='style="fill:var(--ink2);font-size:16px"';
/* resumo em texto para leitores de tela e tabela "Ver os dados" embaixo dos gráficos */
function wSummary(p,ws){const n=S.people[p].name;if(!ws.length)return n+": sem peso registrado.";const a=ws[0],e=ws[ws.length-1],g=S.people[p].goal,d=e.kg-a.kg;
  return n+": "+ws.length+" registro"+(ws.length>1?"s":"")+" de peso, de "+f1(a.kg)+" kg em "+fmtDM(a.date)+" a "+f1(e.kg)+" kg em "+fmtDM(e.date)+(ws.length>1&&d?" ("+(d<0?"menos ":"mais ")+f1(Math.abs(d))+" kg)":"")+(g?". Meta: "+f1(g)+" kg":"")+".";}
const dataTable=(cap,head,rows)=>`<details class="cdata"><summary>Ver os dados</summary><table><caption class="sr">${esc(cap)}</caption><thead><tr>${head.map(h=>`<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>i?`<td class="tnum">${esc(c)}</td>`:`<th scope="row">${esc(c)}</th>`).join("")}</tr>`).join("")}</tbody></table></details>`;
function barsSVG(items,fmt,desc){
  const W=640,H=230,L=46,R=10,T=18,B=28,mx=Math.max(1,...items.map(i=>i.v)),bw=(W-L-R)/items.length;let g="";
  [0,.5,1].forEach(f=>{const y=T+(1-f)*(H-T-B);g+=`<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" style="stroke:var(--line)"/><text x="${L-6}" y="${y+4}" text-anchor="end" ${TX}>${fmt(mx*f)}</text>`;});
  const step=Math.ceil(items.length/8);
  items.forEach((it,i)=>{const h=it.v/mx*(H-T-B),x=L+i*bw+bw*.15,w=bw*.7;
    g+=`<rect x="${x.toFixed(1)}" y="${(H-B-h).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(h,it.v>0?2:0).toFixed(1)}" rx="3" style="fill:var(--me)"/>`;
    if(i%step===0)g+=`<text x="${(x+w/2).toFixed(1)}" y="${H-8}" text-anchor="middle" ${TX}>${esc(it.l)}</text>`;});
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(desc||"Gráfico de barras")}">${g}</svg>`;
}
function lineSVG(pts,fmt,desc){
  const W=640,H=240,L=50,R=16,T=14,B=28,ys=pts.map(p=>p.y),mn=Math.min(...ys),mx=Math.max(...ys);
  let lo=Math.floor(mn*.9),hi=Math.ceil(mx*1.05);if(hi-lo<4)hi=lo+4;
  const d0=pts[0].d,d1=pts[pts.length-1].d,span=Math.max(1,d1-d0);
  const X=d=>pts.length===1?L+(W-L-R)/2:L+(d-d0)/span*(W-L-R),Y=v=>T+(hi-v)/(hi-lo)*(H-T-B);let g="";
  for(let i=0;i<=3;i++){const v=lo+(hi-lo)*i/3,y=Y(v);g+=`<line x1="${L}" x2="${W-R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" style="stroke:var(--line)"/><text x="${L-6}" y="${(y+4).toFixed(1)}" text-anchor="end" ${TX}>${fmt(v)}</text>`;}
  const path=pts.map(p=>X(p.d).toFixed(1)+","+Y(p.y).toFixed(1));
  if(pts.length>1){g+=`<polygon points="${X(d0).toFixed(1)},${H-B} ${path.join(" ")} ${X(d1).toFixed(1)},${H-B}" style="fill:var(--me);opacity:.16"/><polyline points="${path.join(" ")}" style="fill:none;stroke:var(--me);stroke-width:2.5;stroke-linejoin:round"/>`;}
  pts.forEach((p,i)=>{g+=`<circle cx="${X(p.d).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${i===pts.length-1?5:3}" style="fill:var(--me)"/>`;});
  g+=`<text x="${L}" y="${H-8}" ${TX}>${fmtDM(dayStr(d0))}</text>`;if(pts.length>1)g+=`<text x="${W-R}" y="${H-8}" text-anchor="end" ${TX}>${fmtDM(dayStr(d1))}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(desc||"Evolução da carga estimada")}">${g}</svg>`;
}
function donutSVG(parts,center){
  const total=parts.reduce((a,x)=>a+x.v,0)||1,r=62,C=2*Math.PI*r;let off=0,g="";
  parts.forEach(x=>{const len=x.v/total*C;g+=`<circle cx="90" cy="90" r="${r}" fill="none" stroke-width="30" style="stroke:${x.c}" stroke-dasharray="${len.toFixed(2)} ${(C-len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 90 90)"/>`;off+=len;});
  return `<svg viewBox="0 0 180 180" width="180" height="180" role="img" aria-label="${esc("Séries por músculo, "+center+" no total: "+parts.map(x=>x.g+" "+x.v).join(", ")+".")}" style="display:block;margin:0 auto">${g}<text x="90" y="88" text-anchor="middle" style="fill:var(--ink);font-size:26px;font-weight:700">${center}</text><text x="90" y="106" text-anchor="middle" ${TX}>séries</text></svg>`;
}

/* ----- tela Treinos ----- */
function exThumb(ex){const e=exMetaFor(ex);return e&&e.im?`<img loading="lazy" decoding="async" src="${EXB}${encodeURIComponent(e.id)}/0.jpg" alt="" onerror="this.style.visibility='hidden'">`:`<span class="ph"></span>`;}
function trList(){
  const p=S.sel,plans=S.plans[p]||[],dw=dowOf(todayStr()),sch=(S.wsched[p]||[]).filter(s=>s.dow===dw),act=activeSess(),mine=mySets();
  let h="";
  if(act)h+=`<div class="card" style="border-color:var(--me)"><div class="row spread"><div><b>Treino em andamento</b><div class="muted small">${esc(act.planName||"Treino")}</div></div>${act.plan?`<button class="btn sm" type="button" data-act="openplan" data-id="${esc(act.plan)}">Continuar</button>`:""}</div></div>`;
  if(sch.length&&!act)h+=`<div class="card"><h3>Hoje</h3>${sch.map(s=>{const pl=plans.find(x=>x.id===s.plan);return `<div class="row spread"><span><b>${esc(pl?pl.name:"Treino")}</b> <span class="muted small tnum">às ${esc(s.time)}</span></span>${pl?`<button class="btn sm" type="button" data-act="openplan" data-id="${esc(pl.id)}">Abrir</button>`:""}</div>`;}).join("")}</div>`;
  h+=`<div class="sec"><h2>Meus treinos</h2><span class="muted small">${plans.length}</span></div>`;
  const lastOf=plans.map(pl=>mine.filter(s=>s.plan===pl.id).reduce((m,s)=>s.date>m?s.date:m,""));
  const nextId=act?null:nextPlanId(p);
  const ago=d=>{if(!d)return "nunca feito";const n=dayNum(todayStr())-dayNum(d);return n<=0?"feito hoje":n===1?"ontem":n<14?"há "+n+" dias":fmtDM(d);};
  if(plans.length)h+=`<div class="pcgrid">`+plans.map((pl,i)=>{
    const ld=lastOf[i],cnt={};pl.exs.forEach(e=>{const g=grpOfKey(e.key);cnt[g]=(cnt[g]||0)+1;});
    let gs=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]);if(gs.length>1)gs=gs.filter(g=>g!=="Outros");gs=gs.slice(0,3);
    const open=S.tr.menu===pl.id,cf=S.confirmDel!=null&&String(S.confirmDel)===String(pl.id),nx=pl.id===nextId;
    return `<div class="pcwrap" data-pc="${esc(pl.id)}"><button type="button" class="plancard${nx?" next":""}" data-act="openplan" data-id="${esc(pl.id)}"><span class="pc-top"><span class="dia">Dia ${i+1}</span>${nx?`<span class="badge">Próximo</span>`:""}</span><b>${esc(pl.name)}</b>${gs.length?`<span class="mgs">${gs.map(g=>`<span class="mg"><i style="background:${MCOL[g]||MCOL.Outros}"></i>${esc(g)}</span>`).join("")}</span>`:""}<span class="pc-foot"><span class="pc-info tnum"><span>${pl.exs.length} exercício${pl.exs.length===1?"":"s"}</span><span>${ago(ld)}</span></span><span class="play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg></span></span></button>
      <button type="button" class="kebab" data-act="plmenu" data-id="${esc(pl.id)}" aria-label="Opções do treino ${esc(pl.name)}" aria-expanded="${open}"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg></button>
      ${open?`<div class="pcmenu" role="menu"><button type="button" role="menuitem" data-act="pledit" data-id="${esc(pl.id)}">Editar treino</button><button type="button" role="menuitem" class="danger" data-act="delplan" data-id="${esc(pl.id)}">${cf?"Toque de novo para apagar":"Apagar treino"}</button></div>`:""}</div>`;}).join("")+`</div>`;
  else h+=`<div class="card">${emptyBox("gym","Nenhum treino ainda","Crie o primeiro logo abaixo (ex.: Treino A, pernas) ou importe um arquivo CSV.")}</div>`;
  h+=`<div class="card"><form class="f" id="np-form"><label style="flex-basis:100%">Novo treino<input type="text" id="np-name" placeholder="Ex.: Treino A, pernas e glúteos" autocomplete="off" required></label><button class="btn" type="submit">Criar treino</button></form>
    <details class="csvx" id="np-csv"${S.tr.csv?" open":""}><summary>Importar ou exportar (CSV)</summary><div class="stack-sm">
    <div class="row"><label class="btn ghost sm">Importar CSV<input type="file" class="csvin" data-auto="plano" multiple hidden></label><button class="btn ghost sm" type="button" data-act="csvmodel" data-k="treino">Baixar modelo</button>${plans.length?`<button class="btn ghost sm" type="button" data-act="bkcsv" data-k="fichas">Exportar</button>`:""}</div>
    <p class="muted small">Colunas: <b>treino, exercicio, series, repeticoes, descanso_s</b>. Cada treino vira um card aqui.</p></div></details>${S.trImp?`<p class="small ${S.trImp.ok?"good":"late"}" role="status">${esc(S.trImp.t)}</p>`:""}</div>`;
  h+=`<div class="card"><h3>Cronômetro de descanso</h3>${info("Começa sozinho ao registrar uma série.")}<div class="row">${[30,60,90,120].map(s=>`<button class="btn ghost sm" type="button" data-act="freerest" data-s="${s}">${s} s</button>`).join("")}</div></div>`;
  return h;
}
/* alça de arrastar (gestos.js): a ordem dos exercícios muda só arrastando por ela */
const exGrip=pl=>pl.exs.length>1?`<span class="exgrip" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 8h14M5 12h14M5 16h14"/></svg></span>`:"";
function trOverview(pl){
  const act=activeSess(pl.id);
  let h=`<div class="row spread"><button class="btn ghost sm" type="button" data-act="trback">← Treinos</button><button class="btn ghost sm" type="button" data-act="tredit">Editar treino</button></div>
   <div><h2 style="font-size:24px">${esc(pl.name)}</h2><p class="muted small">${pl.exs.length} exercício${pl.exs.length===1?"":"s"}</p></div>`;
  if(!pl.exs.length)h+=`<div class="card"><p class="empty">Este treino ainda não tem exercícios. Toque em Editar treino para adicionar.</p></div>`;
  h+=pl.exs.map(ex=>{const m=exMetaFor(ex);return `<div class="exline" data-exid="${esc(ex.id)}"><button type="button" class="exrow" data-act="openex" data-k="${esc(skey(ex))}" data-key="${esc(ex.key||"")}" data-n="${esc(ex.name)}">${exThumb(ex)}<span class="t"><b>${esc(ex.name)}</b><span class="muted small tnum">${ex.sets} × ${ex.reps} · descanso ${ex.rest} s</span>${m?`<span class="small" style="color:${MCOL[m.g]||"inherit"}">${esc(m.g)}</span>`:""}</span></button>${exGrip(pl)}</div>`;}).join("");
  if(pl.exs.length)h+=`<button class="btn bigbtn" type="button" data-act="trstart" data-id="${esc(pl.id)}">${act?"Continuar treino":"Iniciar treino"}</button>`;
  return h;
}
function clockTxt(act){const s=Math.max(0,Math.floor((Date.now()-new Date(act.start))/1000)),h=Math.floor(s/3600);return (h?h+":":"")+pad(Math.floor(s/60)%60)+":"+pad(s%60);}
function trSession(pl){
  const p=S.sel,today=todayStr(),edit=S.tr.edit,act=activeSess(pl.id),arm=armCls(pl.id);
  let h="";
  if(edit)h+=`<div class="row spread"><button class="btn ghost sm" type="button" data-act="tredit">← Voltar</button><span class="muted small">Editando</span></div>
    <div class="card"><label class="label" for="plname">Nome do treino</label><div class="row tight" style="flex-wrap:nowrap"><input type="text" class="grow" id="plname" value="${esc(pl.name)}" data-chg="plname" data-id="${esc(pl.id)}"><button class="${arm?"btn ghost sm"+arm:"x del"}" type="button" data-act="delplan" data-id="${esc(pl.id)}" aria-label="${arm?"Apagar? Toque de novo para apagar":"Apagar"} o treino ${esc(pl.name)}">${armTxt(pl.id,"×",1)}</button></div></div>`;
  else h+=`<div class="trbar"><div class="t"><div class="muted small nm">${esc(pl.name)}</div><div class="clock tnum" id="clock">${act?clockTxt(act):"00:00"}</div></div><div class="row tight" style="flex-wrap:nowrap"><button class="btn ghost sm" type="button" data-act="trpause">Voltar</button><button class="btn sm" type="button" data-act="trfinish">Finalizar</button></div></div>`;
  if(!pl.exs.length)h+=`<div class="card"><p class="empty">Este treino ainda não tem exercícios.</p></div>`;
  pl.exs.forEach((ex,i)=>{
    const ts=S.sets.filter(s=>s.person===p&&s.date===today&&skey(s)===skey(ex)).sort((a,b)=>a.no-b.no),meta=exMetaFor(ex),lt=lastTime(p,ex.key,ex.name,today),fin=ts.length>=ex.sets;
    const open=!edit&&String(S.tr.open)===String(ex.id);
    h+=`<article class="ex${fin&&!edit?" fin":""}" data-exid="${esc(ex.id)}"><div class="exhd">${exGrip(pl)}<div class="grow"><h3>${esc(ex.name)}</h3>${meta?`<span class="badge">${esc(meta.g)}</span>`:""}</div>${edit?`<button class="x del" type="button" data-act="exdel" data-id="${esc(ex.id)}" aria-label="Remover ${esc(ex.name)} do treino">×</button>`:`<button class="x" type="button" data-act="exmenu" data-id="${esc(ex.id)}" aria-expanded="${open}" aria-label="Opções de ${esc(ex.name)}" style="font-size:22px">${open?"✕":"⋯"}</button>`}</div>`;
    if(open)h+=exLiveEdit(pl,ex,ts.length);
    h+=meta?exImg(ex):edit?"":`<button class="btn ghost sm self-start" type="button" data-act="eximg" data-id="${esc(ex.id)}">Escolher imagem de referência</button>`;
    if(edit){
      const lb=t=>`<label class="grow" style="font-size:13px;color:var(--ink2)">${t[0]}<input type="number" inputmode="numeric" min="${t[3]}" max="${t[4]}"${t[5]?` step="${t[5]}"`:""} value="${ex[t[1]]}" data-chg="exedit" data-f="${t[2]}" data-id="${esc(ex.id)}"></label>`;
      h+=`<div class="row" style="gap:8px">${lb(["Séries","sets","sets",1,20])}${lb(["Repetições","reps","reps",1,99])}${lb(["Descanso (s)","rest","rest_s",0,600,5])}</div>`;
    }else{
      const last=ts[ts.length-1]||(lt&&lt.sets[lt.sets.length-1]);
      const kgv=S.draft["kg-"+ex.id]!=null?S.draft["kg-"+ex.id]:(last?String(last.kg).replace(".",","):""),rpv=S.draft["rp-"+ex.id]!=null?S.draft["rp-"+ex.id]:(last?last.reps:ex.reps);
      h+=`<p class="muted small tnum">Meta: ${ex.sets} × ${ex.reps} · descanso ${ex.rest} s</p>`;
      if(lt)h+=`<p class="muted small tnum">Última vez (${fmtDM(lt.date)}): ${lt.sets.map(s=>kgTxt(s.kg)+" kg × "+s.reps).join(" · ")}</p>`;
      if(ts.length)h+=`<div>${ts.map(s=>String(S.tr.eset)===String(s.id)?`<div class="hset" style="flex-wrap:wrap;align-items:flex-end"><span class="setc tnum">${s.no}</span><label class="grow" style="font-size:13px;color:var(--ink2);flex:1 1 90px">Peso (kg)<input type="text" inputmode="decimal" id="es-kg" value="${esc(String(s.kg).replace(".",","))}"></label><label class="grow" style="font-size:13px;color:var(--ink2);flex:1 1 90px">Repetições<input type="number" inputmode="numeric" id="es-rp" value="${esc(s.reps)}"></label><div class="row" style="gap:6px"><button class="btn sm" type="button" data-act="setsave" data-id="${esc(s.id)}">Salvar</button><button class="btn ghost sm" type="button" data-act="setcancel">Cancelar</button></div></div>`
        :`<div class="hset"><span class="setc tnum">${s.no}</span><button type="button" class="grow tnum" data-act="seted" data-id="${esc(s.id)}" style="background:transparent;border:0;text-align:left;padding:0;min-height:44px" aria-label="Corrigir série ${s.no}: ${kgTxt(s.kg)} kg, ${s.reps} repetições"><b>${kgTxt(s.kg)} kg × ${s.reps}</b> <span class="muted small">editar</span>${pendTag(s)}</button><button class="x" type="button" data-act="delset" data-id="${esc(s.id)}" aria-label="Apagar série ${s.no}">×</button></div>`).join("")}</div>`;
      h+=`<div class="row" style="align-items:flex-end;gap:8px"><label class="grow" style="font-size:13px;color:var(--ink2)">Peso (kg)<input type="text" inputmode="decimal" id="kg-${esc(ex.id)}" value="${esc(kgv)}" placeholder="0"></label><label class="grow" style="font-size:13px;color:var(--ink2)">Repetições<input type="number" inputmode="numeric" id="rp-${esc(ex.id)}" value="${esc(rpv)}"></label><button class="btn" type="button" data-act="addset" data-id="${esc(ex.id)}">Série ${ts.length+1}</button></div>`;
    }
    h+=`</article>`;
  });
  if(edit)h+=`<div><button class="btn" type="button" data-act="addex">Adicionar exercício</button></div>`;
  else h+=`<button class="btn ghost bigbtn" type="button" data-act="addex">+ Adicionar exercício</button>${info("Arraste um exercício pela alça ☰ para mudar a ordem. No menu ⋯: séries, repetições, descanso, trocar ou remover. Fica salvo no treino.")}`;
  return h;
}
/* painel de edição de um exercício durante o treino (estilo Gym Day) */
function exLiveEdit(pl,ex,done){
  const st=(lab,f,v,unit)=>`<div class="stepper"><span class="muted small">${lab}</span><div class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn ghost sm" type="button" data-act="exstep" data-id="${esc(ex.id)}" data-f="${f}" data-d="-1" aria-label="Diminuir ${lab.toLowerCase()}">−</button><b class="tnum" style="min-width:42px;text-align:center">${v}${unit||""}</b><button class="btn ghost sm" type="button" data-act="exstep" data-id="${esc(ex.id)}" data-f="${f}" data-d="1" aria-label="Aumentar ${lab.toLowerCase()}">+</button></div></div>`;
  return `<div class="exedit">
    <div class="steppers">${st("Séries","sets",ex.sets)}${st("Repetições","reps",ex.reps)}${st("Descanso","rest_s",ex.rest," s")}</div>
    <div class="row" style="gap:8px">
      <button class="btn ghost sm" type="button" data-act="exswap" data-id="${esc(ex.id)}">⇄ Trocar</button>
      <button class="btn ghost sm" type="button" data-act="eximg" data-id="${esc(ex.id)}">Imagem</button>
      <button class="btn ghost sm" type="button" data-act="exrm" data-id="${esc(ex.id)}" style="">Remover</button>
    </div>
    ${done?`<p class="small late">As ${done} série${done===1?"":"s"} já feita${done===1?"":"s"} hoje continua${done===1?"":"m"} no histórico.</p>`:""}
  </div>`;
}
const EXLIM={sets:[1,20,1],reps:[1,99,1],rest_s:[0,600,15]};
/* redesenha o treino mesmo se o cursor estiver num campo (ex.: depois de salvar a correção de uma série) */
function trRefresh(){const a=document.activeElement;if(a&&a!==document.body&&$("#treino-body").contains(a))a.blur();S.sigs.treino="";renderTreino();}
Object.assign(ACT,{
  /* abre/fecha o painel direto no exercício tocado, sem depender de redesenhar a tela toda */
  exmenu(b){const id=b.dataset.id,opening=String(S.tr.open)!==id;S.tr.open=opening?id:null;S.tr.eset=null;S.sigs.treino="";
    const pl=(S.plans[S.sel]||[]).find(x=>String(x.id)===String(S.tr.plan)),i=pl?pl.exs.findIndex(x=>String(x.id)===id):-1,art=b.closest("article.ex"),hd=b.parentElement;
    if(i<0||!art||!hd){trRefresh();return;}
    const body=$("#treino-body");
    body.querySelectorAll(".exedit").forEach(e=>e.remove());
    body.querySelectorAll("[data-act=exmenu]").forEach(x=>{x.textContent="⋯";x.setAttribute("aria-expanded","false");});
    if(!opening)return;
    const ex=pl.exs[i],done=S.sets.filter(s=>s.person===S.sel&&s.date===todayStr()&&skey(s)===skey(ex)).length;
    hd.insertAdjacentHTML("afterend",exLiveEdit(pl,ex,done));
    b.textContent="✕";b.setAttribute("aria-expanded","true");},
  async exstep(b){const pl=(S.plans[S.sel]||[]).find(x=>x.id===S.tr.plan),ex=pl&&pl.exs.find(x=>String(x.id)===b.dataset.id);if(!ex)return;
    const f=b.dataset.f,[mn,mx,step]=EXLIM[f],cur=f==="rest_s"?ex.rest:ex[f],n=Math.max(mn,Math.min(mx,cur+step*(+b.dataset.d)));if(n===cur)return;
    if(f==="rest_s")ex.rest=n;else ex[f]=n;S.sigs.treino="";renderTreino();
    await mut(S.sb.from("plan_exercises").update({[f]:n}).eq("id",ex.id),["plans"]);S.sigs.treino="";renderTreino();},
  eximg(b){const ex=findPlanEx(b.dataset.id);if(!ex)return;S.tr.imgFor=b.dataset.id;S.tr.swap=null;S.tr.open=null;S.tr.pick=true;S.tr.built=false;
    const nq=ex.name.replace(/\s*\(.*?\)\s*/g," ").trim();S.tr.q=!exMetaFor(ex)&&EXC.some(e=>exHit(e,nq))?nq:"";S.tr.g="Todos";renderTreino();window.scrollTo({top:0});},
  exnoimg(){if(S.tr.imgFor)setExImg(S.tr.imgFor,"-","Este exercício fica sem imagem.");},
  exswap(b){S.tr.swap=b.dataset.id;S.tr.open=null;S.tr.pick=true;S.tr.built=false;S.tr.q="";S.tr.g="Todos";renderTreino();window.scrollTo({top:0});},
  exrm(b){const id=b.dataset.id;S.tr.open=null;delUndo("plan_exercises",{id},["plans"],"Exercício removido do treino.",()=>{S.sigs.treino="";renderTreino();});},
  seted(b){S.tr.eset=b.dataset.id;S.sigs.treino="";renderTreino();const k=$("#es-kg");if(k){k.focus();k.select();}},
  setcancel(){S.tr.eset=null;trRefresh();},
  async setsave(b){const kgv=parseFloat(String($("#es-kg").value).replace(",",".")),reps=parseInt($("#es-rp").value,10);
    if(!(reps>0)){toast("Informe as repetições.");return;}const kg=isFinite(kgv)&&kgv>=0?kgv:0;
    if(pendEdit(b.dataset.id,o=>{o.row.kg=kg;o.row.reps=reps;})){S.tr.eset=null;trRefresh();toast("Série corrigida.");return;}
    if(await mut(S.sb.from("workout_sets").update({kg,reps}).eq("id",b.dataset.id),["sets"],"Série corrigida.")){S.tr.eset=null;trRefresh();}},
  delset(b){const id=b.dataset.id,rr=()=>{S.sigs.treino="";renderTreino();};
    if(delPending(id,"Série apagada.",rr))return;delUndo("workout_sets",{id},["sets"],"Série apagada.",rr);}
});
/* exercício de um treino, de qualquer pessoa, pelo id */
function findPlanEx(id){for(const p of ["a","b"])for(const pl of S.plans[p]||[]){const x=pl.exs.find(e=>String(e.id)===String(id));if(x)return x;}return null;}
/* grava a imagem escolhida (chave do catálogo, ou "-" para nenhuma) sem mudar nome nem histórico */
async function setExImg(id,v,msg){
  S.tr.pick=false;S.tr.built=false;S.tr.imgFor=null;S.tr.open=null;S.sigs.treino="";
  const ex=findPlanEx(id);if(!ex){renderTreino();return;}
  if(S.exImgOk!==false){
    try{await q(S.sb.from("plan_exercises").update({img_key:v}).eq("id",id));ex.img=v;localExImgSet(id,null);}
    catch(e){if(!finMissing(e)){console.error(e);toast(saveErr(e));renderTreino();return;}S.exImgOk=false;}}
  if(S.exImgOk===false){localExImgSet(id,v);ex.img=null;msg+=" Ficou só neste celular: para os dois verem, rode o exercicio_imagem.sql no Supabase.";}
  toast(msg,S.exImgOk===false?6000:undefined);renderTreino();
  const el=document.querySelector(`[data-exid="${CSS.escape(String(id))}"]`);if(el)el.scrollIntoView({block:"center"});else window.scrollTo({top:0});}
/* ----- detalhe do exercício ----- */
function exvHTML(){
  const x=S.exv,p=S.sel,rows=mySets().filter(s=>skey(s)===x.k),meta=exMetaFor({key:x.key,name:x.name});
  const byDate={};rows.forEach(s=>{(byDate[s.date]=byDate[s.date]||[]).push(s);});
  const dates=Object.keys(byDate).sort();
  let h=`<div class="row spread"><button class="btn ghost sm" type="button" data-act="exvback">← Voltar</button></div><div><h2 style="font-size:22px">${esc(x.name)}</h2>${meta?`<p class="muted small"><span style="color:${MCOL[meta.g]||"inherit"}">${esc(meta.g)}</span> · ${esc(meta.e)}</p>`:""}</div>`;
  h+=`<div class="subtabs">${[["resumo","Resumo"],["hist","Histórico"],["est","Estatísticas"]].map(([k,n])=>`<button type="button" data-act="exvtab" data-t="${k}" aria-pressed="${x.tab===k}">${n}</button>`).join("")}</div>`;
  const best=rows.reduce((m,s)=>s.kg>(m?m.kg:-1)?s:m,null);
  if(x.tab==="resumo"){
    const bestE=rows.reduce((m,s)=>Math.max(m,e1rm(s.kg,s.reps)),0),lt=dates.length?byDate[dates[dates.length-1]].sort((a,b)=>a.no-b.no):[];
    h+=exImg({key:x.key,name:x.name})+`<div class="tiles"><div class="tile"><span class="muted small">Treinos feitos</span><b class="tnum">${dates.length}</b></div><div class="tile"><span class="muted small">Séries</span><b class="tnum">${rows.length}</b></div><div class="tile"><span class="muted small">Maior carga</span><b class="tnum">${best?kgTxt(best.kg)+" kg":"—"}</b></div><div class="tile"><span class="muted small">1RM estimado</span><b class="tnum">${bestE?kgTxt(bestE)+" kg":"—"}</b></div></div>`;
    if(lt.length)h+=`<div class="card"><h3>Última vez, ${fmtDM(dates[dates.length-1])}</h3>${lt.map(s=>`<div class="hset"><span class="setc tnum">${s.no}</span><b class="tnum">${kgTxt(s.kg)} kg × ${s.reps}</b></div>`).join("")}</div>`;
    else h+=`<div class="card"><p class="empty">Ainda não há séries registradas deste exercício.</p></div>`;
  }else if(x.tab==="hist"){
    h+=dates.length?[...dates].reverse().slice(0,60).map(d=>`<div class="card"><h3>${esc(fmtLong(d))}</h3>${byDate[d].sort((a,b)=>a.no-b.no).map(s=>`<div class="hset"><span class="setc tnum">${s.no}</span><b class="tnum">${kgTxt(s.kg)} kg × ${s.reps}</b></div>`).join("")}</div>`).join(""):`<div class="card"><p class="empty">Nada registrado ainda.</p></div>`;
  }else{
    const t=todayStr(),per=x.per;let a="0000-01-01";
    if(per==="90")a=dayStr(dayNum(t)-89);else if(per==="mes")a=t.slice(0,7)+"-01";else if(per==="ano")a=t.slice(0,4)+"-01-01";
    needFrom(per==="todos"?"2000-01-01":a);
    const ds=dates.filter(d=>d>=a),pts=ds.map(d=>({d:dayNum(d),y:Math.max(...byDate[d].map(s=>e1rm(s.kg,s.reps)))}));
    const bb=ds.length?rows.filter(s=>s.date>=a).reduce((m,s)=>s.kg>(m?m.kg:-1)?s:m,null):null;
    h+=`<div class="pills">${[["90","90 dias"],["mes","Mês"],["ano","Ano"],["todos","Todos"]].map(([k,n])=>`<button type="button" class="pill" data-act="exvper" data-p="${k}" aria-pressed="${per===k}">${n}</button>`).join("")}</div>
    <div class="card chartwrap"><h3>1RM estimado (kg)</h3>${pts.length?(()=>{const best=pts.reduce((m,x)=>x.y>m.y?x:m,pts[0]),a=pts[0],e=pts[pts.length-1];
      const desc=`1RM estimado de ${x.name}: ${pts.length} treino${pts.length>1?"s":""}, de ${Math.round(a.y)} kg em ${fmtDM(dayStr(a.d))} a ${Math.round(e.y)} kg em ${fmtDM(dayStr(e.d))}. Maior: ${Math.round(best.y)} kg em ${fmtDM(dayStr(best.d))}.`;
      return lineSVG(pts,v=>String(Math.round(v)),desc)+dataTable("1RM estimado por treino",["Data","1RM (kg)"],pts.slice().reverse().map(x=>[fmtDM(dayStr(x.d)),String(Math.round(x.y))]));})():`<p class="empty">Sem séries neste período.</p>`}</div>
    <div class="tiles"><div class="tile hl"><span class="muted small">Peso mais pesado</span><b class="tnum">${bb?kgTxt(bb.kg)+" kg":"—"}</b>${bb?`<span class="muted small">${fmtDM(bb.date)}</span>`:""}</div><div class="tile"><span class="muted small">Treinos no período</span><b class="tnum">${ds.length}</b></div></div>`;
  }
  return h;
}
/* durante o treino, o logo e as sub-abas somem para sobrar tela; a barra do cronômetro fica no lugar */
function trFocus(){
  const pl=S.tr.plan&&(S.plans[S.sel]||[]).find(x=>x.id===S.tr.plan);
  const on=!!(pl&&S.tab==="planos"&&!S.exv&&!S.tr.pick&&!S.tr.edit&&S.tr.mode==="session"&&activeSess(pl.id));
  if(document.body.classList.contains("treinando")===on)return;
  document.body.classList.toggle("treinando",on);if(!on)placeSubnav();
}
function renderTreino(){
  const body=$("#treino-body");if(!body||exDrag)return;
  trFocus();
  if(S.tr.pick){if(!S.tr.built){body.innerHTML=trPickerShell();S.tr.built=true;pkRefresh();}return;}
  const a=document.activeElement;if(a&&body.contains(a)&&a.matches("input,select"))return;
  let html;
  if(S.exv)html=exvHTML();
  else{
    const pl=S.tr.plan?(S.plans[S.sel]||[]).find(x=>x.id===S.tr.plan):null;
    if(S.tr.plan&&!pl)S.tr.plan=null;
    if(!pl)html=trList();
    else if(S.tr.edit||(S.tr.mode==="session"&&activeSess(pl.id)))html=trSession(pl);
    else{S.tr.mode="view";html=trOverview(pl);}
  }
  if(S.sigs.treino===html)return;S.sigs.treino=html;body.innerHTML=html;
}
setInterval(()=>{const c=$("#clock");if(!c||!S.tr.plan)return;const act=activeSess(S.tr.plan);if(act)c.textContent=clockTxt(act);},1000);

/* ----- Histórico ----- */
function dayInfo(d){
  const ss=mySets().filter(s=>s.date===d),se=mySess().filter(s=>s.date===d);
  const names=[...new Set(se.map(s=>s.planName).filter(Boolean).concat(ss.map(s=>planName(s.plan)).filter(Boolean)))];
  return{d,ss,se,dur:se.reduce((a,s)=>a+durOf(s),0),vol:ss.reduce((a,s)=>a+s.kg*s.reps,0),names};
}
function renderHistorico(){
  const el=$("#hist-body");if(!el)return;
  const {y,m}=S.hist,first=y+"-"+pad(m+1)+"-01";needFrom(first);
  const last=new Date(Date.UTC(y,m+1,0)).getUTCDate(),lead=dowOf(first),t=todayStr();
  const trained=new Set(mySets().map(s=>s.date).concat(mySess().map(s=>s.date)));
  let cal=["D","S","T","Q","Q","S","S"].map(x=>`<div class="hd">${x}</div>`).join("")+"<div></div>".repeat(lead);
  for(let d=1;d<=last;d++){const ds=y+"-"+pad(m+1)+"-"+pad(d);cal+=`<button type="button" class="${trained.has(ds)?"w ":""}${ds===t?"t":""}" data-act="histday" data-d="${ds}" aria-pressed="${S.hist.open===ds}" aria-label="${d}${trained.has(ds)?", treinou":""}"><b>${d}</b></button>`;}
  const days=[...trained].filter(d=>d.slice(0,7)===first.slice(0,7)).sort().reverse();
  let tl=days.length?`<ul class="tl">${days.map(d=>{const i=dayInfo(d),open=S.hist.open===d;
    let det="";
    if(open){const g=groupSets(i.ss);det=g.length?g.map(x=>`<div style="margin-top:8px"><b>${esc(x.name)}</b>${x.sets.sort((a,b)=>a.no-b.no).map(s=>`<div class="muted small tnum">Série ${s.no}: ${kgTxt(s.kg)} kg × ${s.reps}</div>`).join("")}</div>`).join(""):`<p class="muted small">Sem séries registradas neste dia.</p>`;}
    return `<li><button type="button" class="d" data-act="histday" data-d="${d}"><b>${esc(fmtLong(d))}</b><span class="muted small">${esc(i.names.join(", ")||"Treino")}</span><span class="muted small tnum">${i.dur?fmtDur(i.dur)+" · ":""}${i.ss.length} série${i.ss.length===1?"":"s"} · ${kFmt(i.vol)} kg movidos</span></button>${det}</li>`;}).join("")}</ul>`:`<p class="empty">Nenhum treino neste mês.</p>`;
  const html=`<div class="card"><div class="mnav"><button class="btn ghost sm" type="button" data-act="histprev" aria-label="Mês anterior">‹</button><h3 class="cap">${esc(monthName(y,m))}</h3><button class="btn ghost sm" type="button" data-act="histnext" aria-label="Próximo mês">›</button></div><div class="dcal">${cal}</div></div><div class="card"><h3>Treinos do mês</h3>${tl}</div>`;
  if(S.sigs.hist===html)return;S.sigs.hist=html;el.innerHTML=html;
}

/* ----- Estatísticas de treino ----- */
function stRange(){
  const t=todayStr(),o=S.st.off,per=S.st.per;
  if(per==="semana"){const dn=dayNum(t)-((dowOf(t)+6)%7)+o*7;return{a:dayStr(dn),b:dayStr(dn+6),label:fmtDM(dayStr(dn))+" a "+fmtDM(dayStr(dn+6))};}
  if(per==="mes"){const d=new Date(Date.UTC(+t.slice(0,4),+t.slice(5,7)-1+o,1)),y=d.getUTCFullYear(),m=d.getUTCMonth();return{a:y+"-"+pad(m+1)+"-01",b:y+"-"+pad(m+1)+"-"+pad(new Date(Date.UTC(y,m+1,0)).getUTCDate()),label:monthName(y,m)};}
  if(per==="ano"){const y=+t.slice(0,4)+o;return{a:y+"-01-01",b:y+"-12-31",label:String(y)};}
  return{a:"0000-01-01",b:"9999-12-31",label:"Todo o período"};
}
function renderStTreinos(){
  const el=$("#st-body");if(!el)return;
  const R=stRange(),per=S.st.per;needFrom(per==="todos"?"2000-01-01":R.a);
  const sets=mySets().filter(s=>s.date>=R.a&&s.date<=R.b),sess=mySess().filter(s=>s.date>=R.a&&s.date<=R.b);
  const days=new Set(sets.map(s=>s.date).concat(sess.map(s=>s.date))),tot=sess.reduce((a,s)=>a+durOf(s),0),withDur=sess.filter(s=>s.end&&durOf(s)>0).length;
  const val=(s,k)=>k==="volume"?s.kg*s.reps:k==="reps"?s.reps:0;
  const mt=S.st.metric;let buckets=[];
  const mk=(key,l)=>({key,l,v:0});
  if(per==="semana"){for(let i=0;i<7;i++){const d=dayStr(dayNum(R.a)+i);buckets.push(mk(d,["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"][i]));}}
  else if(per==="mes"){const n=+R.b.slice(8);for(let i=1;i<=n;i++)buckets.push(mk(R.a.slice(0,8)+pad(i),String(i)));}
  else if(per==="ano"){["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"].forEach((n,i)=>buckets.push(mk(R.a.slice(0,5)+pad(i+1),n)));}
  else{const all=sets.map(s=>s.date).concat(sess.map(s=>s.date)).sort();if(all.length){let [y,m]=[+all[0].slice(0,4),+all[0].slice(5,7)-1];const ty=+todayStr().slice(0,4),tm=+todayStr().slice(5,7)-1;while(y<ty||(y===ty&&m<=tm)){buckets.push(mk(y+"-"+pad(m+1),pad(m+1)+"/"+String(y).slice(2)));m++;if(m>11){m=0;y++;}}buckets=buckets.slice(-24);}}
  const kl=(per==="semana"||per==="mes")?10:7,idx=new Map(buckets.map((b,i)=>[b.key,i]));
  const bi=d=>idx.get(d.slice(0,kl));
  if(mt==="duracao")sess.forEach(s=>{const i=bi(s.date);if(i!=null)buckets[i].v+=durOf(s);});
  else sets.forEach(s=>{const i=bi(s.date);if(i!=null)buckets[i].v+=val(s,mt);});
  const fmtB=mt==="duracao"?v=>Math.round(v)+" min":kFmt;
  const byG={};sets.forEach(s=>{const g=grpOfKey(s.key);byG[g]=(byG[g]||0)+1;});
  const parts=Object.entries(byG).sort((a,b)=>b[1]-a[1]).map(([g,v])=>({g,v,c:MCOL[g]||MCOL.Outros}));
  const byE=new Map();sets.forEach(s=>{const k=skey(s);if(!byE.has(k))byE.set(k,{k,key:s.key||"",n:s.name,c:0});byE.get(k).c++;});
  const exs=[...byE.values()].sort((a,b)=>b.c-a.c).slice(0,10);
  const nav=per==="todos"?"":`<div class="mnav"><button class="btn ghost sm" type="button" data-act="stoff" data-d="-1" aria-label="Período anterior">‹</button><b class="cap">${esc(R.label)}</b><button class="btn ghost sm" type="button" data-act="stoff" data-d="1" aria-label="Próximo período"${S.st.off>=0?" disabled":""}>›</button></div>`;
  const html=`<div class="pills">${[["semana","Semana"],["mes","Mês"],["ano","Ano"],["todos","Todos"]].map(([k,n])=>`<button type="button" class="pill" data-act="stper" data-p="${k}" aria-pressed="${per===k}">${n}</button>`).join("")}</div>${nav}
   <div class="tiles"><div class="tile hl"><span class="muted small">Sessões</span><b class="tnum">${days.size}</b></div>${tot?`<div class="tile"><span class="muted small">Tempo total</span><b class="tnum">${(Math.round(tot/6)/10).toString().replace(".",",")} h</b></div><div class="tile"><span class="muted small">Duração média</span><b class="tnum">${withDur?fmtDur(tot/withDur):"—"}</b></div>`:""}<div class="tile"><span class="muted small">Séries concluídas</span><b class="tnum">${sets.length}</b></div></div>
   <div class="card chartwrap"><div class="pills">${[["volume","Volume (kg)"],["reps","Repetições"],["duracao","Duração"]].map(([k,n])=>`<button type="button" class="pill" data-act="stmet" data-m="${k}" aria-pressed="${mt===k}">${n}</button>`).join("")}</div>${buckets.length?(()=>{const mn={volume:"Volume em kg",reps:"Repetições",duracao:"Duração dos treinos"}[mt],tot=buckets.reduce((a,x)=>a+x.v,0),top=buckets.reduce((m,x)=>x.v>m.v?x:m,buckets[0]);
      const desc=`${mn} por ${per==="semana"?"dia":per==="mes"?"dia":"mês"}, ${R.label}: total ${fmtB(tot)}`+(top.v>0?`; maior em ${top.l}, ${fmtB(top.v)}.`:".");
      return barsSVG(buckets,fmtB,desc)+dataTable(mn+", "+R.label,[per==="semana"||per==="mes"?"Dia":"Mês",mn],buckets.filter(x=>x.v>0).map(x=>[x.l,fmtB(x.v)]));})():`<p class="empty">Sem dados neste período.</p>`}</div>
   <div class="card"><h3>Séries por músculo</h3>${parts.length===1&&parts[0].g==="Outros"?`<p class="muted small">Os exercícios deste período foram digitados à mão e entram em “Outros”. Os do catálogo (com foto) aparecem aqui separados por músculo.</p>`:parts.length?donutSVG(parts,sets.length)+`<div class="legend2" style="margin-top:12px">${parts.map(x=>`<div style="--c:${x.c}"><span><b>${esc(x.g)}</b><span class="muted small tnum">${x.v} série${x.v>1?"s":""} · ${Math.round(x.v/sets.length*100)}%</span></span></div>`).join("")}</div>`:`<p class="empty">Sem séries neste período.</p>`}</div>
   <div class="card"><h3>Exercícios mais feitos</h3>${exs.length?exs.map(e=>`<button type="button" class="exrow" style="margin-top:8px" data-act="openex" data-k="${esc(e.k)}" data-key="${esc(e.key)}" data-n="${esc(e.n)}">${exThumb({key:e.key,name:e.n})}<span class="t"><b>${esc(e.n)}</b><span class="muted small tnum">${e.c} série${e.c>1?"s":""}</span></span></button>`).join(""):`<p class="empty">Nada registrado neste período.</p>`}</div>`;
  if(S.sigs.st===html)return;S.sigs.st=html;el.innerHTML=html;
}

Object.assign(ACT,{
  gotreino(b){S.tab="planos";S.exv=null;S.tr.plan=b.dataset.id||null;S.tr.edit=false;S.tr.pick=false;S.tr.built=false;S.tr.mode=S.tr.plan&&activeSess(S.tr.plan)?"session":"view";store();renderAll();window.scrollTo({top:0});},
  openplan(b){S.tr.plan=b.dataset.id;S.tr.edit=false;S.tr.mode=activeSess(b.dataset.id)?"session":"view";S.sigs.treino="";renderTreino();window.scrollTo({top:0});},
  trback(){S.tr.plan=null;S.tr.edit=false;S.tr.mode="view";S.sigs.treino="";renderTreino();window.scrollTo({top:0});},
  tredit(){S.tr.edit=!S.tr.edit;S.sigs.treino="";renderTreino();window.scrollTo({top:0});},
  trpause(){S.tr.mode="view";S.sigs.treino="";renderTreino();window.scrollTo({top:0});},
  async trstart(b){const pl=(S.plans[S.sel]||[]).find(x=>x.id===b.dataset.id);if(!pl)return;
    if(!activeSess(pl.id)){const ok=await omut({table:"workout_sessions",op:"insert",loader:"sessions",row:{person:S.sel,date:todayStr(),plan_id:pl.id,plan_name:pl.name,started_at:new Date().toISOString()}});if(!ok)return;}
    S.tr.mode="session";S.sigs.treino="";renderTreino();window.scrollTo({top:0});},
  async trfinish(){const act=activeSess(S.tr.plan);
    if(act){const ok=await omut({table:"workout_sessions",op:"update",loader:"sessions",row:{ended_at:new Date().toISOString()},eq:{person:act.person,date:act.date,plan_id:act.plan,ended_at:null}},"Treino finalizado. Bom trabalho!");if(!ok)return;}
    endRest(false);S.tr.plan=null;S.tr.mode="view";S.sigs.treino="";renderTreino();window.scrollTo({top:0});},
  async addset(b){
    const pl=(S.plans[S.sel]||[]).find(x=>x.id===S.tr.plan),ex=pl&&pl.exs.find(x=>String(x.id)===b.dataset.id);if(!ex)return;
    const kgv=parseFloat(String($("#kg-"+ex.id).value).replace(",",".")),reps=parseInt($("#rp-"+ex.id).value,10);
    if(!(reps>0)){toast("Informe as repetições.");return;}
    const kg=isFinite(kgv)&&kgv>=0?kgv:0,no=S.sets.filter(s=>s.person===S.sel&&s.date===todayStr()&&skey(s)===skey(ex)).length+1;
    unlockAudio();
    if(!activeSess(pl.id))await omut({table:"workout_sessions",op:"insert",loader:"sessions",row:{person:S.sel,date:todayStr(),plan_id:pl.id,plan_name:pl.name,started_at:new Date().toISOString()}});
    const ok=await omut({table:"workout_sets",op:"insert",loader:"sets",row:{person:S.sel,date:todayStr(),plan_id:pl.id,ex_key:ex.key,ex_name:ex.name,set_no:no,reps,kg,created_at:new Date().toISOString()}});
    if(ok){delete S.draft["kg-"+ex.id];delete S.draft["rp-"+ex.id];S.sigs.treino="";renderTreino();
      if(no>=ex.sets)toast(ex.name+": todas as séries feitas!");
      startRest(ex.rest);}},
  openex(b){S.exv={k:b.dataset.k,key:b.dataset.key||null,name:b.dataset.n,tab:"resumo",per:"90",from:S.tab};S.tab="planos";S.sigs.treino="";store();renderAll();window.scrollTo({top:0});},
  exvback(){const f=S.exv&&S.exv.from;S.exv=null;if(f)S.tab=f;S.sigs.treino="";renderAll();window.scrollTo({top:0});},
  exvtab(b){S.exv.tab=b.dataset.t;S.sigs.treino="";renderTreino();},
  exvper(b){S.exv.per=b.dataset.p;S.sigs.treino="";renderTreino();},
  async histprev(){let{y,m}=S.hist;m--;if(m<0){m=11;y--;}S.hist.y=y;S.hist.m=m;S.hist.open=null;await ensureMonth(y,m);renderHistorico();},
  histnext(){let{y,m}=S.hist;m++;if(m>11){m=0;y++;}S.hist.y=y;S.hist.m=m;S.hist.open=null;renderHistorico();},
  histday(b){S.hist.open=S.hist.open===b.dataset.d?null:b.dataset.d;renderHistorico();},
  stper(b){S.st.per=b.dataset.p;S.st.off=0;renderStTreinos();},
  stoff(b){S.st.off=Math.min(0,S.st.off+(+b.dataset.d));renderStTreinos();},
  stmet(b){S.st.metric=b.dataset.m;renderStTreinos();},
  async delrcp(b){await delUndo("recipes_custom",{id:b.dataset.id},["custom"],"Receita apagada.");}
});
