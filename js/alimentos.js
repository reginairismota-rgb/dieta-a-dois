/* A Dois · Tabela de alimentos, montar prato e calculadora de meta.
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
/* ---------- tabela de alimentos e meta diária ---------- */
/* [nome, kcal, proteína, carboidrato, gordura (por 100 g ou 100 ml), grupo, porção usual, 1 = líquido (ml)]. Valores aproximados, baseados em tabelas brasileiras de composição de alimentos. */
/* Farofa caseira: calculada com esta tabela, para 200 g de farinha de mandioca, 60 g de manteiga e 100 g de cebola (rende uns 310 g). */
const FOODS=[
["Arroz branco cozido",128,2.5,28.1,0.2,"Grãos",100],["Arroz integral cozido",124,2.6,25.8,1,"Grãos",100],["Feijão carioca cozido",76,4.8,13.6,0.5,"Grãos",100],["Feijão preto cozido",77,4.5,14,0.5,"Grãos",100],["Lentilha cozida",93,6.3,16.3,0.5,"Grãos",100],
["Macarrão cozido",102,3.4,19.9,0.5,"Massas",100],["Cuscuz de milho cozido",113,2.2,25.3,0.7,"Grãos",100],["Farinha de mandioca",361,1.6,87.9,0.3,"Grãos",20],["Aveia em flocos",394,13.9,66.6,8.5,"Grãos",30],["Milho verde cozido",98,3.2,18,2.4,"Grãos",100],["Farofa caseira",386,1.6,59.6,16.1,"Grãos",30],
["Pão francês",300,8,58.6,3.1,"Pães",50],["Pão de forma",253,8.5,46,3.5,"Pães",25],["Pão de queijo",363,5.1,34.2,24.6,"Pães",40],["Biscoito água e sal",432,10,69,12,"Pães",6],["Bolo simples",313,5.4,54.7,8.1,"Doces",60],["Pizza de muçarela",287,12.6,36,10,"Pratos",110],
["Batata inglesa cozida",52,1.2,11.9,0,"Legumes",100],["Batata-doce cozida",77,0.6,18.4,0.1,"Legumes",100],["Mandioca cozida",125,0.6,30.1,0.3,"Legumes",100],["Cenoura crua",34,1.3,7.7,0.2,"Legumes",80],["Cenoura cozida",30,0.8,6.7,0.2,"Legumes",80],["Beterraba cozida",32,1.3,7.2,0.1,"Legumes",80],
["Tomate",15,1.1,3.1,0.2,"Legumes",100],["Alface",11,1.3,1.7,0.2,"Legumes",40],["Repolho cru",17,0.9,3.9,0.1,"Legumes",50],["Brócolis cozido",25,2.1,4.4,0.5,"Legumes",80],["Couve refogada",90,1.7,8.7,6.6,"Legumes",50],["Vagem cozida",25,1.6,5.2,0.2,"Legumes",80],["Cebola",39,1.7,8.9,0.1,"Legumes",30],["Pepino",10,0.9,2,0.1,"Legumes",60],
["Ovo cozido",146,13.3,0.6,9.5,"Carnes e ovos",50],["Ovo frito",240,15.6,1.2,18.6,"Carnes e ovos",50],["Ovo cru (inteiro)",143,13,1.6,8.9,"Carnes e ovos",50],
["Peito de frango grelhado",159,32,0,2.5,"Carnes e ovos",100],["Sobrecoxa de frango assada (sem pele)",200,26,0,10,"Carnes e ovos",100],["Frango desfiado cozido",163,28,0,5,"Carnes e ovos",80],
["Carne moída refogada",212,26.7,0,10.9,"Carnes e ovos",100],["Bife de alcatra grelhado",241,31.9,0,11.6,"Carnes e ovos",100],["Carne bovina cozida (acém)",215,27,0,11,"Carnes e ovos",100],["Fígado bovino grelhado",225,29.9,4.2,9,"Carnes e ovos",100],
["Tilápia grelhada",128,26,0,2.7,"Carnes e ovos",100],["Sardinha em lata (drenada)",285,16,0,24,"Carnes e ovos",60],["Atum em lata (ao natural, drenado)",118,26,0,1,"Carnes e ovos",60],["Presunto",94,14.4,1.4,3,"Frios",20],
["Leite integral",61,3.2,4.7,3.3,"Bebidas",200,1],["Leite desnatado",35,3.4,4.9,0.1,"Bebidas",200,1],["Iogurte natural",51,4.1,5.2,1.7,"Laticínios",170],["Queijo muçarela",330,22.6,3,25.2,"Laticínios",20],["Queijo minas frescal",264,17.4,3.2,20.2,"Laticínios",30],["Requeijão cremoso",257,9.6,2.2,23.4,"Laticínios",20],["Whey protein (pó)",380,80,6,5,"Laticínios",30],
["Banana prata",98,1.3,26,0.1,"Frutas",80],["Maçã",63,0.2,16.6,0.4,"Frutas",150],["Laranja",37,1,8.9,0.1,"Frutas",180],["Mamão papaia",40,0.5,10.4,0.1,"Frutas",150],["Melancia",33,0.9,8.1,0,"Frutas",200],["Manga",64,0.4,16.7,0.3,"Frutas",150],["Abacaxi",48,0.9,12.3,0.1,"Frutas",100],["Uva",53,0.7,13.6,0.2,"Frutas",100],["Morango",30,0.9,6.8,0.3,"Frutas",100],["Abacate",96,1.2,6,8.4,"Frutas",100],
["Óleo de soja",884,0,0,100,"Gorduras",5],["Azeite de oliva",884,0,0,100,"Gorduras",5],["Manteiga",726,0.4,0.1,82,"Gorduras",5],["Margarina",596,0.2,0.1,66,"Gorduras",5],
["Açúcar",387,0,99.9,0,"Doces",5],["Mel",309,0.4,84,0,"Doces",20],["Chocolate ao leite",540,7.2,59,30,"Doces",25],
["Suco de laranja natural",45,0.7,10.4,0.2,"Bebidas",200,1],["Água de coco",22,0,5.3,0,"Bebidas",300,1],["Refrigerante",42,0,10.5,0,"Bebidas",350,1],["Achocolatado pronto",70,2.2,11.5,1.8,"Bebidas",200,1],["Café sem açúcar",2,0.1,0.3,0,"Bebidas",50,1],["Café com açúcar (1 colher)",20,0,5,0,"Bebidas",50,1],["Chá sem açúcar",1,0,0.2,0,"Bebidas",200,1],["Cerveja",43,0.4,3.6,0,"Bebidas",350,1]
];
/* alimentos criados pelo casal: no banco (foods_custom) quando o script alimentos_e_meta.sql já rodou; senão, só neste celular */
function localFoods(){try{const a=JSON.parse(localStorage.getItem("dad-foods2")||"[]");return Array.isArray(a)?a:[];}catch(e){return [];}}
function customFoods(){return S.foodsOk?(S.foods||[]):localFoods();}
/* uma vez: manda para o banco o que estava guardado só no celular (alimentos e calculadora) */
let migrating=false;
async function migrateLocal(){
  if(migrating||!navigator.onLine)return;migrating=true;
  try{
    const loc=localFoods();
    if(S.foodsOk&&loc.length){const have=new Set((S.foods||[]).map(f=>norm(f[0])));
      const rows=loc.filter(f=>f&&f[0]&&!have.has(norm(f[0]))).map(f=>({name:String(f[0]),kcal:+f[1]||0,protein:+f[2]||0,carbs:+f[3]||0,fat:+f[4]||0,liquid:!!f[7],created_by:S.me}));
      if(rows.length)await q(S.sb.from("foods_custom").insert(rows));
      try{localStorage.removeItem("dad-foods2");}catch(e){}
      if(rows.length){await load("foods");toast(rows.length===1?"1 alimento seu agora está guardado no app.":rows.length+" alimentos seus agora estão guardados no app.");}}
    if(S.calcOk)for(const p of ["a","b"]){let v=null;try{v=JSON.parse(localStorage.getItem("dad-calc-"+p)||"null");}catch(e){}
      if(!v)continue;if(!S.people[p].calc){await q(S.sb.from("people").update({calc:v}).eq("id",p));S.people[p].calc=v;}
      try{localStorage.removeItem("dad-calc-"+p);}catch(e){}}
    await priceMigrate();
  }catch(e){console.warn("Não consegui enviar os dados guardados no celular",e);}
  finally{migrating=false;}
}
function foodSearch(q){const qn=norm(q||"");return FOODS.concat(customFoods()).filter(f=>!qn||norm(f[0]).includes(qn)).slice(0,qn?14:10);}
S.plate=[];S.plRes=[];
const r1=n=>Math.round(n*10)/10,cm=n=>String(r1(n)).replace(".",",");
function plTotals(){return S.plate.reduce((a,x)=>({k:a.k+x.k*x.g/100,p:a.p+x.p*x.g/100,c:a.c+x.c*x.g/100,f:a.f+x.f*x.g/100}),{k:0,p:0,c:0,f:0});}
function plTotText(){const t=plTotals();return Math.round(t.k)+" kcal · P "+cm(t.p)+" g · C "+cm(t.c)+" g · G "+cm(t.f)+" g";}
function plResults(){
  S.plRes=foodSearch($("#pl-q").value);
  $("#pl-res").innerHTML=S.plRes.map((f,i)=>`<button type="button" class="chip" data-act="plateadd" data-i="${i}">${esc(f[0])} <span class="muted small">${f[1]} kcal/100 ${f[7]?"ml":"g"}</span></button>`).join("")||`<span class="empty">Nenhum alimento. Use “Alimento que não está na lista”.</span>`;
}
function plLine(x){return Math.round(x.k*x.g/100)+" kcal · P "+cm(x.p*x.g/100)+" · C "+cm(x.c*x.g/100)+" · G "+cm(x.f*x.g/100);}
function plRows(){
  $("#pl-rows").innerHTML=S.plate.length?`<ul class="clean">${S.plate.map((x,i)=>`<li style="align-items:flex-end"><div class="grow"><b>${esc(x.n)}</b><div class="muted small tnum" id="pl-k${i}">${plLine(x)}</div></div><label class="small muted" style="width:96px">${x.u}<input type="number" inputmode="decimal" min="0" max="3000" value="${x.g}" data-plg="${i}"></label><button class="x" type="button" data-act="platedel" data-i="${i}" aria-label="Tirar ${esc(x.n)}">×</button></li>`).join("")}</ul>`:`<p class="empty">Busque um alimento e toque nele para adicionar ao prato.</p>`;
  $("#pl-tot").textContent=S.plate.length?"Total: "+plTotText():"";
}
document.addEventListener("input",e=>{
  const i=e.target;
  if(i.id==="pl-q")plResults();
  if(i.dataset&&i.dataset.plg!=null){const x=S.plate[+i.dataset.plg];if(!x)return;x.g=Math.max(0,parseFloat(String(i.value).replace(",","."))||0);
    const el=$("#pl-k"+i.dataset.plg);if(el)el.textContent=plLine(x);$("#pl-tot").textContent="Total: "+plTotText();}
});
Object.assign(ACT,{
  plate(){const p=$("#plate");p.hidden=!p.hidden;if(!p.hidden){plResults();plRows();$("#pl-q").focus({preventScroll:true});}},
  plateadd(b){const f=S.plRes[+b.dataset.i];if(!f)return;S.plate.push({n:f[0],k:f[1],p:f[2],c:f[3],f:f[4],g:f[6]||100,u:f[7]?"ml":"gramas"});plRows();},
  platedel(b){S.plate.splice(+b.dataset.i,1);plRows();},
  plateclear(){S.plate=[];bcFound(null);plRows();},
  plateuse(){
    if(!S.plate.length){toast("Adicione ao menos um alimento ao prato.");return;}
    const t=plTotals();
    $("#lf-name").value=S.plate.map(x=>x.n.split(" (")[0].toLowerCase()).join(", ").slice(0,80);
    $("#lf-kcal").value=Math.round(t.k);$("#lf-prot").value=r1(t.p);$("#lf-carb").value=r1(t.c);$("#lf-fat").value=r1(t.f);
    if(!$("#lf-time").value)$("#lf-time").value=nowHM();
    $("#plate").hidden=true;S.plate=[];bcReset();
    $("#lf-slot").scrollIntoView({behavior:"smooth",block:"start"});toast("Calorias e macros calculados. Escolha a refeição e toque em Registrar.",4500);},
  async plcustom(){
    const n=$("#plc-n").value.trim(),f=id=>parseFloat(String($(id).value).replace(",","."))||0,k=f("#plc-k"),liq=$("#plc-l").checked;
    if(!n||!(k>=0)){toast("Informe o nome e as calorias por 100 g (ou 100 ml).");return;}
    const item=[n,k,f("#plc-p"),f("#plc-c"),f("#plc-f"),"Meus alimentos",100,liq?1:0];
    let where="neste celular";const code=BC.code;
    if(code){ // produto do leitor (codigo.js): guarda com o código e corrige o que já existir
      const col=S.foodsOk&&await bcColOk();
      if(S.foodsOk){const old=(S.foods||[]).find(x=>x[9]===code)||(S.foods||[]).find(x=>!x[9]&&norm(x[0])===norm(n));
        const row={name:n,kcal:k,protein:item[2],carbs:item[3],fat:item[4],liquid:liq,...(col?{barcode:code}:{})},t=S.sb.from("foods_custom");
        if(!await mut(old?t.update(row).eq("id",old[8]):t.insert({...row,created_by:S.me}),["foods"]))return;}
      else{const list=localFoods().filter(x=>norm(x[0])!==norm(n));list.push(item);try{localStorage.setItem("dad-foods2",JSON.stringify(list));}catch(e){}}
      if(col)where="no app, para vocês dois";else{bcLocalSet(code,item);if(S.foodsOk)where="no app; o código, só neste celular";}}
    else if(S.foodsOk){if(customFoods().some(x=>norm(x[0])===norm(n)))where="no app (já existia)";
      else if(await mut(S.sb.from("foods_custom").insert({name:n,kcal:k,protein:item[2],carbs:item[3],fat:item[4],liquid:liq,created_by:S.me}),["foods"]))where="no app, para vocês dois";
      else return;}
    else{const list=localFoods();list.push(item);try{localStorage.setItem("dad-foods2",JSON.stringify(list));}catch(e){}}
    const it={n,k,p:item[2],c:item[3],f:item[4],g:100,u:liq?"ml":"gramas",bc:code},had=code?S.plate.findIndex(x=>x.bc===code):-1;
    if(had>=0){it.g=S.plate[had].g;S.plate[had]=it;}else S.plate.push(it);bcReset();["#plc-n","#plc-k","#plc-p","#plc-c","#plc-f"].forEach(s=>$(s).value="");$("#plc-l").checked=false;plRows();toast("Alimento adicionado e guardado "+where+".");},
  async usecalc(b){await mut(S.sb.from("people").update({kcal:+b.dataset.k,protein:+b.dataset.p,carbs:+b.dataset.c,fat:+b.dataset.f}).eq("id",S.sel),["people"],"Meta atualizada: "+b.dataset.k+" kcal, P "+b.dataset.p+" g, C "+b.dataset.c+" g, G "+b.dataset.f+" g.");}
});

/* ----- calculadora de meta (Mifflin-St Jeor) ----- */
function calcKey(){return "dad-calc-"+S.sel;}
/* respostas da calculadora: em people.calc quando a coluna existe; senão, só neste celular */
function calcLoad(){const c=S.calcOk&&S.people[S.sel].calc;if(c)return c;try{return JSON.parse(localStorage.getItem(calcKey())||"null")||{};}catch(e){return {};}}
let calcT=null;
function calcSave(v){
  if(!S.calcOk){try{localStorage.setItem(calcKey(),JSON.stringify(v));}catch(e){}return;}
  const p=S.sel;S.people[p].calc=v;clearTimeout(calcT);
  calcT=setTimeout(()=>{S.sb.from("people").update({calc:v}).eq("id",p).then(r=>{if(r.error){console.warn(r.error);try{localStorage.setItem("dad-calc-"+p,JSON.stringify(v));}catch(e){}}});},800);}
function calcInit(){
  const v=calcLoad();$("#cf-age").value=v.age||"";$("#cf-sex").value=v.sex||(S.sel==="a"?"f":"m");$("#cf-act").value=v.act||"1.55";$("#cf-def").value=v.def||"500";S.calcFor=S.sel;calcRender();}
function calcRender(){
  const out=$("#cf-out"),age=parseInt($("#cf-age").value,10),sex=$("#cf-sex").value,act=parseFloat($("#cf-act").value),def=parseInt($("#cf-def").value,10);
  const per=S.people[S.sel],ws=pw(S.sel),w=ws.length?ws[ws.length-1].kg:null,h=per.height;
  if(!(age>=14)||!w||!h){out.innerHTML=`<p class="muted small">Preencha a idade${!w?", registre o peso":""}${!h?" e informe a altura em Perfil e metas":""} para ver a sugestão.</p>`;return;}
  const tmb=10*w+6.25*h-5*age+(sex==="f"?-161:5),tdee=tmb*act,floor=sex==="f"?1200:1500;
  let k=Math.round((tdee-def)/10)*10;const low=k<floor;if(low)k=floor;
  const base=per.goal||w*0.85,pr=Math.min(200,Math.round(1.4*base)),fat=Math.round(k*0.27/9),carb=Math.max(0,Math.round((k-4*pr-9*fat)/4));
  const wk=Math.max(0,(tdee-k)*7/7700);
  out.innerHTML=`<div class="tiles"><div class="tile"><span class="muted small">Metabolismo basal</span><b class="tnum">${Math.round(tmb)} kcal</b></div><div class="tile"><span class="muted small">Gasto por dia</span><b class="tnum">${Math.round(tdee)} kcal</b></div><div class="tile hl"><span class="muted small">Meta sugerida</span><b class="tnum">${k} kcal</b></div><div class="tile"><span class="muted small">Proteína</span><b class="tnum">${pr} g</b></div><div class="tile"><span class="muted small">Carboidrato</span><b class="tnum">${carb} g</b></div><div class="tile"><span class="muted small">Gordura</span><b class="tnum">${fat} g</b></div></div>
   <p class="muted small">Cerca de ${f1(wk)} kg a menos por semana.${low?" Limitado a "+floor+" kcal, o mínimo seguro sem acompanhamento.":""}</p>
   <div><button class="btn sm" type="button" data-act="usecalc" data-k="${k}" data-p="${pr}" data-c="${carb}" data-f="${fat}">Usar esta meta</button></div>
   ${info("Usa "+f1(w)+" kg e "+h+" cm. Gordura em ~27% das calorias, proteína pelo peso meta, o resto em carboidrato. Se o peso não mexer em 2 a 3 semanas, ajuste.")}`;
}
document.addEventListener("input",e=>{if(e.target.closest("#cf")){calcSave({age:$("#cf-age").value,sex:$("#cf-sex").value,act:$("#cf-act").value,def:$("#cf-def").value});calcRender();}});
document.addEventListener("change",e=>{if(e.target.closest("#cf")){calcSave({age:$("#cf-age").value,sex:$("#cf-sex").value,act:$("#cf-act").value,def:$("#cf-def").value});calcRender();}});

/* macros das receitas prontas (carboidrato, gordura por porção, estimados) */
const RMAC={"brownie-aveia":[14,5],"bolo-caneca-cacau":[20,11],"mousse-mamao-cacau":[22,4],"arroz-doce":[34,5],"maca-assada":[29,3],"bolo-laranja":[21,4],"pizza-pao":[33,11],"pizza-frigideira":[48,17],"hamburguer-caseiro":[28,15],"escondidinho":[40,20],"panqueca-frango":[22,20],"nuggets-assados":[14,16],"yakisoba":[55,15],"tapioca-frango":[34,10]};
function allRecipes(){return RECIPES.map(r=>({...r,carb:(RMAC[r.id]||[0,0])[0],fat:(RMAC[r.id]||[0,0])[1]})).concat(S.custom||[]);}

/* lembra se "Importar ou exportar" do Treino está aberto (a tela se redesenha sozinha) */
document.addEventListener("toggle",e=>{if(e.target.id==="np-csv")S.tr.csv=e.target.open;},true);
document.addEventListener("click",e=>{if(S.tr.menu){const w=e.target.closest(".pcwrap");if(!w||w.dataset.pc!==S.tr.menu){S.tr.menu=null;S.confirmDel=null;S.sigs.treino="";renderTreino();}}},true);
const BUZZ=new Set(["ateplan","ate","addset"]);
document.addEventListener("click",e=>{const b=e.target.closest("[data-act]");if(!b)return;const f=ACT[b.dataset.act];if(!f)return;if(BUZZ.has(b.dataset.act))buzz();
  try{const r=f(b);if(r&&r.catch)r.catch(er=>showErr(er,b.dataset.act));}catch(er){showErr(er,b.dataset.act);}});
/* erros que antes sumiam em silêncio aparecem na tela, para dar para contar o que houve */
function showErr(er,where){console.error(er);toast("Erro"+(where?" ("+where+")":"")+": "+((er&&er.message)||er),8000);}
window.addEventListener("error",e=>{if(!e.error||/ResizeObserver|Script error/i.test(e.message||""))return;showErr(e.error);});
window.addEventListener("unhandledrejection",e=>showErr(e.reason));
document.addEventListener("change",async e=>{const c=e.target.closest("[data-shop]");if(!c)return;
  const on=c.checked,id=c.dataset.shop,it=S.shop[id];if(on)buzz();const ok=await omut({table:"shopping",op:"update",loader:"shopping",row:{bought:on,bought_by:on?S.me:null,bought_at:on?new Date().toISOString():null},eq:{id}});
  if(ok&&on&&it&&it.price!=null)await priceNote(id,it.name,it.price);});
document.addEventListener("input",e=>{if(e.target.closest("#mf"))S.dirtyMeals=true;});
/* preço e quantidade de um item da compra: o total soma enquanto digita; grava ao sair do campo (ou no "OK" do teclado) */
const BUY={price:{parse:v=>parsePrice(v),txt:priceTxt,bad:"Preço inválido. Use, por exemplo, 12,50."},
  units:{parse:parseUnits,txt:unitsTxt,bad:"Quantidade inválida. Use, por exemplo, 2 ou 0,5."}};
const buyField=e=>{const c=e.target.closest&&e.target.closest("[data-price],[data-units]");return c?{c,k:c.dataset.price!=null?"price":"units",id:c.dataset.price!=null?c.dataset.price:c.dataset.units}:null;};
document.addEventListener("focusin",e=>{const b=buyField(e);if(b)b.c.select();});
document.addEventListener("input",e=>{const b=buyField(e);if(!b)return;const {c,k,id}=b,v=BUY[k].parse(c.value),d=S.priceDraft=S.priceDraft||{};
  d[id]={...d[id],[k]:v};if(typeof v==="number"&&isNaN(v))delete d[id][k];renderShopTotal();});
document.addEventListener("keydown",e=>{const b=buyField(e);if(b&&e.key==="Enter"){e.preventDefault();b.c.blur();}});
document.addEventListener("change",async e=>{const b=buyField(e);if(!b)return;const {c,k,id}=b,it=S.shop[id],F=BUY[k];
  if(S.priceDraft&&S.priceDraft[id])delete S.priceDraft[id][k];if(!it)return;
  const v=F.parse(c.value),old=k==="units"&&it.units==null?1:it[k];
  if(typeof v==="number"&&isNaN(v)){toast(F.bad);c.value=F.txt(it[k]);renderShopTotal();return;}
  c.value=F.txt(v);if(v===old){renderShopTotal();return;}
  /* já vale na tela: quem passa direto da quantidade para o preço não vê o total voltar atrás */
  it[k]=v;renderShopTotal();
  if(k==="units"&&S.shopUnitsOk!==true){unitsCol(id,v);renderCompras();return;}
  if(k==="price"&&S.shopPriceOk===false){localPriceSet(id,v);await priceNote(id,it.name,v);renderCompras();return;}
  if(!await omut({table:"shopping",op:"update",loader:"shopping",row:{[k]:v},eq:{id}},null,true)&&S.shop[id]===it){it[k]=old;renderCompras();return;}
  if(k==="price")await priceNote(id,it.name,v);});

$("#wf").addEventListener("submit",async e=>{e.preventDefault();const kg=num($("#wf-kg").value),d=$("#wf-date").value;if(!kg||kg<20||kg>400||!d){toast("Confira a data e o peso.");return;}
  if(await omut({table:"weights",op:"upsert",loader:"weights",conflict:"person,date",row:{person:S.sel,date:d,kg}},"Peso salvo.")){$("#wf-kg").value="";sheetDone();}});
$("#lf").addEventListener("submit",async e=>{e.preventDefault();const name=$("#lf-name").value.trim(),kcal=num($("#lf-kcal").value),time=$("#lf-time").value;
  if(!name||!kcal||!time){toast("Informe o que comeu, as calorias e o horário.");return;}
  const ok=await omut({table:"meal_log",op:"insert",loader:"log",row:{person:S.sel,date:todayStr(),slot_id:$("#lf-slot").value||null,name,kcal,protein:num($("#lf-prot").value)||0,carbs:num($("#lf-carb").value)||0,fat:num($("#lf-fat").value)||0,eaten_at:time}},"Refeição registrada.");
  if(ok){["#lf-name","#lf-kcal","#lf-prot","#lf-carb","#lf-fat"].forEach(s=>$(s).value="");$("#lf-pick").value="";$("#lf-slot").value="";$("#lf-time").value=nowHM();sheetDone();}});
$("#lf-pick").addEventListener("change",e=>{const r=allRecipes().find(x=>x.id===e.target.value);if(!r)return;$("#lf-name").value=r.name;$("#lf-kcal").value=r.kcal;$("#lf-prot").value=r.prot;$("#lf-carb").value=r.carb||0;$("#lf-fat").value=r.fat||0;});
$("#pf").addEventListener("submit",async e=>{e.preventDefault();
  await mut(S.sb.from("people").update({name:$("#pf-name").value.trim()||S.people[S.sel].name,height_cm:num($("#pf-h").value),goal_kg:num($("#pf-goal").value),kcal:num($("#pf-kcal").value),protein:num($("#pf-prot").value),carbs:num($("#pf-carb").value),fat:num($("#pf-fat").value)}).eq("id",S.sel),["people"],"Perfil salvo.");});
$("#mf").addEventListener("submit",async e=>{e.preventDefault();
  const rows=[...document.querySelectorAll(".mrow")].map((r,i)=>({id:r.dataset.id,name:r.querySelector(".m-name").value.trim(),default_time:r.querySelector(".m-time").value,remind:r.querySelector(".m-rem").checked,position:i+1}));
  if(rows.some(r=>!r.name||!r.default_time)){toast("Preencha o nome e o horário de todas as refeições.");return;}
  try{
    if(S.delIds.length){const gone=(S.meals[S.sel]||[]).filter(m=>S.delIds.map(String).includes(String(m.id))).map(m=>m.name);
      await q(S.sb.from("meals").delete().in("id",S.delIds));
      if(S.dietOk&&gone.length)await q(S.sb.from("diet_plan").delete().eq("person",S.sel).in("meal",gone));}
    for(const r of rows){
      const old=r.id?(S.meals[S.sel]||[]).find(m=>String(m.id)===String(r.id)):null;
      if(old&&S.dietOk&&old.name!==r.name)await q(S.sb.from("diet_plan").update({meal:r.name}).eq("person",S.sel).eq("meal",old.name));
      if(r.id)await q(S.sb.from("meals").update({name:r.name,default_time:r.default_time,remind:r.remind,position:r.position}).eq("id",r.id));
      else await q(S.sb.from("meals").insert({person:S.sel,name:r.name,default_time:r.default_time,remind:r.remind,position:r.position}));
    }
  }catch(err){console.error(err);toast("Não consegui salvar os horários.");return;}
  S.dirtyMeals=false;S.mealSig="";await load("meals","log","diet");toast("Horários salvos.");});
$("#af").addEventListener("submit",async e=>{e.preventDefault();const v=$("#af-in").value.trim(),own=S.people[S.sel].avoid;if(!v)return;if(own.map(norm).includes(norm(v))){toast("Já está na lista.");return;}
  if(await mut(S.sb.from("people").update({avoid:own.concat([v])}).eq("id",S.sel),["people"]))$("#af-in").value="";});
/* BC.item: código lido para este item (codigo.js). Com ele, salvar um item que já existe atualiza em vez de recusar */
$("#sf").addEventListener("submit",async e=>{e.preventDefault();const name=$("#sf-name").value.trim();if(!name)return;
  const id=slug(name),cur=S.shop[id],code=BC.item;
  if(cur&&!code){toast("Esse item já está na lista.");return;}
  const units=parseUnits($("#sf-un").value);if(isNaN(units)){toast(BUY.units.bad);return;}
  const price=parsePrice($("#sf-price").value);if(price!=null&&isNaN(price)){toast(BUY.price.bad);return;}
  const row={id,name,qty:$("#sf-qty").value.trim(),cat:$("#sf-cat").value,note:cur&&cur.note||"",bought:false,...unitsCol(id,units)};
  if(cur){row.bought_by=null;row.bought_at=null;}
  if(S.shopPriceOk===false)localPriceSet(id,price);else if(price!=null||cur)row.price=price;
  if(code&&S.shopUnitsOk===true)row.barcode=code;
  if(await omut({table:"shopping",op:"upsert",conflict:"id",loader:"shopping",row},code?name+(cur?" atualizado na lista.":" entrou na lista."):null,true)){
    if(S.shopPriceOk===false&&S.shop[id]){S.shop[id].price=price;renderCompras();}
    if(code)shopCodeSet(code,{name,qty:row.qty,cat:row.cat});
    sfClear();sheetDone();if(price!=null)await priceNote(id,name,price);}});
