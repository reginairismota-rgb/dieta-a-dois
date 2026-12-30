/* A Dois · Ler o código de barras de um produto e pôr no prato (Dieta › Registrar o que comi)
   ou na lista de compras (Dieta › Compras).
   A leitura (câmera, foto ou número digitado) é feita no celular. O produto é procurado primeiro entre os alimentos
   do casal e depois no Open Food Facts (base aberta), para onde só vai o número do código.
   Os arquivos de js/ compartilham o escopo global e são carregados em ordem pelo index.html. */
"use strict";
/* leitor zxing-wasm: baixado só no primeiro uso e guardado pelo sw.js. Ao trocar a versão, troque também o hash e o package.json */
const ZX_URL="https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.9/dist/",
  ZX_SRI="sha384-4bgR7L4gLLFj4JAqkIitb1UdvY6YljSWi2e40joYsNNWINRFTKQuWvMBMVIeFOgh";
const OFF_URL="https://world.openfoodfacts.org/api/v2/product/";
/* run muda a cada abertura e fechamento: o que chega atrasado (câmera, busca) de uma leitura antiga é ignorado */
const BC={on:false,run:0,stream:null,lib:null,code:null,last:null,shop:false,item:null};
/* número limpo do código, ou null se não for válido (confere o dígito verificador). UPC de 12 dígitos vira EAN-13 */
function bcNorm(t){let c=String(t||"").replace(/\D/g,"");if(c.length===12)c="0"+c;if(c.length!==8&&c.length!==13)return null;
  const s=[...c].reverse().reduce((a,d,i)=>a+(+d)*(i%2?3:1),0);return s%10?null:c;}
function bcLib(){
  if(!BC.lib)BC.lib=new Promise((ok,no)=>{const s=document.createElement("script");s.src=ZX_URL+"iife/reader/index.js";s.integrity=ZX_SRI;s.crossOrigin="anonymous";
    s.onload=ok;s.onerror=()=>{s.remove();no(new Error("leitor não carregou"));};document.head.append(s);})
    .then(()=>ZXingWASM.prepareZXingModule({overrides:{locateFile:f=>ZX_URL+"reader/"+f},fireImmediately:true}))
    .catch(e=>{BC.lib=null;throw e;});
  return BC.lib;}
/* lê um quadro da câmera ou uma foto; devolve o número ou null */
async function bcDecode(src,w,h,max){
  const k=Math.min(1,max/Math.max(w,h)),c=BC.canvas||(BC.canvas=document.createElement("canvas"));c.width=Math.round(w*k);c.height=Math.round(h*k);
  const x=c.getContext("2d",{willReadFrequently:true});x.drawImage(src,0,0,c.width,c.height);
  const r=await ZXingWASM.readBarcodes(x.getImageData(0,0,c.width,c.height),{formats:["EAN13","EAN8","UPCA"],tryHarder:true,maxNumberOfSymbols:1});
  return r.length?bcNorm(r[0].text):null;}
const bcMsg=t=>{$("#bc-msg").textContent=t;};
function bcStop(){BC.run++;if(BC.stream)BC.stream.getTracks().forEach(t=>t.stop());BC.stream=null;$("#bc-cam").hidden=true;$("#bc-v").srcObject=null;}
function bcClose(){if(!BC.on)return;bcStop();BC.on=false;$("#bc").hidden=true;}
/* a folha fechou: nada desta leitura vale para a próxima */
function bcReset(){bcClose();bcLink(null);bcFound(null);if(BC.item)sfClear();}
/* b: o botão tocado. O leitor é um só e vai para a folha dele: prato ou lista de compras */
async function bcOpen(b){
  b.closest(".row").after($("#bc"));BC.shop=S.sheet==="sh-shop";if(BC.item)sfClear();
  bcStop();const run=BC.run;BC.on=true;$("#bc").hidden=false;$("#bc-n").value="";bcFound(null);bcLink(null);
  $("#bc").scrollIntoView({block:"nearest"});
  const lib=bcLib();lib.catch(()=>{});
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){bcMsg("A câmera não abre aqui. Tire uma foto do código ou digite o número.");return;}
  bcMsg("Abrindo a câmera…");
  let st;try{st=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}}});}
  catch(e){console.warn(e);if(run===BC.run)bcMsg(e&&e.name==="NotAllowedError"?"A câmera está bloqueada para o app. Libere nas permissões do celular, tire uma foto do código ou digite o número.":"Não consegui abrir a câmera. Tire uma foto do código ou digite o número.");return;}
  if(run!==BC.run){st.getTracks().forEach(t=>t.stop());return;}
  BC.stream=st;const v=$("#bc-v");v.srcObject=st;$("#bc-cam").hidden=false;v.play().catch(()=>{});
  try{st.getVideoTracks()[0].applyConstraints({advanced:[{focusMode:"continuous"}]}).catch(()=>{});}catch(e){}
  try{await lib;}catch(e){console.warn(e);if(run===BC.run){bcStop();bcMsg("Não consegui baixar o leitor. Confira a internet ou digite o número.");}return;}
  if(run!==BC.run)return;bcMsg("Aponte para o código de barras.");
  /* só aceita o número lido duas vezes seguidas */
  let prev=null;
  while(run===BC.run){
    let c=null;if(v.videoWidth)try{c=await bcDecode(v,v.videoWidth,v.videoHeight,1280);}catch(e){console.warn(e);}
    if(run!==BC.run)return;
    if(c&&c===prev){buzz();bcStop();return bcLookup(c);}
    if(c)prev=c;await new Promise(r=>setTimeout(r,120));
  }
}
async function bcPhoto(file){
  bcStop();const run=BC.run;bcMsg("Lendo a foto…");let c=null;
  try{await bcLib();const b=await createImageBitmap(file);c=await bcDecode(b,b.width,b.height,2000);b.close();}
  catch(e){console.warn(e);if(run===BC.run)bcMsg("Não consegui ler a foto. Tente outra ou digite o número.");return;}
  if(run!==BC.run)return;
  if(c)return bcLookup(c);bcMsg("Não achei um código na foto. Chegue mais perto, com boa luz, ou digite o número.");}

/* ---------- de número para alimento ---------- */
/* códigos guardados só neste celular (quando o banco ainda não tem a coluna do codigo_barras.sql) */
function localCodes(){try{return JSON.parse(localStorage.getItem("dad-barcodes")||"null")||{};}catch(e){return {};}}
function bcLocalSet(code,item){const m=localCodes();m[code]=item;try{localStorage.setItem("dad-barcodes",JSON.stringify(m));}catch(e){}}
const bcMine=code=>(S.foods||[]).find(f=>f[9]===code)||localCodes()[code]||null;
/* resposta do Open Food Facts → alimento no formato de FOODS (por 100 g ou ml). kcal null = sem tabela nutricional que preste */
function offFood(p){
  const n=p.nutriments||{},v=k=>{const x=n[k];return x==null||x===""||!isFinite(x)||+x<0?null:+x;};
  const kj=v("energy-kj_100g")??v("energy_100g");let k=v("energy-kcal_100g")??(kj==null?null:kj/4.184);if(k!=null&&k>950)k=null;
  /* o nome às vezes é só "2.0": junta a marca mais específica (a última, "Nestlé, Nescau") se nenhuma já estiver nele */
  const brands=String(p.brands||"").split(",").map(b=>b.trim()).filter(Boolean);let name=String(p.product_name_pt||p.product_name||"").trim().slice(0,60);
  if(name&&brands.length&&!brands.some(b=>norm(name).includes(norm(b))))name+=" "+brands.pop().slice(0,30);
  const liq=p.product_quantity_unit==="ml"||p.nutrition_data_per==="100ml"||/\d\s*(ml|l)\b/i.test(p.serving_size||""),sv=+p.serving_quantity;
  const g=x=>r1(Math.min(100,x||0));
  return [name,k==null?null:Math.round(k),g(v("proteins_100g")),g(v("carbohydrates_100g")),g(v("fat_100g")),"Produtos",sv>0&&sv<=1000?r1(sv):100,liq?1:0];}
/* produto como veio da base, ou null se ela não tem. Falha de rede vira erro */
async function offProduct(code,query){
  const ab=new AbortController(),t=setTimeout(()=>ab.abort(),12000);
  try{const r=await fetch(OFF_URL+code+".json?"+query,{signal:ab.signal});
    if(r.status===404)return null;if(!r.ok)throw new Error("Open Food Facts "+r.status);
    const j=await r.json();return j&&j.product||null;}
  finally{clearTimeout(t);}}
async function offGet(code){const p=await offProduct(code,"fields=product_name,product_name_pt,brands,nutriments,serving_size,serving_quantity,product_quantity_unit,nutrition_data_per");return p?offFood(p):null;}
async function bcLookup(code){
  if(BC.shop)return bcShop(code);
  const run=BC.run;$("#plate").hidden=false;plResults();plRows();
  /* código que começa com 2: etiqueta da balança do mercado (muda a cada pesagem) */
  if(code.length===13&&code[0]==="2"){bcMsg("Este código é da balança do mercado e não identifica o produto. Busque o alimento pelo nome.");return;}
  const mine=bcMine(code);if(mine){bcAdd(code,mine,"");return;}
  bcMsg("Procurando o produto…");let f;
  try{f=await offGet(code);}
  catch(e){console.warn(e);if(run!==BC.run)return;bcForm(code,null,"Não consegui consultar o produto agora. Tente de novo ou copie os valores da embalagem, logo abaixo.");return;}
  if(run!==BC.run)return;
  if(f&&f[0]&&f[1]!=null){bcAdd(code,f," Dados do Open Food Facts, feitos por voluntários: confira com a embalagem.");return;}
  bcForm(code,f,(f&&f[0]?"Achei "+f[0]+", mas sem as calorias.":"Este produto ainda não está na base.")+" Copie os valores da embalagem, logo abaixo: na próxima leitura ele já aparece.");}
function bcAdd(code,f,note){
  S.plate.push({n:f[0],k:f[1],p:f[2],c:f[3],f:f[4],g:f[6]||100,u:f[7]?"ml":"gramas",bc:code});plRows();bcClose();
  bcFound({code,f,note});$("#pl-rows").scrollIntoView({block:"nearest"});}
/* aviso do último produto lido, com "Corrigir valores" */
function bcFound(x){BC.last=x;const el=$("#bc-found");el.hidden=!x;if(!x)return;
  $("#bc-found-t").textContent=`${x.f[0]}: ${cm(x.f[1])} kcal em 100 ${x.f[7]?"ml":"g"}. Ajuste a quantidade que comeu.${x.note}`;}
/* formulário "Outro alimento" ligado ao código: ao salvar, a próxima leitura já acha */
function bcLink(code){BC.code=code;$("#plc-bc").hidden=!code;$("#plc-bc-t").textContent=code?"Código "+code:"";}
function bcForm(code,f,why){
  if(why){bcMsg(why);toast(why,7000);} // a tela rola até o formulário: a explicação vai também no aviso
  bcLink(code);$("#plc").open=true;$("#plc-n").value=f?f[0]:"";$("#plc-l").checked=!!(f&&f[7]);
  ["#plc-k","#plc-p","#plc-c","#plc-f"].forEach((s,i)=>$(s).value=f&&f[1]!=null?f[i+1]:"");
  $("#plc").scrollIntoView({block:"nearest"});}
/* o banco já tem a coluna barcode (codigo_barras.sql)? */
let bcCol=false;
async function bcColOk(){if(!bcCol)bcCol=!(await S.sb.from("foods_custom").select("barcode").limit(1)).error;return bcCol;}

/* ---------- de número para item da lista de compras ---------- */
/* nome, tamanho e seção de cada código já usado na lista. Fica no celular, mesmo depois que o item sai da lista */
function shopCodes(){try{return JSON.parse(localStorage.getItem("dad-shop-codes")||"null")||{};}catch(e){return {};}}
function shopCodeSet(code,o){const m=shopCodes();m[code]=o;try{localStorage.setItem("dad-shop-codes",JSON.stringify(m));}catch(e){}}
function sfClear(){BC.item=null;["#sf-name","#sf-qty","#sf-price"].forEach(s=>$(s).value="");$("#sf-un").value="1";$("#sf-msg").textContent="";$("#sf-ok").textContent="Adicionar";}
/* preenche o formulário; se o item já está na lista, traz o que está lá e salvar atualiza */
function sfFill(code,o,note){
  BC.item=code;const cur=S.shop[slug(o.name)],x=cur||o;
  $("#sf-name").value=x.name;$("#sf-qty").value=x.qty||"";$("#sf-cat").value=CATS.includes(x.cat)?x.cat:"Outros";
  $("#sf-un").value=unitsTxt(cur?cur.units:1);$("#sf-price").value=priceTxt(cur?cur.price:null);
  $("#sf-ok").textContent=cur?"Salvar":"Adicionar";
  $("#sf-msg").textContent=cur?(cur.bought?"Já foi comprado antes. Ao salvar, volta para a lista.":"Já está na lista. Mude a quantidade ou o valor e salve."):note||"Confira o nome e ponha a quantidade e o valor.";
  bcClose();$("#sf").scrollIntoView({block:"nearest"});}
function sfNew(code,why){BC.item=code;$("#sf-msg").textContent=why+" Escreva o nome: na próxima leitura ele já aparece.";bcClose();$("#sf-name").focus();}
async function bcShop(code){
  const run=BC.run;
  if(code.length===13&&code[0]==="2"){bcMsg("Este código é da balança do mercado e não identifica o produto. Escreva o nome do item.");return;}
  const known=shopCodes()[code],id=known&&S.shop[slug(known.name)]?slug(known.name):Object.keys(S.shop).find(k=>S.shop[k].code===code);
  if(id){sfFill(code,S.shop[id]);return;}
  if(known){sfFill(code,known);return;}
  const mine=bcMine(code);if(mine){sfFill(code,{name:mine[0],cat:shopCat(mine[0])});return;}
  bcMsg("Procurando o produto…");let p;
  /* product_type=all: também limpeza, higiene e ração, que ficam em bases irmãs */
  try{p=await offProduct(code,"product_type=all&fields=product_name,product_name_pt,brands,quantity");}
  catch(e){console.warn(e);if(run===BC.run)sfNew(code,"Não consegui consultar o produto agora.");return;}
  if(run!==BC.run)return;
  const name=p&&offFood(p)[0];
  if(name)sfFill(code,{name,qty:String(p.quantity||"").trim().slice(0,30),cat:shopCat(name)});
  else sfNew(code,"Este produto ainda não está na base.");}

Object.assign(ACT,{
  bcopen:b=>bcOpen(b),
  /* botão da tela de compras: abre a folha já com a câmera */
  shopscan(){openSheet("sh-shop",true);return bcOpen($("#sf-scan"));},
  bcclose:()=>bcClose(),
  bcfix(){const x=BC.last;if(x){bcForm(x.code,x.f);bcFound(null);}},
  bcunlink:()=>bcLink(null)
});
$("#bc-f").addEventListener("submit",e=>{e.preventDefault();const c=bcNorm($("#bc-n").value);
  if(!c){toast("Número inválido. Confira os 13 (ou 8) dígitos embaixo das barras.");return;}bcStop();bcLookup(c);});
$("#bc-img").addEventListener("change",e=>{const f=e.target.files[0];e.target.value="";if(f)bcPhoto(f);});
/* com o app em segundo plano, a câmera não fica ligada */
document.addEventListener("visibilitychange",()=>{if(document.hidden&&BC.stream){bcStop();bcMsg("Câmera pausada. Toque em Ler código de barras para continuar.");}});
