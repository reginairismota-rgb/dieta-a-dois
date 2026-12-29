/* A Dois · Backup, importação e exportação (JSON e CSV).
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
/* ----- Backup e importação ----- */
const BKNOTE=()=>$("#bk-msg");
function bkMsg(t){const e=BKNOTE();if(e)e.textContent=t||"";if(t&&S.tab!=="backup")toast(t);}
function renderBackup(){const e=$("#bk-name");if(e)e.textContent=S.people[S.sel].name;}
function download(name,text,type){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type:type||"application/json"}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}
const csvCell=v=>{v=String(v==null?"":v);return /[",\n;]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
function parseCSV(t){
  t=String(t).replace(/^﻿/,"");let first=t.split(/\r?\n/)[0]||"",d;
  const sep=first.match(/^\s*"?sep=(.)"?\s*$/i);if(sep){d=sep[1];t=t.slice(t.search(/\r?\n/)+1).replace(/^\n/,"");}
  else d=[";","\t",","].map(c=>[c,first.split(c).length]).sort((a,b)=>b[1]-a[1])[0][0];
  const rows=[];let r=[],f="",q=false;
  for(let i=0;i<t.length;i++){const c=t[i];
    if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++;}else q=false;}else f+=c;}
    else if(c==='"')q=true;else if(c===d){r.push(f);f="";}
    else if(c==="\n"||c==="\r"){if(c==="\r"&&t[i+1]==="\n")i++;r.push(f);f="";if(r.some(x=>x.trim()!==""))rows.push(r);r=[];}
    else f+=c;}
  r.push(f);if(r.some(x=>x.trim()!==""))rows.push(r);return rows;
}
const pn=v=>{const n=parseFloat(String(v==null?"":v).replace(",","."));return isFinite(n)?n:null;};
function pdate(v){
  v=String(v||"").trim();let m=v.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)return m[1]+"-"+m[2]+"-"+m[3];
  m=v.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);
  if(m){let a=+m[1],b=+m[2],y=+m[3];if(y<100)y+=2000;let dd=a,mm=b;if(b>12&&a<=12){dd=b;mm=a;}if(mm<1||mm>12||dd<1||dd>31)return null;return y+"-"+pad(mm)+"-"+pad(dd);}
  const t=Date.parse(v);if(isFinite(t)){const d=new Date(t);return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());}return null;
}
function pdur(v,h){
  v=String(v||"").trim();if(!v)return 0;let m=v.match(/^(\d+):(\d{2}):(\d{2})$/);if(m)return +m[1]*60+ +m[2]+ +m[3]/60;
  m=v.match(/^(\d+):(\d{2})$/);if(m)return +m[1]+ +m[2]/60;
  const hh=v.match(/(\d+(?:[.,]\d+)?)\s*h/i),mm=v.match(/(\d+(?:[.,]\d+)?)\s*m/i),ss=v.match(/(\d+(?:[.,]\d+)?)\s*s/i);
  if(hh||mm||ss)return (hh?pn(hh[1])*60:0)+(mm?pn(mm[1]):0)+(ss?pn(ss[1])/60:0);
  const n=pn(v);if(n==null)return 0;return /sec|seg/.test(h)?n/60:n;
}
const ALIAS={date:["date","data","day","dia","workout date","start time","started at","datetime","data do treino"],ex:["exercise","exercise name","exercicio","exercicios","nome do exercicio","movimento","exercises"],w:["weight","peso","kg","carga","load","weight kg","weight lbs","weight lb","peso kg","weight (kg)","weight (lbs)"],reps:["reps","repetitions","repeticoes","repeticao","rep"],set:["set","set order","set number","serie","set no","series","set index"],wk:["workout","workout name","routine","treino","nome do treino","plan","routine name"],km:["distancia km","distancia (km)","km","distancia","distance km","distance (km)"],min:["tempo min","tempo (min)","minutos"],dur:["duration","duracao","tempo","duration min","duration (min)","workout duration","tempo total"]};
const hnorm=s=>norm(s).replace(/[^a-z0-9()]+/g," ").trim();
function colOf(hdr,names){for(const n of names){const i=hdr.indexOf(n);if(i>=0)return i;}return -1;}
const looksDate=v=>/^\s*(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})/.test(String(v||""));
function analyseCSV(text){
  let rows=parseCSV(text);
  {const isHdr=r=>{const h=r.map(hnorm);return colOf(h,ALIAS.ex)>=0||(colOf(h,DAL.food)>=0&&colOf(h,DAL.meal)>=0)||(colOf(h,ALIAS.date)>=0&&colOf(h,ALIAS.w)>=0);};
   const hi=rows.slice(0,15).findIndex(isHdr);if(hi>0)rows=rows.slice(hi);}
  if(rows.length<2)return{err:"Não encontrei linhas de dados nesse arquivo."};
  const hdr=rows[0].map(hnorm),ci={};Object.keys(ALIAS).forEach(k=>ci[k]=colOf(hdr,ALIAS[k]));
  if(ci.date>=0&&ci.ex>=0){const v=rows.slice(1).map(r=>r[ci.date]).filter(x=>String(x||"").trim());
    if(v.filter(looksDate).length<v.length/2){if(ci.wk<0)ci.wk=ci.date;ci.date=-1;}}
  if(colOf(hdr,DAL.food)>=0&&colOf(hdr,DAL.meal)>=0)return analyseDiet(rows,hdr);
  if(ci.date<0&&ci.ex>=0)return analysePlan(rows,hdr,ci);
  if(ci.date<0)return{err:"Não reconheci o arquivo. Para treino use as colunas treino, exercicio, series, repeticoes. Para dieta use refeicao, alimento, kcal. As colunas que vi: "+rows[0].join(", ")};
  const lbs=ci.w>=0&&/lb|pound|libra/.test(hdr[ci.w]),f=lbs?0.45359237:1;
  if(ci.ex<0||ci.reps<0){
    if(ci.w<0)return{err:"Não achei colunas de treino (exercício, repetições) nem de peso corporal. Colunas que vi: "+rows[0].join(", ")};
    const ws=[];rows.slice(1).forEach(r=>{const d=pdate(r[ci.date]),kg=pn(r[ci.w]);if(d&&kg&&kg>20&&kg<500)ws.push({date:d,kg:Math.round(kg*f*10)/10});});
    return ws.length?{kind:"peso",weights:ws}:{err:"Não encontrei pesos válidos nesse arquivo."};
  }
  const cnt={},sets=[],durHdr=ci.dur>=0?hdr[ci.dur]:"";
  rows.slice(1).forEach(r=>{
    const d=pdate(r[ci.date]),name=String(r[ci.ex]||"").trim();if(!d||!name)return;
    let reps=Math.round(pn(r[ci.reps])||0),kg=ci.w>=0?Math.round((pn(r[ci.w])||0)*f*100)/100:0;
    if(!reps&&isCardio({name})){reps=ci.min>=0?Math.round(pn(r[ci.min])||0):0;kg=ci.km>=0?Math.round((pn(r[ci.km])||0)*100)/100:0;} // cardio: tempo e distância
    if(!(reps>0||kg>0))return;
    const ck=d+"|"+norm(name);let no=ci.set>=0?Math.round(pn(r[ci.set])||0):0;if(no<=0){cnt[ck]=(cnt[ck]||0)+1;no=cnt[ck];}
    const e=EXC.find(x=>norm(x.n)===norm(name));
    sets.push({date:d,name:e?e.n:name,key:e?e.k:null,kg,reps,no,wk:ci.wk>=0?String(r[ci.wk]||"").trim():"",dur:ci.dur>=0?pdur(r[ci.dur],durHdr):0});
  });
  if(!sets.length)return{err:"Não encontrei séries válidas nesse arquivo."};
  return{kind:"treino",sets};
}
/* ----- CSV: fichas de treino e dieta padrão ----- */
const PAL={sets:["series","sets","serie","qtd series","quantidade de series","n series","numero de series","no series","set","sets count"],rest:["descanso","descanso s","descanso (s)","descanso seg","descanso segundos","rest","rest s","rest (s)","rest seconds","intervalo","pausa"],pres:["series x repeticoes","series x reps","series e repeticoes","sets x reps","prescricao","volume","series repeticoes"],ord:["ordem","order","posicao","position","n","no","#"],note:["obs","observacao","observacoes","notes","note","notas"]};
const DAL={meal:["refeicao","refeicoes","meal","refeicao do dia","nome da refeicao"],time:["horario","hora","time","horario da refeicao"],food:["alimento","alimentos","food","item","comida","descricao","ingrediente"],qty:["quantidade","qtd","porcao","quantity","qty","medida","gramas","g","quantidade (g)"],kcal:["kcal","calorias","energia","calories","energia (kcal)","kcal total","cal"],prot:["proteina","proteinas","proteina (g)","protein","prot","ptn","p"],carb:["carboidrato","carboidratos","carboidrato (g)","carbo","carbs","carb","cho","c"],fat:["gordura","gorduras","gordura (g)","lipidios","lipideos","fat","lip","g gordura"]};
const nums=v=>(String(v==null?"":v).match(/\d+(?:[.,]\d+)?/g)||[]).map(x=>parseFloat(x.replace(",",".")));
function prest(v){v=String(v||"").trim().toLowerCase();if(!v)return null;let m=v.match(/^(\d+):(\d{1,2})$/);if(m)return +m[1]*60+ +m[2];
  const n=nums(v);if(!n.length)return null;
  if(/\d\s*(min|m\b|')/.test(v))return Math.round(n[0]*60+(n.length>1&&/s/.test(v)?n[1]:0));
  if(/s/.test(v))return Math.round(n[0]);
  return Math.round(n[0]<=5?n[0]*60:n[0]);}
function exFind(name){const n=norm(name);let e=EXC.find(x=>norm(x.n)===n);if(e)return e;
  e=EXC.find(x=>(x.a||[]).some(y=>norm(y)===n));if(e)return e;
  const c=EXC.filter(x=>{const a=norm(x.n);return a.includes(n)||n.includes(a.replace(/\s*\(.*\)\s*/,"").trim());});return c.length===1?c[0]:null;}
const clampI=(v,a,b,d)=>{v=Math.round(v);return isFinite(v)?Math.max(a,Math.min(b,v)):d;};
function analysePlan(rows,hdr,ci){
  const cs=colOf(hdr,PAL.sets),cr=ci.reps,crest=colOf(hdr,PAL.rest),cp=colOf(hdr,PAL.pres),co=colOf(hdr,PAL.ord);
  const map=new Map();let lastWk="";
  rows.slice(1).forEach((r,i)=>{
    const name=String(r[ci.ex]||"").trim();if(!name)return;
    let wk=ci.wk>=0?String(r[ci.wk]||"").trim():"";if(/^\d+$/.test(wk))wk="Dia "+wk;if(!wk)wk=lastWk||"Treino importado";lastWk=wk;
    let sets=null,reps=null;
    for(const c of [cp,cr,cs]){if(c<0||sets!=null)continue;const m=String(r[c]||"").match(/(\d+)\s*[x×*]\s*(\d+)(?:\s*(?:-|a|até|ate|\/)\s*(\d+))?/i);if(m){sets=+m[1];reps=+(m[3]||m[2]);}}
    if(sets==null&&cs>=0){const n=nums(r[cs]);if(n.length)sets=n[0];}
    if(reps==null&&cr>=0){const n=nums(r[cr]);if(n.length)reps=Math.max(...n);}
    const rest=crest>=0?prest(r[crest]):null,e=exFind(name);
    if(!map.has(norm(wk)))map.set(norm(wk),{name:wk,exs:[]});
    map.get(norm(wk)).exs.push({name,key:e?e.k:null,sets:clampI(sets==null?3:sets,1,20,3),reps:clampI(reps==null?12:reps,1,99,12),rest:clampI(rest==null?60:rest,0,600,60),ord:co>=0?(pn(r[co])||i+1):i+1});
  });
  const plans=[...map.values()];plans.forEach(p=>p.exs.sort((a,b)=>a.ord-b.ord));
  if(!plans.length)return{err:"Não encontrei exercícios nesse arquivo."};
  return{kind:"plano",plans};
}
function hhmm(v){v=String(v||"").trim().toLowerCase();const m=v.match(/^(\d{1,2})\s*(?:[:h.]\s*(\d{2})?)?/);if(!m)return "";const h=+m[1],mi=+(m[2]||0);if(h>23||mi>59)return "";return pad(h)+":"+pad(mi);}
function foodFind(name){const n=norm(name),L=FOODS.concat(customFoods());
  return L.find(f=>norm(f[0])===n)||L.filter(f=>norm(f[0]).startsWith(n)||n.startsWith(norm(f[0]))).sort((a,b)=>a[0].length-b[0].length)[0]||L.filter(f=>norm(f[0]).includes(n)).sort((a,b)=>a[0].length-b[0].length)[0]||null;}
function foodEstimate(name,qty){
  const f=foodFind(name);if(!f)return null;const qs=String(qty||"").toLowerCase();let g=null;
  const m=qs.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gramas?|ml|l|litros?)\b/);
  if(m){g=parseFloat(m[1].replace(",","."));if(/^k|^l/.test(m[2]))g*=1000;}
  else{const n=nums(qs);g=n.length?(n[0]>20?n[0]:n[0]*(f[6]||100)):(f[6]||100);}
  const k=g/100;return{kcal:r1(f[1]*k),prot:r1(f[2]*k),carb:r1(f[3]*k),fat:r1(f[4]*k)};
}
function analyseDiet(rows,hdr){
  const c={};Object.keys(DAL).forEach(k=>c[k]=colOf(hdr,DAL[k]));
  const meals=[],items=[];let last="",est=0,zero=0;
  rows.slice(1).forEach(r=>{
    let meal=String(r[c.meal]||"").trim();if(!meal)meal=last;const food=String(r[c.food]||"").trim();if(!meal||!food)return;last=meal;
    let mm=meals.find(x=>norm(x.name)===norm(meal));if(!mm){mm={name:meal,time:""};meals.push(mm);}
    if(!mm.time&&c.time>=0)mm.time=hhmm(r[c.time]);
    const qty=c.qty>=0?String(r[c.qty]||"").trim():"";
    let kcal=c.kcal>=0?pn(r[c.kcal]):null,prot=c.prot>=0?pn(r[c.prot]):null,carb=c.carb>=0?pn(r[c.carb]):null,fat=c.fat>=0?pn(r[c.fat]):null,isEst=false;
    if(kcal==null){const e=foodEstimate(food,qty);if(e){kcal=e.kcal;if(prot==null)prot=e.prot;if(carb==null)carb=e.carb;if(fat==null)fat=e.fat;isEst=true;est++;}else zero++;}
    items.push({meal:mm.name,food,qty,kcal:kcal||0,prot:prot||0,carb:carb||0,fat:fat||0,est:isEst});
  });
  if(!items.length)return{err:"Não encontrei alimentos nesse arquivo."};
  return{kind:"dieta",meals,items,est,zero};
}
function dietOf(p,meal){const n=norm(meal);return (S.diet[p]||[]).filter(x=>norm(x.meal)===n);}
function dietSum(it){return it.reduce((a,x)=>({kcal:a.kcal+x.kcal,prot:a.prot+x.prot,carb:a.carb+x.carb,fat:a.fat+x.fat}),{kcal:0,prot:0,carb:0,fat:0});}
function dietTxt(it){const t=it.map(x=>x.food+(x.qty?" ("+x.qty+")":"")).join(", ");return t.length>240?t.slice(0,237)+"…":t;}
const macroTxt=t=>`${Math.round(t.kcal)} kcal · P ${cm(t.prot)} · C ${cm(t.carb)} · G ${cm(t.fat)}`;
function renderDiet(){
  const el=$("#diet-body");if(!el)return;const p=S.sel;
  {const ms=S.meals[p]||[],sig=p+"|"+ms.map(m=>m.id+m.name).join("|");if(sig!==S.dmSig){S.dmSig=sig;const sel=$("#df-meal"),cur=sel.value;sel.innerHTML=ms.length?ms.map(m=>`<option>${esc(m.name)}</option>`).join(""):`<option value="">Crie as refeições em Mais, Ajustes</option>`;if(ms.some(m=>m.name===cur))sel.value=cur;}}
  let h;
  if(!S.dietOk)h=`<p class="late small">Para usar a dieta padrão, rode o arquivo <b>dieta_padrao.sql</b> uma vez no Supabase (SQL Editor, New query, Run) e abra o app de novo.</p>`;
  else{
    const all=S.diet[p]||[],names=(S.meals[p]||[]).map(m=>m.name);
    all.forEach(x=>{if(!names.some(n=>norm(n)===norm(x.meal)))names.push(x.meal);});
    const groups=names.map(n=>({n,it:dietOf(p,n),known:(S.meals[p]||[]).some(m=>norm(m.name)===norm(n))})).filter(g=>g.it.length);
    if(!groups.length)h=emptyBox("meal","Dieta padrão vazia","Adicione os alimentos de cada refeição logo abaixo ou importe um arquivo CSV.");
    else{const tot=dietSum(all),k=S.people[p].kcal;
      h=groups.map(g=>{const t=dietSum(g.it);return `<div style="margin-top:10px"><div class="row spread"><b>${esc(g.n)}</b><span class="muted small tnum">${Math.round(t.kcal)} kcal</span></div>${g.known?"":`<p class="muted small">Fora dos seus horários: crie em Ajustes com o mesmo nome.</p>`}
        <ul class="clean">${g.it.map(x=>`<li><span>${esc(x.food)}${x.qty?` <span class="muted">${esc(x.qty)}</span>`:""}<br><span class="muted small tnum">${macroTxt(x)}</span></span><button class="x" type="button" data-act="dtdel" data-id="${esc(x.id)}" aria-label="Tirar ${esc(x.food)} da dieta">×</button></li>`).join("")}</ul></div>`;}).join("")
        +`<p class="tnum" style="margin-top:12px"><b>Total do dia:</b> ${macroTxt(tot)}${k?` <span class="muted small">(meta ${k} kcal)</span>`:""}</p><div><button class="btn ghost sm${armCls("dtclear")}" type="button" data-act="dtclear">${armTxt("dtclear","Apagar a dieta padrão")}</button></div>`;}
  }
  if(S.dietSig===h)return;S.dietSig=h;el.innerHTML=h;
}
const CSVMODEL={
  treino:[["treino","exercicio","series","repeticoes","descanso_s"],["A - Pernas","Agachamento livre com barra",4,10,90],["A - Pernas","Leg press",3,12,60],["A - Pernas","Cadeira extensora",3,12,60],["B - Peito e tríceps","Supino reto com halteres",4,10,90],["B - Peito e tríceps","Crucifixo com halteres",3,12,60],["B - Peito e tríceps","Tríceps na polia (corda)",3,12,60],["C - Treino de costas","Puxada alta aberta",3,12,60],["C - Treino de costas","Remada sentada no cabo",3,12,60],["C - Treino de costas","Rosca direta com barra",3,12,60]],
  dieta:[["refeicao","horario","alimento","quantidade","kcal","proteina","carboidrato","gordura"],["Café da manhã","07:00","Pão francês","50 g","","","",""],["Café da manhã","07:00","Ovo cozido","2 unidades",156,12.6,1.2,10.6],["Almoço","12:30","Arroz branco cozido","100 g","","","",""],["Almoço","12:30","Feijão carioca cozido","100 g","","","",""],["Almoço","12:30","Peito de frango grelhado","120 g","","","",""],["Lanche","16:00","Banana","1 unidade","","","",""],["Jantar","19:30","Omelete de 2 ovos com queijo","1 porção",250,18,2,18]]
};
Object.assign(ACT,{
  csvmodel(b){const k=b.dataset.k,rows=CSVMODEL[k];if(!rows)return;download("modelo-"+k+".csv","﻿"+rows.map(r=>r.map(csvCell).join(",")).join("\n"),"text/csv");toast("Modelo baixado. Abra no Excel ou Planilhas, troque pelos seus dados e salve como CSV.",5000);},
  /* repete o que foi registrado nesta refeição no último dia */
  async repslot(b){const sl=(S.meals[S.sel]||[]).find(x=>String(x.id)===b.dataset.id),rp=sl&&lastSlotDay(S.sel,sl.id);if(!rp)return;
    for(let i=0;i<rp.items.length;i++){const last=i===rp.items.length-1;
      const ok=await omut({table:"meal_log",op:"insert",loader:"log",row:logRow(rp.items[i],sl.id)},last?sl.name+" registrado igual a "+(rp.date===dayStr(dayNum(todayStr())-1)?"ontem":fmtDM(rp.date))+".":null);if(!ok)return;}},
  /* um toque nas comidas frequentes: registra agora, na refeição de origem se ela ainda não foi feita hoje */
  async relog(b){const x=(S.recent||[])[+b.dataset.i];if(!x)return;
    const sl=x.slot_id!=null&&(S.meals[S.sel]||[]).find(m=>sameId(m.id,x.slot_id)),free=sl&&!S.log.some(y=>y.person===S.sel&&sameId(y.slot_id,sl.id));
    await omut({table:"meal_log",op:"insert",loader:"log",row:logRow(x,free?sl.id:null)},"Registrado: "+shortName(x.name)+(free?" ("+sl.name+")":"")+".");},
  async ateplan(b){const sl=(S.meals[S.sel]||[]).find(x=>String(x.id)===b.dataset.id);if(!sl)return;const it=dietOf(S.sel,sl.name);if(!it.length)return;const t=dietSum(it);
    await omut({table:"meal_log",op:"insert",loader:"log",row:{person:S.sel,date:todayStr(),slot_id:sl.id,name:dietTxt(it),kcal:Math.round(t.kcal),protein:r1(t.prot),carbs:r1(t.carb),fat:r1(t.fat),eaten_at:nowHM()}},sl.name+" registrado conforme o plano.");},
  async dtdel(b){await delUndo("diet_plan",{id:b.dataset.id},["diet"],"Alimento tirado da dieta.");},
  async dtclear(){if(S.confirmDel!=="dtclear"){armConfirm("dtclear");return;}S.confirmDel=null;
    await delUndo("diet_plan",{person:S.sel},["diet"],"Dieta padrão apagada. O que já foi registrado como comido continua.");}
});
$("#df").addEventListener("submit",async e=>{e.preventDefault();if(!S.dietOk){toast("Rode o dieta_padrao.sql no Supabase primeiro.");return;}
  const meal=$("#df-meal").value,food=$("#df-food").value.trim(),qty=$("#df-qty").value.trim();if(!meal||!food){toast("Escolha a refeição e escreva o alimento.");return;}
  let kcal=num($("#df-kcal").value),prot=num($("#df-prot").value),carb=num($("#df-carb").value),fat=num($("#df-fat").value);
  if(kcal==null){const est=foodEstimate(food,qty);if(est){kcal=est.kcal;if(prot==null)prot=est.prot;if(carb==null)carb=est.carb;if(fat==null)fat=est.fat;}else{toast("Não achei esse alimento na tabela. Informe as calorias.");return;}}
  const pos=dietOf(S.sel,meal).reduce((m,x)=>Math.max(m,x.pos||0),0)+1;
  if(await mut(S.sb.from("diet_plan").insert({person:S.sel,meal,food,qty,kcal,protein:prot||0,carbs:carb||0,fat:fat||0,position:pos}),["diet"],food+" adicionado à dieta.")){["#df-food","#df-qty","#df-kcal","#df-prot","#df-carb","#df-fat"].forEach(s=>$(s).value="");}});
async function readText(file){const buf=await file.arrayBuffer();try{return new TextDecoder("utf-8",{fatal:true}).decode(buf);}catch(e){return new TextDecoder("windows-1252").decode(buf);}}
const MEALGUESS=["07:00","10:00","12:30","16:00","19:30","22:00"];
async function importPlans(c,p){
  let pos=(S.plans[p]||[]).length,newP=0,newE=0,updE=0;
  for(const t of c.plans){
    let pl=(S.plans[p]||[]).find(x=>norm(x.name)===norm(t.name)),id,base=0,have=[];
    if(pl){id=pl.id;have=pl.exs;base=pl.exs.reduce((m,x)=>Math.max(m,x.pos||0),0);}
    else{id=trIns("workout_plans",{person:p,name:t.name,position:++pos});newP++;}
    let n=0;
    for(const e of t.exs){const ex=have.find(x=>norm(x.name)===norm(e.name));
      if(ex){trUpd("plan_exercises",ex.id,{sets:e.sets,reps:e.reps,rest_s:e.rest});updE++;}
      else{trIns("plan_exercises",{plan_id:id,ex_key:e.key,ex_name:e.name,position:base+(++n),sets:e.sets,reps:e.reps,rest_s:e.rest});newE++;}}
  }
  cacheExImgs();S.sigs.treino="";sched();
  return `Pronto: ${newP} treino${newP===1?"":"s"} novo${newP===1?"":"s"}, ${newE} exercício${newE===1?"":"s"} adicionado${newE===1?"":"s"}${updE?` e ${updE} atualizado${updE===1?"":"s"}`:""}. Veja em Treino.`;
}
/* Arquivo no formato de histórico (data, exercício, peso, repetições) enviado na aba Treinos:
   cada data vira um treino (Treino A, B, C… com o dia da semana) e as linhas repetidas viram as séries. */
const DOWL=["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];
function histToPlans(a){
  const byDate=new Map();
  a.sets.forEach(s=>{if(!byDate.has(s.date))byDate.set(s.date,new Map());const m=byDate.get(s.date),k=norm(s.name);
    if(!m.has(k))m.set(k,{name:s.name,n:0,reps:0});const e=m.get(k);e.n++;e.reps=Math.max(e.reps,s.reps||0);});
  const dates=[...byDate.keys()].sort(),wks=dates.map(d=>a.sets.find(s=>s.date===d&&s.wk)).map(s=>s&&s.wk);
  const plans=dates.map((d,i)=>{const[y,m,dd]=d.split("-").map(Number),wd=DOWL[new Date(y,m-1,dd).getDay()];
    return{name:wks[i]||("Treino "+(i<26?String.fromCharCode(65+i):i+1)+" - "+wd),
      exs:[...byDate.get(d).values()].map((e,j)=>{const x=exFind(e.name);return{name:e.name,key:x?x.k:null,sets:clampI(e.n,1,20,3),reps:clampI(e.reps||12,1,99,12),rest:60,ord:j+1};})};});
  return plans.length?{kind:"plano",plans}:{err:"Não encontrei exercícios nesse arquivo."};
}
/* Importação direta: lê o(s) CSV(s) e já cria os treinos / a dieta, sem passo de confirmação. */
async function autoImport(files,want){
  const p=S.sel,out=[];let ok=true,didPlan=false;
  const say=(t,good)=>{if(want==="plano"){S.trImp={t,ok:good};S.sigs.treino="";sched();}else{const el=$("#dt-prev");if(el)el.innerHTML=`<p class="small ${good?"good":"late"}">${esc(t)}</p>`;}};
  say("Importando…",true);
  for(const file of files){
    const nm=files.length>1?file.name+": ":"";let a;
    try{a=analyseCSV(await readText(file));}catch(err){console.error(err);a={err:"Não consegui ler esse arquivo como CSV."};}
    if(a.err){ok=false;out.push(nm+a.err);continue;}
    if(a.kind==="treino"&&want==="plano")a=histToPlans(a);
    if(a.kind!=="plano"&&a.kind!=="dieta"){ok=false;out.push(nm+"Esse arquivo é um histórico de "+(a.kind==="peso"?"peso":"treinos feitos")+", não uma ficha. Importe em Mais, Dados, Importar de outro app.");continue;}
    if(a.kind==="dieta"){
      if(!S.dietOk){ok=false;out.push(nm+"Para importar a dieta, rode o arquivo dieta_padrao.sql no Supabase uma vez.");continue;}
      const rep=(S.diet[p]||[]).filter(x=>a.meals.some(m=>norm(m.name)===norm(x.meal))).length;
      if(rep&&!confirm(`A dieta de ${S.people[p].name} já tem ${rep} alimento${rep===1?"":"s"} em ${a.meals.map(m=>m.name).join(", ")}. Trocar pelo que está no arquivo?`)){out.push(nm+"Dieta não alterada.");continue;}
    }
    try{out.push(nm+(a.kind==="plano"?await importPlans(a,p):await importDiet(a,p)));if(a.kind==="plano")didPlan=true;}
    catch(err){console.error(err);ok=false;out.push(nm+"Não consegui salvar. Confira a internet e tente de novo.");}
  }
  if(didPlan){S.tr.plan=null;S.exv=null;S.tr.pick=false;}
  const t=out.join(" ");say(t,ok);toast(t,6000);
  if(want==="plano")setTimeout(()=>{if(S.trImp&&S.trImp.t===t){S.trImp=null;S.sigs.treino="";sched();}},20000);
}
async function importDiet(c,p){
  if(!S.dietOk)throw new Error("diet_plan ausente");
  const ms=S.meals[p]||[];let posM=ms.reduce((m,x,i)=>Math.max(m,i+1),0),newM=0;const final={};
  for(const [i,m] of c.meals.entries()){
    const ex=ms.find(x=>norm(x.name)===norm(m.name));
    if(ex){final[m.name]=ex.name;if(m.time&&m.time!==ex.time)await q(S.sb.from("meals").update({default_time:m.time}).eq("id",ex.id));}
    else{await q(S.sb.from("meals").insert({person:p,name:m.name,default_time:m.time||MEALGUESS[Math.min(i,MEALGUESS.length-1)],remind:false,position:++posM}));final[m.name]=m.name;newM++;}
  }
  const names=[...new Set(Object.values(final))],old=(S.diet[p]||[]).filter(x=>names.some(n=>norm(n)===norm(x.meal))).map(x=>x.id);
  if(old.length)await q(S.sb.from("diet_plan").delete().in("id",old));
  const cnt={};
  await chunked("diet_plan",c.items.map(x=>{const meal=final[x.meal]||x.meal;cnt[meal]=(cnt[meal]||0)+1;return{person:p,meal,food:x.food,qty:x.qty,kcal:x.kcal,protein:x.prot,carbs:x.carb,fat:x.fat,position:cnt[meal]};}));
  await load("meals","diet");S.dietSig="";
  return `Pronto: dieta padrão com ${c.items.length} alimentos em ${c.meals.length} refeições${newM?` (${newM===1?"1 refeição nova criada":newM+" refeições novas criadas"} nos horários)`:""}. Veja em Dieta, Refeições.`;
}
function csvPreview(a){
  if(a.kind==="peso")return `<p class="small">Encontrei <b>${a.weights.length}</b> registros de peso.</p><button class="btn" type="button" data-act="imgo">Importar pesos</button>`;
  if(a.kind==="plano"){const n=a.plans.reduce((s,p)=>s+p.exs.length,0),k=a.plans.reduce((s,p)=>s+p.exs.filter(e=>e.key).length,0);
    return `<p class="small">Encontrei <b>${a.plans.length}</b> treino${a.plans.length===1?"":"s"} com <b>${n}</b> exercícios (${k} com foto do app):</p>`+a.plans.map(p=>`<div style="margin-top:8px"><b>${esc(p.name)}</b>${(S.plans[S.me||S.sel]||[]).some(x=>norm(x.name)===norm(p.name))?` <span class="muted small">(já existe, vou atualizar)</span>`:""}${p.exs.map(e=>`<div class="muted small tnum">${esc(e.name)} · ${e.sets} × ${e.reps} · descanso ${e.rest} s</div>`).join("")}</div>`).join("")+`<div style="margin-top:10px"><button class="btn" type="button" data-act="imgo">Criar treinos</button></div>`;}
  if(a.kind==="dieta"){const t=dietSum(a.items);
    return `<p class="small">Encontrei <b>${a.items.length}</b> alimentos em <b>${a.meals.length}</b> refeições. Total do dia: <span class="tnum">${macroTxt(t)}</span>.${a.est?` ${a.est===1?"1 alimento sem calorias no arquivo foi calculado":a.est+" alimentos sem calorias no arquivo foram calculados"} pela tabela.`:""}${a.zero?` <span class="late">${a.zero===1?"1 ficou":a.zero+" ficaram"} com 0 kcal (não achei na tabela); ajuste depois.</span>`:""}</p>`+a.meals.map(m=>`<div style="margin-top:8px"><b>${esc(m.name)}</b>${m.time?` <span class="muted small tnum">${m.time}</span>`:""}${a.items.filter(x=>x.meal===m.name).map(x=>`<div class="muted small tnum">${esc(x.food)}${x.qty?" ("+esc(x.qty)+")":""} · ${Math.round(x.kcal)} kcal${x.est?" (calculado)":""}</div>`).join("")}</div>`).join("")+`<div style="margin-top:10px"><button class="btn" type="button" data-act="imgo">Salvar como dieta padrão</button></div>`;}
  const days=new Set(a.sets.map(s=>s.date)).size,ex=new Set(a.sets.map(s=>norm(s.name))).size,known=a.sets.filter(s=>s.key).length;
  return `<p class="small">Encontrei <b>${a.sets.length}</b> séries em <b>${days}</b> dias, com <b>${ex}</b> exercícios diferentes. ${known} séries foram ligadas às fotos do app. Séries que já existem são ignoradas.</p><button class="btn" type="button" data-act="imgo">Importar histórico de treinos</button>`;
}
const setSig=(d,n,no,kg,reps)=>[d,norm(n),no,Math.round(kg*100)/100,reps].join("|");
async function chunked(table,arr,opt){for(let i=0;i<arr.length;i+=500){const part=arr.slice(i,i+500);await q(opt?S.sb.from(table).upsert(part,opt):S.sb.from(table).insert(part));}}
const noonISO=(d,add)=>{const[y,m,dd]=d.split("-").map(Number);return new Date(y,m-1,dd,12,0,add||0).toISOString();};

function bkCollect(){
  const p=S.sel,plans=(S.plans[p]||[]);
  return{app:"dieta-a-dois",versao:4,exportado:new Date().toISOString(),pessoa:{...S.people[p]},
    pesos:pw(p).map(w=>({date:w.date,kg:w.kg})),
    refeicoes:S.logAll.filter(x=>x.person===p).map(x=>({date:x.date,name:x.name,kcal:x.kcal,protein:x.prot,carbs:x.carb,fat:x.fat,eaten_at:x.at})),
    treinos:plans.map(pl=>({name:pl.name,exs:pl.exs.map(e=>({ex_key:e.key,ex_name:e.name,position:e.pos,sets:e.sets,reps:e.reps,rest_s:e.rest,...(exPinned(e)?{img_key:exPinned(e)}:{}),...(e.ss||localSs()[e.id]?{superset:e.ss||localSs()[e.id]}:{})}))})),
    series:mySets().map(s=>({date:s.date,plan_name:planName(s.plan),ex_key:s.key,ex_name:s.name,set_no:s.no,reps:s.reps,kg:s.kg,created_at:s.at})),
    sessoes:mySess().map(s=>({date:s.date,plan_name:s.planName,started_at:s.start,ended_at:s.end})),
    gastos:S.fin.ok?visExp().map(e=>({date:e.date,description:e.desc,amount:e.amount,category:e.cat?catName(e.cat):null,paid_by:e.paid_by,scope:e.scope==="casal"?"casal":e.scope===S.sel?"meu":"outro",share_a:e.share_a})):[]};
}
Object.assign(ACT,{
  async bkexport(){bkMsg("Reunindo seus dados…");await ensureFrom("2000-01-01");const d=bkCollect();
    download("backup-dieta-a-dois-"+S.people[S.sel].name.toLowerCase().replace(/[^a-z0-9]+/g,"-")+"-"+todayStr()+".json",JSON.stringify(d,null,1));
    bkMsg("Backup baixado: "+d.pesos.length+" pesos, "+d.refeicoes.length+" refeições, "+d.series.length+" séries, "+d.treinos.length+" treinos.");},
  async bkcsv(b){await ensureFrom("2000-01-01");const k=b.dataset.k;let head,rows;
    if(k==="treinos"){head=["data","treino","exercicio","serie","peso_kg","repeticoes","tempo_min","distancia_km"];rows=mySets().sort((a,c)=>a.date<c.date?-1:1).map(s=>[s.date,planName(s.plan),s.name,s.no].concat(isCardio(s)?["","",s.reps,s.kg||""]:[s.kg,s.reps,"",""]));}
    else if(k==="refeicoes"){head=["data","hora","nome","kcal","proteina_g","carboidrato_g","gordura_g"];rows=S.logAll.filter(x=>x.person===S.sel).map(x=>[x.date,x.at,x.name,x.kcal,x.prot,x.carb,x.fat]);}
    else if(k==="gastos"){if(!S.fin.ok){bkMsg("As finanças ainda não foram ativadas no banco.");return;}head=["data","descricao","categoria","valor","de_quem","pago_por","sua_parte"];rows=visExp().map(e=>[e.date,e.desc,catName(e.cat),e.amount,e.scope==="casal"?"casal":pname(e.scope),pname(e.paid_by),Math.round(e.amount*shareOf(e,S.sel)*100)/100]);}
    else if(k==="fichas"){head=CSVMODEL.treino[0];rows=[];(S.plans[S.sel]||[]).forEach(pl=>pl.exs.forEach(e=>rows.push([pl.name,e.name,e.sets,e.reps,e.rest])));}
    else if(k==="dieta"){head=CSVMODEL.dieta[0];const tm={};(S.meals[S.sel]||[]).forEach(m=>tm[norm(m.name)]=m.time);rows=(S.diet[S.sel]||[]).map(x=>[x.meal,tm[norm(x.meal)]||"",x.food,x.qty,x.kcal,x.prot,x.carb,x.fat]);}
    else{head=["data","peso_kg"];rows=pw(S.sel).map(w=>[w.date,w.kg]);}
    download(k+"-"+todayStr()+".csv","﻿"+[head].concat(rows).map(r=>r.map(csvCell).join(",")).join("\n"),"text/csv");bkMsg(rows.length+" linhas exportadas.");},
  async bkrestore(){
    const j=S.bk&&S.bk.json;if(!j)return;const p=S.me||S.sel;bkMsg("Restaurando…");$("#bk-prev").innerHTML="";
    try{
      const minD=[].concat(j.refeicoes||[],j.series||[],j.sessoes||[]).map(x=>x.date).filter(Boolean).sort()[0];if(minD)await ensureFrom(minD);
      const pe=j.pessoa||{},upd={};
      if(pe.kcal)upd.kcal=pe.kcal;if(pe.protein)upd.protein=pe.protein;if(pe.carbs)upd.carbs=pe.carbs;if(pe.fat)upd.fat=pe.fat;if(pe.goal)upd.goal_kg=pe.goal;if(pe.height)upd.height_cm=pe.height;
      if(Object.keys(upd).length)await q(S.sb.from("people").update(upd).eq("id",p));
      if((j.pesos||[]).length)await chunked("weights",j.pesos.map(w=>({person:p,date:w.date,kg:w.kg})),{onConflict:oc("person,date")});
      const haveL=new Set(S.logAll.filter(x=>x.person===p).map(x=>x.date+"|"+norm(x.name)+"|"+x.at));
      const L=(j.refeicoes||[]).filter(x=>!haveL.has(x.date+"|"+norm(x.name)+"|"+String(x.eaten_at).slice(0,5))).map(x=>({person:p,date:x.date,slot_id:null,name:x.name,kcal:x.kcal||0,protein:x.protein||0,carbs:x.carbs||0,fat:x.fat||0,eaten_at:x.eaten_at}));
      await chunked("meal_log",L);
      const have=new Set((S.plans[p]||[]).map(x=>norm(x.name)));let pos=(S.plans[p]||[]).length;
      for(const t of (j.treinos||[])){if(have.has(norm(t.name)))continue;have.add(norm(t.name));
        const r=await q(S.sb.from("workout_plans").insert({person:p,name:t.name,position:++pos}).select().single());
        if((t.exs||[]).length)await q(S.sb.from("plan_exercises").insert(t.exs.map((e,i)=>({plan_id:r.id,ex_key:e.ex_key||null,ex_name:e.ex_name,position:e.position||i+1,sets:e.sets||3,reps:e.reps||12,rest_s:e.rest_s==null?60:e.rest_s,...(e.img_key&&S.exImgOk===true?{img_key:e.img_key}:{}),...(S.exSsOk===true?{superset:e.superset||null}:{})}))));}
      await load("plans");
      const pid=n=>{const pl=(S.plans[p]||[]).find(x=>norm(x.name)===norm(n||""));return pl?pl.id:null;};
      const haveS=new Set(mySets().map(s=>setSig(s.date,s.name,s.no,s.kg,s.reps)));
      const SS=(j.series||[]).filter(s=>!haveS.has(setSig(s.date,s.ex_name,s.set_no,s.kg,s.reps))).map(s=>({person:p,date:s.date,plan_id:pid(s.plan_name),ex_key:s.ex_key||null,ex_name:s.ex_name,set_no:s.set_no||1,reps:s.reps||0,kg:s.kg||0,created_at:s.created_at||noonISO(s.date)}));
      await chunked("workout_sets",SS);
      const haveE=new Set(mySess().map(s=>s.date+"|"+s.start));
      const SE=(j.sessoes||[]).filter(s=>!haveE.has(s.date+"|"+s.started_at)).map(s=>({person:p,date:s.date,plan_id:pid(s.plan_name),plan_name:s.plan_name||"",started_at:s.started_at,ended_at:s.ended_at||s.started_at}));
      await chunked("workout_sessions",SE);
      let GG=[];
      if(S.fin.ok&&(j.gastos||[]).length){const haveG=new Set(visExp().map(e=>e.date+"|"+norm(e.desc)+"|"+e.amount.toFixed(2)));
        const cid=n=>{const c=S.fin.cats.find(x=>norm(x.name)===norm(n||""));return c?c.id:null;};
        GG=j.gastos.filter(g=>g.date&&g.amount>0&&!haveG.has(g.date+"|"+norm(g.description||"")+"|"+Number(g.amount).toFixed(2))).map(g=>{const casal=g.scope==="casal",outro=g.scope==="outro",pb=g.paid_by==="a"||g.paid_by==="b"?g.paid_by:p;
          return{date:g.date,description:g.description||"Gasto",amount:g.amount,category_id:cid(g.category),paid_by:outro?p:pb,scope:casal?"casal":outro?otherOf(p):p,share_a:casal&&g.share_a!=null?g.share_a:null};});
        await chunked("fin_expenses",GG);}
      await load("people","weights","log","sets","sessions","fin");
      S.bk=null;bkMsg("Pronto: "+L.length+" refeições, "+SS.length+" séries, "+SE.length+" sessões e "+GG.length+" gastos novos foram adicionados.");
    }catch(e){console.error(e);bkMsg("Não consegui restaurar. Se você atualizou o app, rode o script do banco de dados de novo e tente outra vez.");}},
  async imgo(){
    const c=S.bk&&S.bk.csv;if(!c)return;const p=S.me||S.sel,PV=$(S.bk.prev||"#im-prev");PV.innerHTML=`<p class="muted small">Importando…</p>`;
    try{
      if(c.kind==="plano"||c.kind==="dieta"){const m=c.kind==="plano"?await importPlans(c,p):await importDiet(c,p);S.bk=null;PV.innerHTML=`<p class="good">${esc(m)}</p>`;toast(m,5000);return;}
      if(c.kind==="peso"){await chunked("weights",c.weights.map(w=>({person:p,date:w.date,kg:w.kg})),{onConflict:oc("person,date")});await load("weights");S.bk=null;PV.innerHTML=`<p class="good">${c.weights.length} pesos importados.</p>`;return;}
      const minD=c.sets.map(s=>s.date).sort()[0];await ensureFrom(minD);
      const haveS=new Set(mySets().map(s=>setSig(s.date,s.name,s.no,s.kg,s.reps)));
      const fresh=c.sets.filter(s=>!haveS.has(setSig(s.date,s.name,s.no,s.kg,s.reps)));
      const sessMap=new Map();c.sets.forEach(s=>{const k=s.date+"|"+s.wk;const o=sessMap.get(k)||{date:s.date,wk:s.wk,dur:0};o.dur=Math.max(o.dur,s.dur||0);sessMap.set(k,o);});
      const haveE=new Set(mySess().map(s=>s.date+"|"+norm(s.planName)));
      const sessIns=[...sessMap.values()].filter(x=>(x.wk||x.dur)&&!haveE.has(x.date+"|"+norm(x.wk))).map(x=>{const st=noonISO(x.date);return{person:p,date:x.date,plan_id:null,plan_name:x.wk||"Treino importado",started_at:st,ended_at:new Date(new Date(st).getTime()+Math.round(x.dur*60000)).toISOString()};});
      const ord={};
      await chunked("workout_sets",fresh.map(s=>{ord[s.date]=(ord[s.date]||0)+1;return{person:p,date:s.date,plan_id:null,ex_key:s.key,ex_name:s.name,set_no:s.no,reps:s.reps,kg:s.kg,created_at:noonISO(s.date,ord[s.date])};}));
      await chunked("workout_sessions",sessIns);
      await load("sets","sessions");S.bk=null;
      PV.innerHTML=`<p class="good">Pronto: ${fresh.length} séries novas e ${sessIns.length} sessões importadas. ${c.sets.length-fresh.length?(c.sets.length-fresh.length)+" já existiam e foram ignoradas. ":""}Veja em Treino, Histórico.</p>`;
    }catch(e){console.error(e);PV.innerHTML=`<p class="late">Não consegui importar.${c.kind==="dieta"&&!S.dietOk?" Rode o arquivo dieta_padrao.sql no Supabase primeiro.":" Confira a internet. Se você atualizou o app, rode o script do banco de dados de novo e tente outra vez."}</p>`;}},
  rccopy(){
    const txt=`Quero receitas novas para o meu app de dieta. Responda SOMENTE com uma lista JSON, sem texto antes ou depois. Cada receita deve ter exatamente estes campos: {"name":"nome","tipo":"doce" ou "salgado","tempo":minutos,"porcoes":número,"kcal":por porção,"prot":gramas de proteína por porção,"carb":gramas de carboidrato por porção,"fat":gramas de gordura por porção,"custo":1 (bem barata), 2 (barata) ou 3 (um pouco mais cara),"ing":[{"n":"ingrediente","q":"quantidade em gramas ou ml"}],"steps":["passo 1","passo 2"]}. Regras: baratas, rápidas, com ingredientes comuns no Brasil, preparo no fogão, forno ou micro-ondas, quantidades em gramas, sem amendoim, abobrinha, berinjela, chuchu, jiló, couve-flor e grão-de-bico. Quero receitas para emagrecer (boa proteína, poucas calorias). Quantidade de receitas: 8.`;
    try{navigator.clipboard.writeText(txt).then(()=>toast("Pedido copiado. Cole na conversa com o Claude."),()=>{$("#rc-json").value=txt;toast("Copie o texto do campo.");});}catch(e){$("#rc-json").value=txt;toast("Copie o texto do campo.");}},
  rcclear(){$("#rc-json").value="";$("#rc-msg").textContent="";},
  async rcimport(){
    const msg=$("#rc-msg");let t=$("#rc-json").value.trim().replace(/^```(?:json)?/i,"").replace(/```$/,"").trim();
    if(!t){msg.textContent="Cole a lista de receitas no campo acima.";return;}
    let arr;try{arr=JSON.parse(t);if(!Array.isArray(arr))arr=arr.receitas||arr.recipes||[arr];}catch(e){msg.textContent="Não entendi o formato. Cole exatamente o que o Claude devolveu, começando em [ e terminando em ].";return;}
    const out=[];arr.forEach((r,i)=>{
      const name=String(r.name||r.nome||"").trim(),kcal=Math.round(pn(r.kcal)||0);
      const ing=(r.ing||r.ingredientes||[]).map(x=>typeof x==="string"?{n:x,q:""}:{n:String(x.n||x.nome||""),q:String(x.q||x.quantidade||"")}).filter(x=>x.n);
      const steps=(r.steps||r.passos||[]).map(String).filter(Boolean);
      if(!name||!kcal||!ing.length||!steps.length)return;
      out.push({id:"r"+Date.now().toString(36)+i,person:S.sel,data:{name,tipo:/doce/i.test(r.tipo||"")?"doce":"salgado",tempo:Math.round(pn(r.tempo)||20),porcoes:Math.max(1,Math.round(pn(r.porcoes)||1)),kcal,prot:Math.round(pn(r.prot||r.proteina)||0),carb:Math.round(pn(r.carb||r.carboidrato)||0),fat:Math.round(pn(r.fat||r.gordura)||0),custo:Math.min(3,Math.max(1,Math.round(pn(r.custo)||2))),ing,steps}});});
    if(!out.length){msg.textContent="Nenhuma receita válida. Cada uma precisa de nome, kcal, ingredientes e passos.";return;}
    try{await q(S.sb.from("recipes_custom").insert(out));await load("custom");$("#rc-json").value="";msg.textContent=out.length+" receita"+(out.length>1?"s":"")+" importada"+(out.length>1?"s":"")+". Veja em Dieta, Receitas.";}
    catch(e){console.error(e);msg.textContent="Não consegui salvar. Se você atualizou o app, rode o script do banco de dados de novo.";}}
});
document.addEventListener("change",async e=>{
  const f=e.target;if(f.id!=="bk-file"&&!(f.classList&&f.classList.contains("csvin")))return;const files=[...(f.files||[])],file=files[0];if(!file)return;
  if(f.dataset.auto){f.value="";try{f.blur();}catch(err){}await autoImport(files,f.dataset.auto);return;}
  let text;try{text=await readText(file);}catch(err){toast("Não consegui ler esse arquivo.");return;}f.value="";
  if(f.id==="bk-file"){
    try{const j=JSON.parse(text);if(j.app!=="dieta-a-dois")throw 0;S.bk={json:j};
      $("#bk-prev").innerHTML=`<p class="small">Arquivo de ${esc((j.pessoa&&j.pessoa.name)||"backup")}, ${esc(String(j.exportado||"").slice(0,10))}: <b>${(j.pesos||[]).length}</b> pesos, <b>${(j.refeicoes||[]).length}</b> refeições, <b>${(j.series||[]).length}</b> séries, <b>${(j.treinos||[]).length}</b> treinos.</p><button class="btn" type="button" data-act="bkrestore">Restaurar no espaço de ${esc(S.people[S.sel].name)}</button>`;}
    catch(err){S.bk=null;$("#bk-prev").innerHTML=`<p class="late">Esse arquivo não é um backup deste app.</p>`;}
  }else{
    const sel=f.dataset.prev||"#im-prev",PV=$(sel);
    document.querySelectorAll("#im-prev,#tr-prev,#dt-prev").forEach(x=>{if(x!==PV)x.innerHTML="";});
    let a;try{a=analyseCSV(text);}catch(err){console.error(err);a={err:"Não consegui ler esse arquivo como CSV."};}
    if(a.err){S.bk=null;PV.innerHTML=`<p class="late">${esc(a.err)}</p>`;return;}
    S.bk={csv:a,prev:sel};PV.innerHTML=csvPreview(a);
  }
});
