/* A Dois · Utilidades, dados fixos, estado, cálculos, carga dos dados e modo sem internet.
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
/* ---------- utilidades ---------- */
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad=n=>String(n).padStart(2,"0");
const todayStr=()=>{const d=new Date();return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());};
const nowHM=()=>{const d=new Date();return pad(d.getHours())+":"+pad(d.getMinutes());};
const dayNum=s=>{const [y,m,d]=s.split("-").map(Number);return Math.round(Date.UTC(y,m-1,d)/864e5);};
const dayStr=n=>{const d=new Date(n*864e5);return d.getUTCFullYear()+"-"+pad(d.getUTCMonth()+1)+"-"+pad(d.getUTCDate());};
const fmtDM=s=>{const p=s.split("-");return p[2]+"/"+p[1];};
const info=t=>`<details class="info"><summary aria-label="Mais informações">ⓘ</summary><p class="muted small">${t}</p></details>`;
const f1=n=>(Math.round(n*10)/10).toFixed(1).replace(".",",");
const num=v=>{const n=parseFloat(String(v).replace(",","."));return isFinite(n)&&n>0?n:null;};
const norm=s=>String(s).normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().trim();
const slug=s=>norm(s).replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60)||"item";
const toMin=t=>(+t.slice(0,2))*60+(+t.slice(3,5));
const diffMin=(a,b)=>toMin(a)-toMin(b);
function diffTxt(d){if(d===0)return "na hora";const a=Math.abs(d),t=a>=60?Math.floor(a/60)+" h"+(a%60?" "+a%60+" min":""):a+" min";return (d>0?"+":"−")+t;}

/* ---------- dados fixos ---------- */
const CATS=["Proteínas","Laticínios","Grãos e massas","Verduras e legumes","Frutas","Outros"];
const DEFAULT_AVOID=["amendoim","abobrinha","berinjela","chuchu","jiló","couve-flor","grão-de-bico"];
const ALERGIA="Conferir o rótulo: pode conter amendoim";
const DEFAULT_SHOP=[
 ["Ovos","60 un (5 dúzias)","Proteínas"],["Sobrecoxa de frango","3 kg","Proteínas"],["Carne moída","1 kg","Proteínas"],
 ["Sardinha em lata","8 latas (125 g)","Proteínas"],["Fígado ou moela","500 g","Proteínas"],
 ["Arroz","2 kg","Grãos e massas"],["Feijão","1 kg","Grãos e massas"],["Macarrão","1 kg","Grãos e massas"],
 ["Aveia em flocos","400 g","Grãos e massas",ALERGIA],["Pão francês","28 un (1,4 kg)","Grãos e massas",ALERGIA],
 ["Cenoura","2 kg","Verduras e legumes"],["Tomate","2 kg","Verduras e legumes"],["Repolho","2 un (~2 kg)","Verduras e legumes"],
 ["Couve","4 maços","Verduras e legumes"],["Batata ou mandioca","2 kg","Verduras e legumes"],["Cebola","1 kg","Verduras e legumes"],
 ["Alho","2 cabeças","Verduras e legumes"],["Frutas da estação (maçã, laranja, mamão)","4 kg","Frutas"],
 ["Óleo","1 un (900 ml)","Outros"],["Sal e temperos","a gosto","Outros"]
];
const I=(n,q,c)=>({n,q,cat:c});
const P="Proteínas",G="Grãos e massas",V="Verduras e legumes",F="Frutas",O="Outros",L="Laticínios";
const RECIPES=[
 {id:"brownie-aveia",tipo:"doce",name:"Brownie de aveia e cacau",tempo:35,porcoes:6,kcal:125,prot:6,custo:1,
  ing:[I("Ovos","150 g (3 un)",P),I("Aveia em flocos","80 g",G),I("Cacau em pó","20 g",O),I("Açúcar","40 g",O),I("Leite","100 ml",L),I("Fermento em pó","5 g",O)],
  steps:["Bata tudo no liquidificador até virar uma massa lisa.","Despeje em uma forma pequena untada.","Asse a 180 °C por cerca de 25 minutos e corte em 6 pedaços. "+ALERGIA+"."]},
 {id:"bolo-caneca-cacau",tipo:"doce",name:"Bolo de caneca de chocolate",tempo:5,porcoes:1,kcal:230,prot:12,custo:1,
  ing:[I("Ovos","50 g (1 un)",P),I("Aveia em flocos","20 g",G),I("Cacau em pó","8 g",O),I("Açúcar","10 g",O),I("Leite","50 ml",L)],
  steps:["Misture tudo em uma caneca grande.","Leve ao micro-ondas por 1 min 30 s a 2 min.","Espere amornar antes de comer. "+ALERGIA+"."]},
 {id:"mousse-mamao-cacau",tipo:"doce",name:"Mousse de mamão com cacau",tempo:10,porcoes:1,kcal:145,prot:6,custo:2,
  ing:[I("Mamão","150 g",F),I("Iogurte natural","100 g",L),I("Cacau em pó","8 g",O)],
  steps:["Bata o mamão com o cacau até ficar cremoso.","Misture ao iogurte e leve à geladeira por 30 minutos."]},
 {id:"arroz-doce",tipo:"doce",name:"Arroz doce cremoso",tempo:15,porcoes:1,kcal:210,prot:6,custo:1,
  ing:[I("Arroz","80 g cozido",G),I("Leite","150 ml",L),I("Açúcar","8 g",O),I("Canela","a gosto",O)],
  steps:["Cozinhe o arroz com o leite e o açúcar em fogo baixo, mexendo, por cerca de 10 minutos.","Finalize com canela e sirva morno ou gelado."]},
 {id:"maca-assada",tipo:"doce",name:"Maçã assada com canela e aveia",tempo:20,porcoes:1,kcal:155,prot:3,custo:1,
  ing:[I("Maçã","150 g",F),I("Aveia em flocos","15 g",G),I("Açúcar","5 g",O),I("Canela","a gosto",O)],
  steps:["Corte a maçã ao meio e tire o miolo.","Recheie com aveia, açúcar e canela.","Asse a 180 °C por 20 minutos, ou 4 minutos no micro-ondas. "+ALERGIA+"."]},
 {id:"bolo-laranja",tipo:"doce",name:"Bolo de laranja de liquidificador",tempo:45,porcoes:12,kcal:130,prot:3,custo:1,
  ing:[I("Ovos","150 g (3 un)",P),I("Laranja","1 un, com casca bem lavada",F),I("Óleo","30 ml",O),I("Açúcar","100 g",O),I("Farinha de trigo","180 g",G),I("Fermento em pó","10 g",O)],
  steps:["Bata no liquidificador os ovos, a laranja sem sementes, o óleo e o açúcar.","Misture à farinha e ao fermento, sem bater demais.","Asse a 180 °C por cerca de 35 minutos e corte em 12 fatias. "+ALERGIA+"."]},
 {id:"pizza-pao",tipo:"salgado",name:"Pizza de pão francês no forno",tempo:15,porcoes:1,kcal:285,prot:13,custo:2,
  ing:[I("Pão francês","1 un (50 g)",G),I("Molho de tomate","40 g",O),I("Mussarela","40 g",L),I("Orégano","a gosto",O)],
  steps:["Abra o pão ao meio e espalhe o molho.","Cubra com a mussarela e o orégano.","Leve ao forno a 200 °C por 8 a 10 minutos. "+ALERGIA+"."]},
 {id:"pizza-frigideira",tipo:"salgado",name:"Pizza de frigideira com massa de iogurte",tempo:25,porcoes:1,kcal:420,prot:18,custo:2,
  ing:[I("Farinha de trigo","60 g",G),I("Iogurte natural","60 g",L),I("Fermento em pó","3 g",O),I("Molho de tomate","40 g",O),I("Mussarela","40 g",L),I("Cebola","20 g",V),I("Óleo","3 g",O)],
  steps:["Misture a farinha, o iogurte, o fermento e uma pitada de sal até soltar das mãos.","Abra um disco fino e doure dos dois lados em frigideira untada.","Cubra com molho, queijo e cebola e tampe até derreter."]},
 {id:"hamburguer-caseiro",tipo:"salgado",name:"Hambúrguer caseiro no pão",tempo:20,porcoes:1,kcal:370,prot:31,custo:2,
  ing:[I("Carne moída","100 g",P),I("Pão francês","1 un (50 g)",G),I("Tomate","30 g",V),I("Alface","10 g",V),I("Cebola","10 g",V)],
  steps:["Tempere a carne com sal, alho e cebola ralada e modele o hambúrguer.","Grelhe 4 minutos de cada lado.","Monte no pão com tomate e alface. "+ALERGIA+"."]},
 {id:"escondidinho",tipo:"salgado",name:"Escondidinho de mandioca com carne",tempo:40,porcoes:1,kcal:470,prot:32,custo:2,
  ing:[I("Batata ou mandioca","150 g cozida",V),I("Carne moída","100 g",P),I("Cebola","30 g",V),I("Mussarela","20 g",L)],
  steps:["Amasse a mandioca cozida até virar purê.","Refogue a carne com a cebola.","Monte em camadas: carne, purê e queijo, e gratine por 10 minutos."]},
 {id:"panqueca-frango",tipo:"salgado",name:"Panqueca de frango",tempo:30,porcoes:1,kcal:390,prot:31,custo:2,
  ing:[I("Ovos","50 g (1 un)",P),I("Farinha de trigo","30 g",G),I("Leite","60 ml",L),I("Sobrecoxa de frango","80 g cozido e desfiado",P),I("Tomate","40 g",V),I("Cebola","20 g",V),I("Óleo","3 g",O)],
  steps:["Bata o ovo, a farinha e o leite e doure uma massa fina em frigideira untada.","Refogue o frango com tomate e cebola.","Recheie, enrole e sirva. "+ALERGIA+"."]},
 {id:"nuggets-assados",tipo:"salgado",name:"Nuggets de frango assados",tempo:25,porcoes:1,kcal:340,prot:35,custo:2,
  ing:[I("Sobrecoxa de frango","120 g cozido e desfiado",P),I("Ovos","25 g (½ un)",P),I("Aveia em flocos","25 g",G)],
  steps:["Misture o frango, o ovo, a aveia e sal.","Modele cerca de 6 nuggets.","Asse a 200 °C por 15 minutos, virando na metade. "+ALERGIA+"."]},
 {id:"yakisoba",tipo:"salgado",name:"Yakisoba simples",tempo:25,porcoes:1,kcal:480,prot:31,custo:2,
  ing:[I("Macarrão","150 g cozido",G),I("Sobrecoxa de frango","80 g cozido e desfiado",P),I("Repolho","80 g",V),I("Cenoura","50 g",V),I("Cebola","30 g",V),I("Shoyu","15 ml",O),I("Óleo","5 g",O)],
  steps:["Refogue a cebola, a cenoura em tiras e o repolho em fogo alto.","Junte o frango, o macarrão e o shoyu.","Misture por 2 minutos e sirva."]},
 {id:"tapioca-frango",tipo:"salgado",name:"Tapioca de frango com queijo",tempo:10,porcoes:1,kcal:310,prot:20,custo:2,
  ing:[I("Goma de tapioca","40 g",G),I("Sobrecoxa de frango","60 g cozido e desfiado",P),I("Mussarela","20 g",L),I("Tomate","20 g",V)],
  steps:["Espalhe a goma em frigideira quente até formar a massa.","Recheie com frango, queijo e tomate e dobre.","Deixe o queijo derreter e sirva."]}
];



/* versão do app: mostrada em Ajustes › Este celular. Ao publicar, aumente aqui e no CACHE do sw.js (um teste confere). */
const APP_VERSION=65;

/* ---------- estado ---------- */
const S={sb:null,me:null,couple:null,multi:false,members:0,signup:false,sel:"a",tab:"hoje",filter:"faltam",rtype:"todas",both:false,confirmWeek:false,dot:false,day:todayStr(),
  people:{a:{name:"Ela",height:null,goal:null,kcal:null,protein:null,avoid:[],topic:""},b:{name:"Ele",height:null,goal:null,kcal:null,protein:null,avoid:[],topic:""}},
  weights:[],meals:{a:[],b:[]},log:[],logAll:[],shop:{},prices:[],dayTypes:{a:[],b:[]},mealTimes:{},week:{a:{},b:{}},over:{a:{},b:{}},plans:{a:[],b:[]},wsched:{a:[],b:[]},sets:[],sessions:[],custom:[],diet:{a:[],b:[]},dietOk:true,dietSig:"",dmSig:"",subs:{dieta:"refeicoes",treino:"planos",fin:"fgastos",mais:"agenda"},fin:{ok:true,month:todayStr().slice(0,7),income:[],cats:[],exp:[],setl:[],bills:[],pays:[],goals:[],moves:[],inbox:[],rules:[],capOk:false,inboxId:null},hist:{y:+todayStr().slice(0,4),m:+todayStr().slice(5,7)-1,open:null},st:{per:"semana",off:0,metric:"volume"},exv:null,histFrom:dayStr(dayNum(todayStr())-120),cal:{y:+todayStr().slice(0,4),m:+todayStr().slice(5,7)-1,sel:todayStr()},tr:{plan:null,mode:"view",edit:false,pick:false,built:false,q:"",g:"Todos"},draft:{},sigs:{},mtType:null,sub:"peso",rest:null,confirmDel:null,delIds:[],dirtyMeals:false,mealSig:"",slotSig:"",installEvt:null};
try{const v=JSON.parse(localStorage.getItem("dad-ui")||"null");if(v){if(["hoje","refeicoes","receitas","compras","planos","historico","sttreinos","peso","nos","agenda","ajustes","backup","dieta","fgastos","forc","fcontas","fmetas"].includes(v.tab))S.tab=v.tab;if(v.both===true)S.both=true;if(S.tab==="ajustes"&&typeof v.aj==="string")S.aj=v.aj;}
  const me=localStorage.getItem("dad-me");if(me==="a"||me==="b"){S.me=me;S.sel=me;}}catch(e){}
const store=()=>{try{localStorage.setItem("dad-ui",JSON.stringify({tab:S.tab,both:S.both,aj:S.aj||null}));if(S.me)localStorage.setItem("dad-me",S.me);if(S.couple)localStorage.setItem("dad-couple",S.couple.id);}catch(e){}};
/* com vários casais, as chaves únicas incluem o casal */
const oc=c=>S.multi?"couple_id,"+c:c;

/* ---------- cálculos ---------- */
function pw(p){return S.weights.filter(w=>w.person===p).sort((x,y)=>x.date<y.date?-1:x.date>y.date?1:0);}
function stats(p){
  const arr=pw(p),per=S.people[p];if(!arr.length)return{n:0,per};
  const first=arr[0],last=arr[arr.length-1],lastD=dayNum(last.date);
  const win=arr.filter(w=>lastD-dayNum(w.date)<=21),a0=win[0],span=lastD-dayNum(a0.date);
  const rate=span>=7?(a0.kg-last.kg)/span*7:null;
  const bmi=per.height?last.kg/Math.pow(per.height/100,2):null;
  const goal=per.goal,tot=goal?first.kg-goal:null;
  const pct=tot&&tot>0?Math.max(0,Math.min(100,(first.kg-last.kg)/tot*100)):null;
  return{n:arr.length,per,first,last,lost:first.kg-last.kg,rate,bmi,goal,pct,toGoal:goal?last.kg-goal:null};
}
function coach(p){
  const s=stats(p),name=S.people[p].name;
  if(!s.n)return{tone:"",text:"Registre o primeiro peso de "+name+" para começar o acompanhamento."};
  if(s.rate==null)return{tone:"",text:"Registre o peso por pelo menos uma semana para eu avaliar o ritmo de "+name+"."};
  const r=s.rate;let proj="";
  if(s.goal&&s.toGoal>0&&r>0.05){const wk=s.toGoal/r;proj=" Nesse ritmo a meta chega por volta de "+new Date(Date.now()+wk*7*864e5).toLocaleDateString("pt-BR",{month:"long",year:"numeric"})+".";}
  if(r>1.2)return{tone:"warn",text:"Ritmo de "+f1(r)+" kg por semana, acima do ideal. Mantenha as calorias e a proteína e não corte mais."+proj};
  if(r>=0.3)return{tone:"ok",text:"Ritmo de "+f1(r)+" kg por semana, dentro do esperado. Mantenha o plano."+proj};
  const k=S.people[p].kcal,nk=k?Math.max(1200,k-100):null;
  if(r>0)return{tone:"warn",text:"Ritmo lento, "+f1(r)+" kg por semana. Antes de cortar comida, pese as porções por uma semana. Se continuar assim, tire cerca de 100 kcal por dia (meio pão francês e um pouco de arroz) ou some uma caminhada de 30 minutos.",apply:nk&&nk<k?nk:null};
  return{tone:"bad",text:"O peso está parado ou subindo. Revise porções, bebidas e beliscos por uma semana, pesando tudo, antes de reduzir mais. Não fique abaixo de 1.200 kcal por dia.",apply:nk&&nk<k?nk:null};
}
function totals(p){const e=S.log.filter(x=>x.person===p).sort((x,y)=>x.at<y.at?-1:x.at>y.at?1:0);return{kcal:e.reduce((a,x)=>a+x.kcal,0),prot:e.reduce((a,x)=>a+x.prot,0),carb:e.reduce((a,x)=>a+(x.carb||0),0),fat:e.reduce((a,x)=>a+(x.fat||0),0),e};}
function effAvoid(){return S.both?S.people.a.avoid.concat(S.people.b.avoid):S.people[S.sel].avoid;}
function visibleRecipes(list){const av=effAvoid().map(norm).filter(Boolean);return list.filter(r=>{const t=norm(r.name+" "+r.ing.map(i=>i.n).join(" "));return !av.some(a=>t.includes(a));});}

/* ---------- dados ---------- */
function banner(t){const b=$("#banner");b.textContent=t||"";b.hidden=!t;}
/* toque leve ao concluir algo (refeição, série, item de compra); silencioso onde não há suporte */
function buzz(){try{if(navigator.vibrate)navigator.vibrate(12);}catch(e){}}
let tt;function toast(t,ms){const el=$("#toast");el.textContent=t;el.hidden=false;clearTimeout(tt);tt=setTimeout(()=>{el.hidden=true;},ms||3200);}
async function q(p){const r=await p;if(r.error)throw r.error;return r.data;}
const mapPerson=r=>({name:r.name,height:r.height_cm==null?null:Number(r.height_cm),goal:r.goal_kg==null?null:Number(r.goal_kg),kcal:r.kcal,protein:r.protein,carbs:r.carbs==null?null:r.carbs,fat:r.fat==null?null:r.fat,avoid:Array.isArray(r.avoid)?r.avoid:[],topic:r.ntfy_topic||"",calc:r.calc&&typeof r.calc==="object"?r.calc:null});
async function qAll(mk){let out=[],from=0;for(;;){const r=await q(mk().range(from,from+999));out=out.concat(r||[]);if(!r||r.length<1000)break;from+=1000;}return out;}
const LOAD={
  async people(){const rows=await q(S.sb.from("people").select("*"));S.calcOk=rows.some(r=>"calc" in r);rows.forEach(r=>{if(r.id==="a"||r.id==="b")S.people[r.id]=mapPerson(r);});},
  /* alimentos do casal: sem a tabela (script ainda não rodado), continuam só no celular */
  async foods(){try{S.foods=(await q(S.sb.from("foods_custom").select("*").order("name"))).map(r=>[r.name,Number(r.kcal),Number(r.protein)||0,Number(r.carbs)||0,Number(r.fat)||0,"Meus alimentos",100,r.liquid?1:0,r.id,r.barcode||null]);S.foodsOk=true;}
    catch(e){if(!finMissing(e))throw e;S.foodsOk=false;S.foods=[];}},
  async weights(){S.weights=(await q(S.sb.from("weights").select("*").order("date"))).map(r=>({person:r.person,date:r.date,kg:Number(r.kg)}));},
  async meals(){const m={a:[],b:[]};(await q(S.sb.from("meals").select("*").order("position"))).forEach(r=>{if(m[r.person])m[r.person].push({id:r.id,name:r.name,time:String(r.default_time).slice(0,5),remind:r.remind});});S.meals=m;},
  async log(){S.day=todayStr();S.logAll=(await qAll(()=>S.sb.from("meal_log").select("*").gte("date",S.histFrom).order("date").order("id"))).map(r=>({id:r.id,person:r.person,date:r.date,slot_id:r.slot_id,name:r.name,kcal:Number(r.kcal),prot:Number(r.protein),carb:Number(r.carbs)||0,fat:Number(r.fat)||0,at:String(r.eaten_at).slice(0,5)}));S.log=S.logAll.filter(x=>x.date===S.day);},
  /* preço: sem a coluna (compras_preco.sql ainda não rodado), fica só no celular */
  async shopping(){const s={},rows=await q(S.sb.from("shopping").select("*"));if(rows.length)S.shopPriceOk=rows.some(r=>"price" in r);
    /* quantidade e código de barras: sem as colunas (compras_quantidade.sql), também ficam só no celular. Lista vazia: pergunta ao banco */
    if(rows.length)S.shopUnitsOk=rows.some(r=>"units" in r);
    else if(S.shopUnitsOk!==true)S.shopUnitsOk=!(await S.sb.from("shopping").select("units").limit(1)).error;
    const lp=S.shopPriceOk===false?localPrices():{},lu=S.shopUnitsOk?{}:localPrices("units");
    rows.forEach(r=>{s[r.id]={...shopRow(r),price:r.price!=null?Number(r.price):lp[r.id]!=null?lp[r.id]:null,units:r.units!=null?Number(r.units):lu[r.id]!=null?lu[r.id]:null};});S.shop=s;},
  /* histórico de preços dos últimos 2 anos (precos.js) */
  async prices(){try{S.prices=(await qAll(()=>S.sb.from("shop_prices").select("*").gte("date",dayStr(dayNum(todayStr())-730)).order("date").order("item"))).map(r=>({item:r.item,name:r.name,price:Number(r.price),date:r.date,person:r.person||null}));S.pricesOk=true;}
    catch(e){if(!finMissing(e))throw e;S.pricesOk=false;S.prices=localHist();}},
  async dayTypes(){const m={a:[],b:[]};(await q(S.sb.from("day_types").select("*").order("position"))).forEach(r=>{if(m[r.person])m[r.person].push({id:r.id,name:r.name});});S.dayTypes=m;},
  async mealTimes(){const m={};(await q(S.sb.from("meal_times").select("*"))).forEach(r=>{(m[r.day_type_id]=m[r.day_type_id]||{})[r.meal_id]=String(r.time).slice(0,5);});S.mealTimes=m;},
  async week(){const w={a:{},b:{}};(await q(S.sb.from("week_plan").select("*"))).forEach(r=>{if(w[r.person])w[r.person][r.dow]=r.day_type_id;});S.week=w;},
  async over(){const o={a:{},b:{}};(await q(S.sb.from("day_overrides").select("*").gte("date",S.histFrom))).forEach(r=>{if(o[r.person])o[r.person][r.date]=r.day_type_id;});S.over=o;},
  async plans(){const m={a:[],b:[]};const [ps,es]=await trFresh(()=>Promise.all([q(S.sb.from("workout_plans").select("*").order("position")),q(S.sb.from("plan_exercises").select("*").order("position"))]));if(es.length){S.exImgOk=es.some(r=>"img_key" in r);S.exSsOk=es.some(r=>"superset" in r);}
    ps.forEach(r=>{if(m[r.person])m[r.person].push({id:r.id,name:r.name,exs:[]});});
    es.forEach(e=>{for(const p of ["a","b"]){const pl=m[p].find(x=>x.id===e.plan_id);if(pl){pl.exs.push({id:e.id,pos:e.position,key:e.ex_key,name:e.ex_name,sets:e.sets,reps:e.reps,rest:e.rest_s,img:e.img_key||null,ss:e.superset||null});break;}}});S.plans=m;applyPending();ssMigrate();cacheExImgs();},
  async wsched(){const m={a:[],b:[]};(await trFresh(()=>q(S.sb.from("workout_schedule").select("*")))).forEach(r=>{if(m[r.person])m[r.person].push({id:r.id,dow:r.dow,time:String(r.time).slice(0,5),plan:r.plan_id,remind:r.remind});});S.wsched=m;applyPending();},
  async sets(){S.sets=(await trFresh(()=>qAll(()=>S.sb.from("workout_sets").select("*").gte("date",S.histFrom).order("date").order("created_at").order("id")))).map(r=>({id:r.id,person:r.person,date:r.date,plan:r.plan_id,key:r.ex_key,name:r.ex_name,no:r.set_no,reps:r.reps,kg:Number(r.kg),at:r.created_at}));applyPending();},
  async sessions(){S.sessions=(await trFresh(()=>qAll(()=>S.sb.from("workout_sessions").select("*").gte("date",S.histFrom).order("started_at").order("id")))).map(r=>({id:r.id,person:r.person,date:r.date,plan:r.plan_id,planName:r.plan_name||"",start:r.started_at,end:r.ended_at}));applyPending();},
  async fin(){await finLoad();},
  async diet(){try{const m={a:[],b:[]};(await q(S.sb.from("diet_plan").select("*").order("position").order("id"))).forEach(x=>{if(m[x.person])m[x.person].push({id:x.id,meal:x.meal,food:x.food,qty:x.qty||"",kcal:Number(x.kcal)||0,prot:Number(x.protein)||0,carb:Number(x.carbs)||0,fat:Number(x.fat)||0,pos:x.position});});S.diet=m;S.dietOk=true;}catch(e){if(isNetErr(e))throw e;console.warn("diet_plan",e);S.diet={a:[],b:[]};S.dietOk=false;}},
  async custom(){S.custom=(await q(S.sb.from("recipes_custom").select("*").order("created_at"))).map(r=>({...(r.data||{}),id:"c-"+r.id,cid:r.id,custom:true,by:r.person}));}
};
const ALL=["people","weights","meals","dayTypes","mealTimes","week","over","log","plans","wsched","sets","sessions","custom","shopping","prices","fin","diet","foods"];
async function load(...names){let ok=true;
  /* offHits muda quando uma leitura saiu da cópia do celular (offline.js). Espera todas: uma que falha não esconde as outras */
  const h=offHits,bad=(await Promise.allSettled(names.map(async n=>LOAD[n]()))).filter(r=>r.status==="rejected").map(r=>r.reason);
  const e=bad.find(x=>!isNetErr(x))||bad[0];
  if(!e&&h===offHits){S.offline=false;netWait=30000;banner("");}
  else{if(e){ok=false;console.error(e);}
    if(!e||isNetErr(e)){S.offline=true;offlineBanner();netRetry();}
    else banner("Não consegui carregar os dados. Confira a internet. Se você acabou de atualizar o app, rode o script do banco de dados de novo (guia, parte de atualização).");}
  applyPending();sched();return ok;}
/* o celular acha que tem rede, mas o banco não respondeu: tenta de novo sozinho, cada vez mais espaçado */
let netWait=30000,netT=null;
function netRetry(){clearTimeout(netT);if(!navigator.onLine)return;netT=setTimeout(()=>{if(S.offline&&!document.hidden&&!$("#app").hidden)refreshAll();},netWait);netWait=Math.min(netWait*2,300000);}
let busyBtn=null;
/* o botão tocado fica "ocupado" enquanto salva: evita salvar duas vezes */
const armBusy=b=>{busyBtn=b||null;setTimeout(()=>{if(busyBtn===b)busyBtn=null;},0);};
document.addEventListener("submit",e=>armBusy(e.submitter||e.target.querySelector('[type=submit]')),true);
document.addEventListener("click",e=>{const b=e.target.closest("button.btn");if(b&&b.type!=="submit")armBusy(b);},true);
async function mut(promise,loaders,okMsg){
  const bb=busyBtn;busyBtn=null;if(bb){bb.disabled=true;bb.setAttribute("aria-busy","true");}
  try{return await mutRun(promise,loaders,okMsg);}finally{if(bb){bb.disabled=false;bb.removeAttribute("aria-busy");}}
}
async function mutRun(promise,loaders,okMsg){
  const n=offQueued;
  try{await q(promise);}catch(e){console.error(e);
    toast(saveErr(e));return false;}
  if(loaders&&loaders.length)await load(...loaders);if(okMsg){if(offQueued!==n)toast(okMsg+" "+SAVED_OFF,4500);else toast(okMsg);}return true;
}
/* recarga completa: guarda quando foi e de que dia, para não recarregar tudo à toa */
let lastFull=0,lastFullDay="";
async function refreshAll(){lastFull=Date.now();lastFullDay=todayStr();
  if(await load(...ALL)){S.hasData=true;if(S.offline){snapSave(true);return false;}snapSave();migrateLocal();offPrep();return true;}
  if(S.offline&&!S.hasData&&snapLoad()){S.hasData=true;offlineBanner();sched();}
  return false;}

/* ---------- sem internet: cópia local dos dados e fila de gravações ---------- */
const isNetErr=e=>!navigator.onLine||/failed to fetch|fetch failed|networkerror|network request|load failed|err_internet|timeout/i.test(String((e&&(e.message||e.details))||e||""));
const isAuthErr=e=>!!e&&(e.code==="PGRST301"||e.status===401||/JWT/i.test(e.message||""));
const saveErr=e=>e&&/SemEspaco/.test(e.name+e.message)?"O celular está sem espaço para guardar isto.":e&&e.code==="23505"?"Esse item já existe.":isAuthErr(e)?"Sessão expirada. Saia e entre de novo.":isNetErr(e)?"Sem internet: isto só pode ser salvo com conexão.":"Não consegui salvar. Confira a internet.";
/* cópia dos dados: o app abre com ela quando está sem internet */
const SNAP_KEYS=["people","weights","meals","logAll","shop","shopPriceOk","shopUnitsOk","prices","pricesOk","dayTypes","mealTimes","week","over","plans","exImgOk","exSsOk","wsched","sets","sessions","custom","diet","dietOk","fin","histFrom","foods","foodsOk","calcOk"];
const snapKey=()=>"dad-snap-"+(S.couple?S.couple.id:"single");
/* keep: os dados não vieram agora do banco, então mantém a hora da última carga */
function snapSave(keep){try{const o={t:keep&&S.snapAt||Date.now()};S.snapAt=o.t;SNAP_KEYS.forEach(k=>{o[k]=S[k];});
  ["weights","logAll","sets","sessions"].forEach(k=>{o[k]=o[k].filter(x=>!x.pend);});
  o.plans={};o.wsched={};["a","b"].forEach(p=>{o.plans[p]=S.plans[p].filter(x=>!x.pend).map(pl=>({...pl,exs:pl.exs.filter(x=>!x.pend)}));o.wsched[p]=S.wsched[p].filter(x=>!x.pend);});
  localStorage.setItem(snapKey(),JSON.stringify(o));}catch(e){console.warn("Não consegui guardar a cópia local",e);}}
function snapLoad(){try{const o=JSON.parse(localStorage.getItem(snapKey())||"null");if(!o||!o.t)return 0;
  const month=S.fin.month;SNAP_KEYS.forEach(k=>{if(o[k]!==undefined)S[k]=o[k];});S.fin.month=month;
  S.day=todayStr();S.log=S.logAll.filter(x=>x.date===S.day);S.snapAt=o.t;applyPending();return o.t;}catch(e){console.warn(e);return 0;}}
function offlineBanner(){
  if(!S.snapAt&&!S.hasData){banner("Sem internet. Conecte para carregar os dados.");return;}
  const t=S.snapAt?new Date(S.snapAt):null;
  banner("Sem internet"+(t?": mostrando os dados salvos em "+pad(t.getDate())+"/"+pad(t.getMonth()+1)+" às "+pad(t.getHours())+":"+pad(t.getMinutes()):"")+". O que você registrar será enviado quando a conexão voltar.");}
/* fila: {qid, table, op:"insert"|"upsert"|"update"|"delete", row, eq, conflict, ignore, loader, at} */
let OQ=[];try{OQ=JSON.parse(localStorage.getItem("dad-queue")||"[]");if(!Array.isArray(OQ))OQ=[];}catch(e){OQ=[];}
function oqSave(){let ok=true;try{localStorage.setItem("dad-queue",JSON.stringify(OQ));}catch(e){ok=false;console.error("fila",e);}renderNet();return ok;}
const SAVED_OFF="Sem internet: ficou salvo no celular e vai ser enviado quando a conexão voltar.";
/* envio direto ao banco, com prazo: OFF_RAW não deixa o pedido cair na cópia local (offline.js) */
async function oqSend(o){
  if(o.op==="insert"){ // uma refeição enviada sem a resposta voltar não entra duas vezes
    if(o.sent){const f=await offFound(o.table,[o.row],o.known);if(f)return f;}
    else{o.sent=true;o.known=offSame(o.table,[o.row]);if(OQ.includes(o))oqSave();}}
  return oqQuery(o);}
function oqQuery(o){return oqBuild(o).setHeader(OFF_RAW,"1");}
function oqBuild(o){let b=S.sb.from(o.table);
  if(o.op==="insert")return b.insert(o.row);
  if(o.op==="upsert")return b.upsert(o.row,{onConflict:oc(o.conflict),ignoreDuplicates:!!o.ignore});
  b=o.op==="delete"?b.delete():b.update(o.row);Object.keys(o.eq||{}).forEach(k=>{const v=o.eq[k];b=v===null?b.is(k,null):b.eq(k,v);});return b;}
/* grava; sem internet, guarda na fila e já mostra na tela. quiet: sem o aviso de "sem internet" (quem chama avisa) */
async function omut(o,okMsg,quiet){
  const bb=busyBtn;busyBtn=null;if(bb){bb.disabled=true;bb.setAttribute("aria-busy","true");}
  try{
    /* há mudanças na fila que esta pode usar (ex.: refeição criada sem internet): elas vão antes */
    if(!offDown()&&OQ.some(x=>x.gen))await Promise.race([flushQueue(),new Promise(r=>setTimeout(r,6000))]);
    offAliasIn(o);
    if(!offDown()&&!OQ.some(x=>x.gen)){let r;try{r=await withTimeout(oqSend(o),12000);}catch(e){r={error:e};}
      if(!r.error){await load(o.loader);if(okMsg)toast(okMsg);return true;}
      if(!isNetErr(r.error)){console.error(r.error);toast(saveErr(r.error));return false;}}
    o.qid=Date.now().toString(36)+Math.random().toString(36).slice(2,7);o.at=new Date().toISOString();
    /* a mesma marcação (ou o mesmo preço) de um item de compra, ou o mesmo peso do dia: só vale a última */
    if(o.table==="shopping"&&o.op==="update"&&o.eq.id!=null){const ks=Object.keys(o.row).sort().join();
      OQ=OQ.filter(x=>!(x.table==="shopping"&&x.op==="update"&&x.eq.id===o.eq.id&&Object.keys(x.row).sort().join()===ks));}
    if(o.table==="weights")OQ=OQ.filter(x=>!(x.table==="weights"&&!x.gen&&(x.row||x.eq).person===(o.row||o.eq).person&&(x.row||x.eq).date===(o.row||o.eq).date));
    OQ.push(o);oqSave();applyPending();sched();
    if(!quiet)toast((okMsg?okMsg+" ":"")+SAVED_OFF,4500);
    else if(okMsg)toast(okMsg);
    return true;
  }finally{if(bb){bb.disabled=false;bb.removeAttribute("aria-busy");}}
}
/* lista de compras: linha do banco → item da tela (só os campos que vieram) */
const SHOP_F=[["name","name"],["qty","qty"],["cat","cat"],["note","note"],["bought","bought"],["bought_by","by"],["bought_at","at"],["price","price"],["units","units"],["barcode","code"]];
function shopRow(r){const o={};SHOP_F.forEach(([k,v])=>{if(k in r)o[v]=(k==="price"||k==="units")&&r[k]!=null?Number(r[k]):r[k];});return o;}
/* item da tela → linha do banco (para desfazer uma remoção) */
function shopDbRow(id,it){const r={id,name:it.name,qty:it.qty||"",cat:it.cat||"Outros",note:it.note||"",bought:!!it.bought,bought_by:it.by||null,bought_at:it.at||null};
  if(S.shopPriceOk!==false)r.price=it.price==null?null:it.price;
  if(S.shopUnitsOk===true){r.units=it.units==null?null:it.units;r.barcode=it.code||null;}return r;}
/* aplica na lista uma gravação que ainda está na fila */
function shopApply(o){
  if(o.op==="delete"){if(o.eq.id!=null)delete S.shop[o.eq.id];return;}
  if(o.op==="upsert"||o.op==="insert"){const lu=S.shopUnitsOk===true?{}:localPrices("units");
    [].concat(o.row).forEach(r=>{if(o.ignore&&S.shop[r.id])return;S.shop[r.id]={price:null,units:lu[r.id]!=null?lu[r.id]:null,...(S.shop[r.id]||{}),...shopRow(r)};});return;}
  const want=shopRow(o.eq),set=shopRow(o.row);
  Object.entries(S.shop).forEach(([id,it])=>{if((o.eq.id==null||id===o.eq.id)&&Object.keys(want).every(k=>it[k]===want[k]))Object.assign(it,set);});}
/* preços (k="price") e quantidades (k="units") guardados só no celular (quando o banco ainda não tem a coluna) */
const priceKey=k=>"dad-shop-"+k+"-"+(S.couple?S.couple.id:"single");
function localPrices(k="price"){try{const o=JSON.parse(localStorage.getItem(priceKey(k))||"{}");return o&&typeof o==="object"?o:{};}catch(e){return{};}}
function localPriceSet(id,v,k="price"){try{const o=localPrices(k);if(v==null)delete o[id];else o[id]=v;localStorage.setItem(priceKey(k),JSON.stringify(o));}catch(e){}}
/* quantidade para a linha do banco; sem a coluna, guarda no celular e a linha vai sem ela */
function unitsCol(id,u){if(S.shopUnitsOk===true)return{units:u};localPriceSet(id,u,"units");if(S.shop[id])S.shop[id].units=u;return{};}
/* põe na tela o que ainda está na fila (cada recarga do servidor apagaria) */
function applyPending(){
  S.weights=S.weights.filter(x=>!x.pend);S.logAll=S.logAll.filter(x=>!x.pend);S.sets=S.sets.filter(x=>!x.pend);S.sessions=S.sessions.filter(x=>!x.pend);trStrip();
  for(const o of OQ){if(o.gen)continue; // já vêm somadas na leitura (offline.js)
    const r=o.row,id="tmp-"+o.qid;
    if(TRT[o.table])trApply(o);
    else if(o.table==="weights"){const k=r||o.eq;S.weights=S.weights.filter(w=>!(w.person===k.person&&w.date===k.date));if(r)S.weights.push({person:r.person,date:r.date,kg:Number(r.kg),pend:true});}
    else if(o.table==="meal_log")S.logAll.push({id,person:r.person,date:r.date,slot_id:r.slot_id==null||r.slot_id===""?null:isNaN(+r.slot_id)?r.slot_id:+r.slot_id,name:r.name,kcal:Number(r.kcal),prot:Number(r.protein)||0,carb:Number(r.carbs)||0,fat:Number(r.fat)||0,at:String(r.eaten_at).slice(0,5),pend:true});
    else if(o.table==="shopping")shopApply(o);
    else if(o.table==="shop_prices")S.prices=priceApply(S.prices,o);
  }
  S.log=S.logAll.filter(x=>x.date===S.day);
}
/* apagar ou corrigir algo que ainda não foi enviado: mexe só na fila */
function pendEdit(id,fn){id=String(id);if(!id.startsWith("tmp-"))return false;const i=OQ.findIndex(o=>o.qid===id.slice(4));
  if(i>=0){fn(OQ[i],i);oqSave();applyPending();sched();}return true;}
/* envia a fila, na ordem; para no primeiro erro de rede e tenta de novo daqui a pouco */
let flushing=false,flushP=Promise.resolve(),oqFail=false,oqTry=0,oqT=null;
function flushQueue(){
  if(flushing)return flushP;if(!OQ.length||!S.sb||!navigator.onLine)return Promise.resolve();
  flushing=true;clearTimeout(oqT);return flushP=flushRun();}
async function flushRun(){
  const touched=new Set(),was=oqFail;let sent=0,dropped=0,stop=false;
  try{while(OQ.length){const o=OQ[0],tr=!!TRT[o.table]&&!o.gen;let r;
      try{r=await(o.gen?withTimeout(offSend(o),60000):tr?trSend(o):withTimeout(oqSend(o),20000));}catch(e){r={error:e};}
      if(r.error){
        if(isNetErr(r.error)||isAuthErr(r.error)){stop=true;break;}
        if((r.status>=500||r.status===429)&&(o.tries=(o.tries||0)+1)<30){stop=true;break;} // banco fora do ar: não perde o registro
        if(tr&&trFix(o,r.error)){
          if(o.op!=="update"||Object.keys(o.row).length){oqSave();continue;}
          OQ.splice(OQ.indexOf(o),1);oqSave();continue;}
        console.error("Registro descartado",o,r.error);dropped++;(o.gen?offLoaders(o):[o.loader]).forEach(x=>touched.add(x));}
      else sent++;
      const i=OQ.indexOf(o);if(i>=0)OQ.splice(i,1);
      if(o.gen){if(!r.error)offDone(o,r.data);offLoaders(o).forEach(x=>touched.add(x));}
      else if(!r.error&&tr){trDone(o,r.data);if(o.table==="workout_plans"&&o.op==="delete")touched.add("wsched");}
      else touched.add(o.loader);
      oqSave();}}
  finally{flushing=false;}
  oqFail=stop;
  if(stop){oqTry++;clearTimeout(oqT);oqT=setTimeout(flushQueue,Math.min(60000,2500*2**oqTry));}else oqTry=0;
  if(touched.size)await load(...touched);
  if(sent)snapSoon();
  if(dropped)toast(dropped+" registro(s) feito(s) sem internet não puderam ser salvos (já existiam ou foram recusados).",6000);
  else if(sent&&was&&!stop)toast(sent===1?"O registro feito sem internet foi enviado.":sent+" registros feitos sem internet foram enviados.");
  trPaint();
}
/* com internet, o envio leva um instante: só mostra a contagem se ele parou ou está demorando */
function renderNet(){const el=$("#netpill");if(!el)return;const off=!navigator.onLine||!!S.offline||oqFail,n=off||(OQ.length&&Date.now()-Date.parse(OQ[0].at)>8000)?OQ.length:0;
  el.hidden=!n&&!off;el.classList.toggle("sync",!off);
  el.textContent=n?(n===1?"1 para enviar":n+" para enviar"):"Sem internet";
  el.setAttribute("aria-label",(off?"Sem internet. ":"")+(n?n+" registro(s) aguardando envio. Toque para enviar agora.":""));}
const pendTag=x=>x&&x.pend&&(!navigator.onLine||S.offline||oqFail)?' <span class="pendtag">aguardando envio</span>':"";
const STALE_MS=5*60*1000;
/* ao voltar para o app: só recarrega se o tempo real caiu, se passou um tempo ou se virou o dia */
function refreshIfStale(){flushQueue();if(!rtOk||Date.now()-lastFull>STALE_MS||lastFullDay!==todayStr())refreshAll();}
