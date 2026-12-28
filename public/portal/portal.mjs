import { fittingStatuses, fittingTextFields, fittingImageTypes, readFitting, normalizedModelValue, normalizedPayment, priceLevels, resolvedPriceLevel, genders, missingProductInfo, currentInfo, dropStatuses, dropDates, validateDrop, launchValues, normalizedLaunch } from './rules.mjs';

function usesContractWorkflow(id){
 return !!state.suppliers.find(s=>s.id===id)?.contract_workflow;
}
function modelContractCents(product,number){
 if(!product.modelContractValue)return null;
 const entry=JSON.parse(product.modelContractValue);
 return entry.number===number&&entry.amount!==''?Math.round(Number(entry.amount)*100):null;
}
function purchasePenalty(models,number,total,today){
 const totalCents=total===''||total==null?null:Math.round(Number(total)*100);
 let fixedBase=0,knownBase=0;
 const missing=[],periods=[],items=[];
 if(!models.length)missing.push('Vincule as fichas dos modelos ao número do pedido.');
 for(const p of models){
  if(p.status==='Cancelado')continue;
  const name=p.finalName||p.name||p.setPiece||'Modelo sem nome';
  const due=p.revisedDelivery||p.delivery||(p.paymentDate&&workDate(p.paymentDate,60));
  const base=modelContractCents(p,number);
  knownBase+=base??0;
  if(!due){missing.push('Informe o prazo de entrega de '+name+'.');continue;}
  const start=Date.parse(due)/86400000;
  const end=Date.parse(p.finalReceived&&p.finalReceived<today?p.finalReceived:today)/86400000;
  const days=Math.max(0,end-start);
  if(days>15){
   if(base===null)missing.push('Informe o valor contratado de '+name+'.');
   else fixedBase+=base;
  }
  if(days>45)periods.push([start+46,end]);
  items.push({name,due,received:p.finalReceived,days,base});
 }
 if(totalCents!==null&&knownBase>totalCents)missing.push('Confira os valores dos modelos: a soma supera o total do contrato.');
 let last=-Infinity,dailyDays=0;
 for(const [first,end] of periods.sort((a,b)=>a[0]-b[0])){
  dailyDays+=Math.max(0,end-Math.max(first,last+1)+1);
  last=Math.max(last,end);
 }
 if(dailyDays&&totalCents===null)missing.push('Informe o valor total do contrato para calcular a multa diária.');
 const fixed=Math.round(fixedBase/10);
 const daily=dailyDays&&totalCents===null?null:Math.round((totalCents||0)*dailyDays/200);
 return {items,missing,fixed,daily,dailyDays,total:missing.length?null:fixed+daily};
}
function penaltyModels(supplierId,number){
 return state.products.filter(p=>p.supplier_id===supplierId&&p.orderNumber===number);
}
function penaltySection(demo){
 const number=history('orderNumber')[0]?.value;
 if(!number||!usesContractWorkflow(detail.supplier_id))return '';
 const total=detail.orderComparison?.total||paymentSnapshot(history('orderPayment')[0]).total;
 const today=scheduleClock.format(new Date());
 const result=purchasePenalty(penaltyModels(detail.supplier_id,number),number,total,today);
 const asMoney=c=>money(c/100);
 const duration=n=>n+' '+(n===1?'dia':'dias');
 const itemList=result.items.map(p=>'<li><strong>'+esc(p.name)+'</strong> · prazo '+esc(date(p.due))+' · '+(p.received?'entrega em '+esc(date(p.received)):'entrega a registrar')+' · '+duration(p.days)+' de atraso</li>').join('');
 const calculation=result.missing.length?'<p>'+result.missing.map(esc).join('<br>')+'</p>':'<p>Parcela de 10%: '+asMoney(result.fixed)+' · Multa diária: '+asMoney(result.daily)+' ('+duration(result.dailyDays)+')</p>';
 return '<section class="penalty"><h3>Multa por atraso na entrega</h3><div class="card"><span class="label">Multa estimada do pedido '+esc(number)+' em '+esc(date(today))+'</span><strong class="value">'+(result.total===null?'Cálculo pendente':asMoney(result.total))+'</strong>'+calculation+'<ul>'+itemList+'</ul></div>'+fieldCard('modelContractValue',demo)+'<details class="price-extra"><summary>Critério de cálculo</summary><p>A partir do 16º dia, a parcela fixa é de 10% do valor dos modelos atrasados. A partir do 46º dia, soma-se 0,5% do valor total do contrato por dia. Cada dia é contado uma vez por pedido. A contagem termina na entrega registrada de cada modelo.</p></details>'+'<a class="textlink" href="#simulacao-multa">Ver simulação de multa</a></section>';
}

function penaltyDemoResult(delivered){
 const number='DEMO',due='2030-01-02',total='1000.00';
 const piece=(name,amount,received)=>({name,delivery:due,finalReceived:received,modelContractValue:JSON.stringify({number,amount})});
 const result=purchasePenalty([piece('Modelo A','600.00',delivered),piece('Modelo B','400.00',due)],number,total,delivered>due?delivered:due);
 const rows=result.items.map(p=>'<tr><th scope="row">'+esc(p.name)+'</th><td>'+money(p.base/100)+'</td><td>'+date(p.received)+'</td><td>'+(p.days?p.days+' dias':'No prazo')+'</td></tr>').join('');
 return '<div class="sim-table"><table><thead><tr><th>Modelo</th><th>Valor do modelo</th><th>Entrega simulada</th><th>Atraso</th></tr></thead><tbody>'+rows+'</tbody></table></div><dl class="sim-result"><div><dt>Parcela fixa · 10% do valor dos modelos com mais de 15 dias de atraso</dt><dd>'+money(result.fixed/100)+'</dd></div><div><dt>Multa diária · '+result.dailyDays+' dia(s) × 0,5% de '+money(total)+'</dt><dd>'+money(result.daily/100)+'</dd></div><div class="sim-total"><dt>Total da multa simulada</dt><dd>'+money(result.total/100)+'</dd></div></dl>';
}
function penaltyDemo(){
 const initial='2030-02-21';
 return '<section class="penalty-demo" aria-label="Simulação de multa"><div class="sim-heading"><div><small>Pedido fictício</small><h2>Simulação de multa</h2></div><span class="sim-flag">Simulação</span></div><p>Contrato fictício de R$ 1.000,00 · Entrega em 02/01/2030</p><label class="sim-input">Simular entrega do modelo A <input type="date" id="sim-model-date" value="'+initial+'"></label><div id="sim-penalty-result" aria-live="polite">'+penaltyDemoResult(initial)+'</div><p class="meta">As datas desta simulação são fictícias. Os registros do pedido são preservados.</p></section>';
}
document.addEventListener('change',e=>{
 if(e.target.id!=='sim-model-date')return;
 const value=e.target.value;
 $('sim-penalty-result').innerHTML=/^\d{4}-\d{2}-\d{2}$/.test(value)?penaltyDemoResult(value):'<p>Selecione a data de entrega para calcular.</p>';
});

const dropMonth=v=>v?new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(v+'-15T12:00:00Z')):'';
function dropGallery(rows){

 const sorted=rows.slice().sort((a,b)=>(a.month||'9999').localeCompare(b.month||'9999')||(a.position??0)-(b.position??0)||a.name.localeCompare(b.name,'pt-BR'));
 const months=new Map();
 for(const drop of sorted){
  const key=drop.month||'';
  if(!months.has(key))months.set(key,[]);
  months.get(key).push(drop);
 }
 const groups=[...months].map(([month,drops])=>{
  const cards=drops.map(d=>'<a class="drop-card" href="#colecao/'+encodeURIComponent(d.id)+'"><span class="drop-swatch" style="background-color:'+esc(d.hex)+'"></span><span class="drop-caption"><strong>'+esc(d.name)+'</strong><span class="drop-tone">'+esc(d.colorName||'')+'</span><span class="drop-code">'+esc(d.pantone?'Pantone '+d.pantone:'')+'</span></span></a>').join('');
  return '<section class="drop-month"><h2>'+esc(dropMonth(month)||'Sem mês definido')+'</h2><div class="drop-gallery">'+cards+'</div></section>';
 }).join('');
 app.innerHTML=nav('drops')+'<section class="hero drop-index-head"><h1>Coleções (Drops)</h1>'+(state.admin?'<a class="btn primary" href="#nova-colecao">Nova coleção</a>':'')+'</section><div class="drop-months">'+groups+'</div>';
}

function modelCatalog(){return [...new Set([...(state.catalog||[]),...state.products.map(p=>p.finalName||p.name)].filter(Boolean))];}
function modelKey(name){
 return name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/\b(black|preto|preta)\s*$/,'').replace(/[^a-z0-9]+/g,' ').trim();
}
function modelName(name){
 return name.replace(/\s+(black|preta|preto)$/i,'').trim();
}
function setupDropProducts(selection,names){
 const products=$('drop-products');
 function render(){
  products.innerHTML=names().map((name,index)=>{
   const checked=selection.get(name.toLocaleLowerCase('pt-BR'))?' checked':'';
   const remove=state.admin?'<button type="button" class="remove-model" data-remove="'+index+'" aria-label="Remover '+esc(name)+'">×</button>':'';
   return '<div class="model-row"><label class="drop-product"><input type="checkbox" data-index="'+index+'"'+checked+'><span>'+esc(modelName(name))+'</span></label>'+remove+'</div>';
  }).join('');
 }
 if(state.admin)products.onclick=e=>{
  const index=e.target.dataset.remove;
  if(index===undefined)return;
  names().splice(Number(index),1);
  render();
 };
 products.onchange=e=>{
  const name=names()[e.target.dataset.index];
  if(name)selection.set(name.toLocaleLowerCase('pt-BR'),e.target.checked);
 };

 render();
 if(!state.admin)return;
 const search=$('model-search'),results=$('model-results');
 let matches=[];
 function add(entry){
  const name=entry;
  if(names().some(n=>modelKey(n)===modelKey(name))){
   results.textContent='Este modelo já está na coleção.';
   return;
  }
  names().push(name);
  render();
  search.value='';
  results.textContent='';
  matches=[];
  search.focus();
 }
 search.oninput=()=>{
  const query=modelKey(search.value);
  results.textContent='';
  matches=[];
  if(!query)return;
  matches=modelCatalog().filter(title=>query.split(' ').every(word=>modelKey(title).includes(word)))
   .sort((a,b)=>Number(modelKey(b)===query)-Number(modelKey(a)===query)||a.localeCompare(b,'pt-BR')).slice(0,8);
  if(!matches.length){
   results.textContent='Nenhum modelo encontrado.';
   return;
  }
  matches.forEach(entry=>{
   const button=document.createElement('button');
   button.type='button';
   button.innerHTML='<span>'+esc(entry)+'</span>';
   button.onclick=()=>add(entry);
   results.append(button);
  });
 };
 search.onkeydown=e=>{
  if(e.key==='Escape'){
   results.replaceChildren();
   matches=[];
   return;
  }
  if(e.key==='Enter'){
   e.preventDefault();
   if(matches.length===1||matches.length&&modelKey(matches[0])===modelKey(search.value))add(matches[0]);
  }
 };
}

function accessSection(row){
 if(!state.admin||!state.suppliers.length)return '';
 const visible=new Set(row.readers||[]);
 const checkboxes=state.suppliers.map(s=>'<label><input type="checkbox" name="readers" value="'+esc(s.id)+'" '+(visible.has(s.id)?'checked':'')+'> '+esc(s.name)+'</label>');
 return '<section class="drop-section"><h2>Fornecedores com acesso à coleção</h2><p class="meta">Somente leitura. Sem seleção, apenas a equipe CHASE tem acesso.</p><div class="drop-controls">'+checkboxes.join('')+'</div></section>';
}

function dropEditor(row){
 const d={...validateDrop({name:'Nova coleção',hex:'#e5e5df',products:[],...row}),...row};
 const isNew=!row.id;
 const label=(title,input)=>'<label class="drop-control">'+title+input+'</label>';
 const input=(key,title,type='text',value=d[key])=>label(title,'<input name="'+key+'" type="'+type+'" value="'+esc(value||'')+'"'+(key==='name'?' required maxlength="160"':'')+'>');
 app.innerHTML=nav('drops')+'<a class="back" href="#colecoes">Voltar às coleções</a><section class="hero drop-hero"><span class="drop-chip"></span><div><h1>'+esc(isNew?'Nova coleção':d.name)+'</h1><p>'+esc([d.pantone,d.colorName].filter(Boolean).join(' · '))+'</p></div></section><form id="drop-form">'+
 '<section class="drop-section"><h2>Identificação</h2><div class="drop-controls">'+input('name','Nome do drop','text',isNew?'':d.name)+input('pantone','Código Pantone')+input('colorName','Nome da cor Pantone')+input('hex','Amostra de cor','color')+input('month','Mês previsto','month')+'</div></section>'+
 '<section class="drop-section"><h2>Produtos da coleção</h2><div id="drop-products"></div></section>'+
 accessSection(row)+launchSections(d)+
 '<div class="drop-save"><button type="submit" class="primary">Salvar coleção</button><span id="drop-message" role="status"></span></div></form>';
 const form=$('drop-form'),f=form.elements;
 const selection=new Map(d.products.map(p=>[p.name.toLocaleLowerCase('pt-BR'),p.selected]));
 const items=d.products.map(p=>p.name);
 const names=()=>items;
 if(state.admin)$('drop-products').insertAdjacentHTML('beforebegin',label('Buscar produto','<input type="search" id="model-search" autocomplete="off" placeholder="Buscar por nome">')+'<div id="model-results" aria-live="polite"></div>');
 const photos=new Map(d.products.filter(p=>p.photo).map(p=>[p.name,p.photo]));
 setupDropProducts(selection,names);
 const chip=app.querySelector('.drop-chip');f.hex.oninput=()=>{chip.style.backgroundColor=f.hex.value};f.hex.oninput();
 bindLaunchFields(form);
 if(!state.admin){
  form.querySelectorAll('input,select,textarea').forEach(el=>el.disabled=true);
  form.querySelector('.drop-save').hidden=true;

  form.onsubmit=e=>e.preventDefault();return;
 }
 form.onsubmit=async e=>{
  e.preventDefault();const submit=form.querySelector('[type=submit]'),message=$('drop-message');submit.disabled=true;message.textContent='Salvando…';
  try{
   const fields=Object.fromEntries(new FormData(form));

   const data=validateDrop({...fields,...readLaunch(form),products:names().map(name=>({name,photo:photos.get(name),selected:!!selection.get(name.toLocaleLowerCase('pt-BR'))}))});
   const saved=await post('drops',{id:row.id||'',version:row.version||0,readers:new FormData(form).getAll('readers'),data});
   if(!form.isConnected)return;
   if(isNew)location.hash='colecao/'+saved.id;else{row.version=saved.version;app.querySelector('.drop-hero h1').textContent=data.name;app.querySelector('.drop-hero p').textContent=[data.pantone,data.colorName].filter(Boolean).join(' · ');}
   message.textContent='Coleção salva.';notify('Coleção salva.');
  }catch(err){message.textContent=err.message;}finally{submit.disabled=false;}
 };
}

function launchSections(d){
 const label=(title,input)=>'<label class="drop-control">'+title+input+'</label>';
 const input=(key,title,type='text',value=d[key])=>label(title,'<input name="'+key+'" type="'+type+'" value="'+esc(value||'')+'"'+(key==='name'?' required maxlength="160"':'')+'>');
 const status=k=>label(dropStatuses[k][0],'<select name="'+k+'">'+options([['',''],...dropStatuses[k].slice(1).map(x=>[x,x])],d.statuses[k])+'</select>');
 const timeline=Object.entries(dropDates).map(([k,title])=>{
  const checked=d.completed?.[k]?' checked':'';
  return '<li><label class="drop-step"><input type="checkbox" name="done-'+k+'" aria-label="Concluir etapa: '+esc(title)+'"'+checked+'><span>'+esc(title)+'<small class="step-alert" aria-live="polite"></small></span></label><input type="date" name="'+k+'" aria-label="Data: '+esc(title)+'" value="'+esc(d.dates[k]||'')+'"></li>';
 }).join('');
 return '<div class="drop-pair"><section class="drop-section"><h2>Logística</h2>'+status('receipt')+status('site')+status('distribution')+'<small class="distribution-help">Disponível após marcar o recebimento como Recebido.</small></section>'+
 '<section class="drop-section"><h2>Marketing</h2>'+status('studio')+status('girl')+label('Anotações da Foto ChaseGirl · influencer que recebeu a peça','<textarea rows="2" maxlength="1500" name="influencer">'+esc(d.influencer)+'</textarea>')+'</section></div>'+
 '<section class="drop-section"><h2>Cronograma</h2><ol class="drop-timeline">'+timeline+'</ol></section>';
}
function bindLaunchFields(form,cancelled=false){
 const currentDay=()=>scheduleClock.format(new Date());
 for(const row of form.querySelectorAll('.drop-timeline li')){
  const dateInput=row.querySelector('input[type=date]');
  const check=row.querySelector('input[type=checkbox]');
  const badge=row.querySelector('.step-alert');
  function refresh(){
   const historical=form.id==='product-launch-form'&&['purchase','photo'].includes(dateInput.name)
    &&legacyGap(detailSchedule(),{actual:dateInput.name==='purchase'?'sentOn':'photoReceived',effective:dateInput.value});
   const delay=cancelled||check.checked?0:scheduleDelay({}, {effective:dateInput.value},currentDay());
   badge.innerHTML=historical&&delay?'Sem registro de data':deadlineBadge(delay);
  }
  dateInput.addEventListener('input',refresh);
  check.addEventListener('change',refresh);
  refresh();
 }
 const f=form.elements;
 function lockDistribution(){const blocked=f.receipt.value!=='Recebido';f.distribution.disabled=blocked;form.querySelector('.distribution-help').hidden=!blocked;if(blocked)f.distribution.value='';}
 f.receipt.onchange=lockDistribution;lockDistribution();
}

function readLaunch(form){
 const f=form.elements;
 const values=keys=>Object.fromEntries(Object.keys(keys).map(k=>[k,f[k].value]));
 return {statuses:values(dropStatuses),dates:values(dropDates),completed:Object.fromEntries(Object.keys(dropDates).map(k=>[k,f['done-'+k].checked])),influencer:f.influencer.value};
}
function productLaunchForm(demo){
 const latest=history('launchPlan')[0];
 const plan=developmentPlan(detailSchedule());
 const defaults={dates:{launch:plan.launch,expected:plan.expected,photo:plan.photo,purchase:plan.sent}};
 const data=launchValues(latest?JSON.parse(latest.value):defaults);
 return '<section class="product-launch"><div class="sectionhead"><h2>Cronograma de Lançamento</h2></div><form id="product-launch-form"><fieldset '+(demo?'disabled':'')+'>'+launchSections(data)+'</fieldset>'+(!demo?'<div class="drop-save"><button class="primary" type="submit">Salvar cronograma</button><span role="status"></span></div>':'')+'</form></section>';
}
function bindProductLaunch(demo){
 const form=$('product-launch-form');if(!form)return;
 bindLaunchFields(form,history('status')[0]?.value==='Cancelado');
 if(demo)return;
 const id=detail.id,version=history('launchPlan')[0]?.version||0;
 form.onsubmit=async e=>{
  e.preventDefault();const button=form.querySelector('button[type=submit]'),msg=form.querySelector('[role=status]');
  button.disabled=true;msg.textContent='Salvando…';
  try{
   await post('products/'+encodeURIComponent(id)+'/fields/launchPlan',{value:JSON.stringify(launchValues(readLaunch(form)))},{'X-Field-Version':String(version)});
   const updated=await api('products/'+encodeURIComponent(id));if(!form.isConnected)return;
   detail=updated;ficha();notify('Cronograma de lançamento salvo.');
  }catch(error){msg.textContent=error.message;}finally{button.disabled=false;}
 };
}

const $=id=>document.getElementById(id),app=$('app'),modal=$('modal');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stages=["Em Desenvolvimento", "Aguardando Piloto", "Pedido Colocado", "Lançado", "Cancelado"];
const productScheduleFields=['try1','try2','try3','namedOn','registeredOn','sentOn','photoReceived','launchedOn','techApproval','techDue','pilot1','pilot2','pilot3','pilot2Due','pilot3Due','pilotApproval','pilotApprovalDue','finalReceived'];
const orderDateFields=['contractDate','paymentDate','contractDue','paymentDue','revisedDelivery'];
const orderFileFields=['contractFile','plannerFile'];
const pricingOnly=['modelContractValue','productLevels','orderMoq','factor','retailPrice','levelScore','orderNumber','orderPayment',...orderFileFields];
const groups={
 'Desenvolvimento':['status','developmentYear','next','notes'],
 'Cronograma':['sampleDate','delivery',...productScheduleFields,...orderDateFields],
 'Produto e lançamento':['name','gender','collection','setName','setPiece','color','sizes','launch'],
 'Especificações Técnicas do Produto':['material','sketch','photo','tech','fitting'],
 'Precificação':['productLevels','levelScore','cost','factor','retailPrice'],
 'Pedido':['moq','orderMoq','orderNumber']
};
const labels={...{"try1":"Data da prova da 1ª piloto","try2":"Data da prova da 2ª piloto","try3":"Data da prova da 3ª piloto","namedOn":"Nome definido em","registeredOn":"Cadastro realizado em","sentOn":"Pedido enviado em","photoReceived":"Peça foto entregue em","launchedOn":"Lançamento realizado em","developmentType":"Linha do produto","pilotCount":"Número de pilotos"},launchPlan:'Cronograma de Lançamento',gender:'Gênero',modelContractValue:'Valor contratado deste modelo',finalName:'Nome Final do Produto',revisedDelivery:'Nova previsão de entrega do pedido',techApproval:'Data de aprovação da ficha técnica',techDue:'Prazo para aprovar a ficha técnica',pilot1:'Entrega da 1ª piloto',pilot2:'Entrega da 2ª piloto',pilot3:'Entrega da 3ª piloto',pilot2Due:'Prazo da 2ª piloto',pilot3Due:'Prazo da 3ª piloto',pilotApproval:'Data de aprovação da piloto',pilotApprovalDue:'Prazo para aprovar a piloto',contractDue:'Prazo para o contrato',paymentDue:'Prazo para pagamento',finalReceived:'Entrega realizada do pedido final',fitting:'Ficha de prova',contractDate:'Data do contrato',paymentDate:'Data de pagamento do pedido',contractFile:'Documento do contrato',plannerFile:'PDF do pedido do Inventory Planner',setName:'Conjunto',setPiece:'Peça no conjunto',productLevels:'Nível produto',moq:'MOQ (Pedido Mínimo Fornecedor)',orderMoq:'MOQ definido CHASE',orderNumber:'Número do pedido',orderPayment:'Valor do pedido',factor:'Fator',retailPrice:'PV',levelScore:'Nível (1–5)',developmentYear:'Ano Desenvolvimento',sketch:'Croqui do produto',name:'Produto',collection:'Coleção',color:'Cor',sizes:'Grade',cost:'Preço de custo',material:'Composição e materiais',sampleDate:'Previsão registrada da 1ª piloto',delivery:'Previsão registrada do pedido final',launch:'Lançamento previsto',status:'Etapa atual',next:'Próxima ação',notes:'Observações',photo:'Foto da piloto',tech:'Ficha técnica (PDF)'};
const protectedFields=['name','gender','finalName','collection','launch','status','sketch','developmentYear','setName','setPiece','techApproval','pilotApproval','developmentType','pilotCount','try1','try2','try3','namedOn','registeredOn','sentOn','launchedOn',...orderDateFields,...pricingOnly],fileFields=['sketch','photo','tech',...orderFileFields],dateFields=['sampleDate','delivery','launch',...productScheduleFields,...orderDateFields];
let state,detail,routeEpoch=0,expanded=new Set(),saveDialog,filters={q:'',supplier:'',stage:'',month:'',year:''};
const date=v=>v?v.split('-').reverse().join('/'):'';
const stamp=v=>!v?'Registro inicial':new Date(v).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
const money=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(v));
const display=(k,v)=>k==='modelContractValue'?(JSON.parse(v).amount?money(JSON.parse(v).amount)+' · Pedido '+JSON.parse(v).number:''):k==='fitting'?JSON.parse(v).description:!v?(k==='name'?'':'Sem informação'):['cost','retailPrice'].includes(k)?money(v):k==='orderPayment'?paymentSummary(v):k==='factor'?v.replace('.',','):dateFields.includes(k)?date(v):fileFields.includes(k)?JSON.parse(v).name:v;
const options=(values,selected)=>values.map(([v,l])=>'<option value="'+esc(v)+'" '+(selected===v?'selected':'')+'>'+esc(l)+'</option>').join('');
const btn=(text,act,cls='')=>'<button type="button" data-act="'+act+'" class="'+cls+'">'+text+'</button>';
function notify(msg){$('toast').textContent=msg;setTimeout(()=>{if($('toast').textContent===msg)$('toast').textContent=''},3500);}
async function api(path,opts={}){
 const headers=new Headers(opts.headers);
 headers.set('Accept','application/json');
 if(opts.method==='POST')headers.set('X-CSRF-Token',document.querySelector('meta[name="csrf-token"]').content);
 const res=await fetch('/api/'+path,{cache:'no-store',...opts,headers});
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw Object.assign(new Error(data.error||'Não foi possível concluir a operação.'),{status:res.status});
 return data;
}
const post=(path,data,headers={})=>api(path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
const supplier=id=>state.suppliers.find(s=>s.id===id)?.name||'';
const canReadDrops=()=>state.admin||state.suppliers.some(s=>s.can_read_drops);
const nav=(key)=>'<nav aria-label="Menu principal"><a href="#painel" class="'+(key==='panel'?'active':'')+'">Produtos</a>'+(canReadDrops()?'<a href="#colecoes" class="'+(key==='drops'?'active':'')+'">Coleções (Drops)</a>':'')+(state.admin?'<a href="#fornecedores" class="'+(key==='supplier'?'active':'')+'">Fornecedores</a><a href="#pagamentos" class="'+(key==='payments'?'active':'')+'">Pagamentos</a>':'')+(state.manager?'<a href="#acessos" class="'+(key==='access'?'active':'')+'">Acessos</a>':'')+'</nav>';
const sample=()=>({id:'exemplo',supplier_id:'',revisions:[['cost',2,'20.00'],['cost',1,'15.00'],['name',1,'Modelo de exemplo'],['status',1,stages[0]]].map(([field,version,value])=>({field,version,value,author:'Exemplo',updated:'2030-01-01T12:00:00Z'}))});
function yearFilterOptions(){
 const years=[...new Set(state.products.map(p=>p.developmentYear).filter(Boolean))].sort().reverse();
 return options([['','Todos os anos de desenvolvimento'],...years.map(y=>[y,y]),['missing','A definir']],filters.year);
}
function listSketch(p){
 if(!p.sketch)return '<span class="list-sketch absent" aria-label="Croqui a incluir">—</span>';
 const src=sketchURL({value:p.sketch,version:p.sketchVersion},p.id);
 return src?'<span class="list-sketch"><img loading="lazy" decoding="async" src="'+esc(src)+'" alt="Croqui de '+esc(p.name)+'"></span>':'<span class="list-sketch absent">—</span>';
}
function setKey(value){return String(value||'').trim().toLocaleLowerCase('pt-BR');}
const scheduleClock=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
function workDate(iso,days){
 if(!iso)return '';
 const cursor=new Date(iso+'T00:00:00Z');
 if(!Number.isFinite(cursor.getTime()))return '';
 while(days>0){
  cursor.setUTCDate(cursor.getUTCDate()+1);
  if(cursor.getUTCDay()!==0&&cursor.getUTCDay()!==6)days--;
 }
 return cursor.toISOString().slice(0,10);
}
function developmentPlan(p){
 const contractual=usesContractWorkflow(p.supplier_id);
 const type=p.developmentType||(/fitness/i.test(p.collection)?'Fitness':'Casual');
 const rounds=Number(p.pilotCount)||((p.pilot3||p.pilot3Due||p.try3)?3:(p.pilot2||p.pilot2Due||p.try2)?2:1);
 const steps=[];
 function step(title,actual,base,days,rule,plan='',extra=''){
  const due=workDate(base,days)||p[plan]||'';
  const effective=actual==='finalReceived'&&p.revisedDelivery||due;
  steps.push({title,actual,due,effective,plan,rule,extra});
  return p[actual]||effective;
 }
 const start=step('Ficha técnica','techApproval','',0,'A aprovação inicia o cronograma','techDue');
 let arrival='',next=start;
 for(let i=1;i<=rounds;i++){
  const days=i===1?(type==='Fitness'?45:30):(state.suppliers.find(s=>s.id===p.supplier_id)?.pilot_days||15);
  arrival=step(i+'ª piloto','pilot'+i,next,days,days+' dias úteis após '+(i===1?'a aprovação da ficha':'a prova anterior'),i===1?'sampleDate':'pilot'+i+'Due','try'+i);
  next=p['try'+i]||arrival;
 }
 const approved=step('Aprovação da piloto','pilotApproval',arrival,3,'3 dias úteis após a chegada da última piloto','pilotApprovalDue');
 const named=step('Definição do nome do produto','namedOn',approved,1,'1 dia útil após a aprovação','','finalName');
 const registered=step('Cadastro de produto','registeredOn',named,1,'1 dia útil após a definição do nome');
 const sent=step('Envio do pedido ao fornecedor','sentOn',registered,1,'1 dia útil após o cadastro');
 let production=sent;
 if(contractual){
  const signed=step('Assinatura do contrato','contractDate',sent,1,'1 dia útil após o envio do pedido','contractDue');
  production=step('Pagamento do pedido','paymentDate',signed,2,'2 dias úteis após a assinatura','paymentDue');
 }
 const origin=contractual?'o pagamento':'o envio do pedido';
 const photo=step('Entrega da peça foto','photoReceived',production,30,'30 dias úteis após '+origin);
 const delivery=step('Entrega do pedido final','finalReceived',production,60,'60 dias úteis após '+origin+' · Faturamento e envio no mesmo dia','delivery','revisedDelivery');
 const expected=steps.at(-1).effective;
 const launch=step('Lançamento','launchedOn',delivery,8,'8 dias úteis após a entrega final','launch');
 return {type,rounds,steps,expected,launch,photo,sent};
}
function detailSchedule(){
 const p={supplier_id:detail.supplier_id,orderNumber:history('orderNumber')[0]?.value};
 for(const key of [...groups.Cronograma,'collection','launch','status','pilotCount','developmentType'])p[key]=history(key)[0]?.value||'';
 return p;
}
function deadlineBadge(days,completed=false){
 if(!days)return '';
 const label=completed?'Concluído com atraso':'Prazo vencido';
 return '<span class="schedule-late">'+label+' · '+days+(days===1?' dia útil':' dias úteis')+'</span>';
}
function hasHistoricalOrder(p){
 return Boolean(p.orderNumber||p.status==='Pedido Colocado'||p.sentOn||p.contractDate||p.paymentDate||p.finalReceived);
}
function legacyGap(p,stage){
 return hasHistoricalOrder(p)&&!p[stage.actual]&&stage.effective&&stage.effective<'2026-12-21'
  &&stage.actual!=='finalReceived'&&stage.actual!=='launchedOn';
}
function scheduleDelay(p,stage,today){
 if(p.status==='Cancelado'||legacyGap(p,stage))return 0;
 const end=p[stage.actual]||today;
 if(!stage.effective||end<=stage.effective||(!p[stage.actual]&&p.status==='Cancelado'))return 0;
 const days=(Date.parse(end)-Date.parse(stage.effective))/86400000;
 let count=Math.floor(days/7)*5;
 const weekday=new Date(stage.effective).getUTCDay();
 for(let i=1;i<=days%7;i++)if((weekday+i)%7%6!==0)count++;
 return count;
}
function scheduleOverview(p){
 const today=scheduleClock.format(new Date());
 let open=0,completed=0;
 for(const stage of developmentPlan(p).steps){
  if(!scheduleDelay(p,stage,today))continue;
  if(p[stage.actual])completed++;
  else open++;
 }
 if(p.launchPlan&&p.status!=='Cancelado'){
  const plan=JSON.parse(p.launchPlan);
  for(const [key,effective] of Object.entries(plan.dates||{})){
   if(!effective||plan.completed?.[key])continue;
   const actual=key==='purchase'?'sentOn':key==='photo'?'photoReceived':'';
   if(actual&&legacyGap(p,{actual,effective}))continue;
   if(scheduleDelay({},{effective},today))open++;
  }
 }
 return {open,completed};
}
function schedulePanelAlert(p){
 const {open,completed}=scheduleOverview(p);
 const note=open?'Prazo vencido':completed?'Atraso no histórico':'';
 return note?'<small class="schedule-late panel-alert">⚠ '+note+'</small>':'';
}
function scheduleSection(demo){
 const p=detailSchedule(),plan=developmentPlan(p),today=scheduleClock.format(new Date());
 const control=(field,title,value)=>'<button type="button" class="plan-choice" '+(state.admin&&!demo?'data-act="edit-'+field+'"':'disabled')+'>'+title+' <b>'+value+'</b></button>';
 const controls=control('developmentType','Linha',plan.type)+control('pilotCount','Pilotos',plan.rounds);
 const rows=plan.steps.map(stage=>{
  const delay=scheduleDelay(p,stage,today);
  const late=legacyGap(p,stage)?'<span style="padding:4px 8px;background:#f0f1ed;color:#50574b;font-size:12px;border-radius:4px">Sem registro de data</span>':deadlineBadge(delay,!!p[stage.actual]);
  const recorded=p[stage.plan];
  const recordedLate=!legacyGap(p,stage)&&recorded&&recorded!==stage.effective&&!p[stage.actual]&&stage.actual!=='finalReceived'
   ?deadlineBadge(scheduleDelay(p,{...stage,effective:recorded},today)):'';
  const due=stage.effective?date(stage.effective):'—';
  const forecast='<div class="plan-forecast"><small>'+(stage.effective!==stage.due?'Prazo revisado':'Previsão')+'</small><strong>'+esc(due)+'</strong><span>'+stage.rule+'</span></div>';
  const saved=stage.plan&&stage.plan!=='launch'?fieldCard(stage.plan,demo):'';
  const extra=stage.extra?fieldCard(stage.extra,demo):'';
  return '<section class="schedule-stage"><div class="schedule-title"><h3>'+stage.title+'</h3>'+late+'</div><div class="plan-grid">'+forecast+fieldCard(stage.actual,demo)+extra+'</div>'+(saved?'<details class="plan-record" '+(expanded.has(stage.plan)||stage.plan==='techDue'?'open':'')+'><summary>Prazo informado '+esc(date(p[stage.plan]))+' '+recordedLate+'</summary>'+saved+'</details>':'')+'</section>';
 });
 return '<div class="sectionhead"><h2>Cronograma de Desenvolvimento</h2></div><div class="plan-bar">'+controls+'<span>Segunda a sexta · Datas realizadas recalculam as próximas previsões.</span></div><div class="schedule">'+rows.join('')+'</div>';
}

function observations(missing=[],product={}){
 if(product.status==='Cancelado')return '<span class="meta">'+esc(product.notes||'Cancelado')+'</span>';
 const names={finalName:'Nome Final do Produto',productLevels:'Nível do produto',levelScore:'Nível (1–5)',cost:'Preço de custo',moq:'MOQ'};
 const groups=[['João',['finalName','productLevels','levelScore']],['Fornecedor',['cost','moq']]];
 const items=groups.map(([owner,keys])=>{
  const fields=keys.filter(k=>missing.includes(k)).map(k=>names[k]);
  return fields.length?'<span class="pending-item"><b>Aguardando informações '+owner+'</b><small>'+fields.join(' · ')+'</small></span>':'';
 }).join('');
 return items||'<span class="meta">Sem pendências</span>';
}
function genderSelect(name,value){
 return '<select name="'+name+'">'+options([['','A definir'],...genders.map(g=>[g,g])],value)+'</select>';
}

function productRow(p){
 const title=(p.finalName||p.name)?'<strong>'+esc(p.finalName||p.name)+'</strong>':'<span class="meta">'+esc(p.setName?p.setPiece:'')+'</span>';
 return '<button class="prod" data-open="'+esc(p.id)+'"><span>'+title+schedulePanelAlert(p)+'</span><span>'+esc(p.gender||'A definir')+'</span>'+listSketch(p)+'<span>'+esc(supplier(p.supplier_id))+'</span><span class="badge">'+esc(p.status)+'</span><span>'+esc(date(p.launch)||'A definir')+'</span><span>'+esc(p.developmentYear||'A definir')+'</span><span>'+observations(p.pendingFields,p)+'</span></button>';
}
function groupedRows(rows){
 const bySet=new Map(),individuals=[];
 for(const p of rows){
  const key=setKey(p.setName);
  if(!key){individuals.push(p);continue;}
  const group=JSON.stringify([p.supplier_id,key]);
  if(!bySet.has(group))bySet.set(group,[]);
  bySet.get(group).push(p);
 }
 const result=[];
 for(const parts of bySet.values()){
  const p=parts[0],stages=new Map();
  for(const member of parts)stages.set(member.status,(stages.get(member.status)||0)+1);
  const summary=[...stages].map(([status,n])=>n+' '+esc(status)).join(' · ');
  result.push('<details class="set-group"'+(filters.overdue?' open':'')+'><summary><strong>'+esc(p.setName)+'</strong> · '+parts.length+' '+(parts.length===1?'peça':'peças')+'<span class="meta">'+summary+'</span>'+(parts.some(p=>scheduleOverview(p).open)?'<span class="schedule-late group-alert">⚠ Prazo vencido</span>':'')+'</summary>'+parts.map(productRow).join('')+'</details>');
 }
 return result.join('')+individuals.map(productRow).join('');
}
function setLinks(){
 const name=history('setName')[0]?.value;if(!name)return '';
 const others=state.products.filter(p=>p.id!==detail.id&&p.supplier_id===detail.supplier_id&&setKey(p.setName)===setKey(name));
 return '<div class="set-links"><b>'+esc(name)+'</b>'+others.map(p=>'<a href="#produto/'+encodeURIComponent(p.id)+'">'+esc(p.finalName||p.name||p.setPiece||'Ver peça')+'</a>').join('')+'</div>';
}
function supplierNavigation(){
 const choices=state.admin?[{id:'',name:'Todos'},...state.suppliers]:state.suppliers;
 return '<nav class="supplier-tabs" aria-label="Listas por fornecedor">'+choices.map(s=>'<button type="button" data-supplier-tab="'+esc(s.id)+'" aria-pressed="'+(filters.supplier===s.id)+'">'+esc(s.name)+'</button>').join('')+'</nav>';
}
function panel(){
 if(!state.admin)filters.supplier=state.suppliers[0]?.id||'';
 const scopedProducts=state.products.filter(p=>!filters.supplier||p.supplier_id===filters.supplier);
 const overdueIds=new Set(scopedProducts.filter(p=>scheduleOverview(p).open>0).map(p=>p.id));
 app.innerHTML=nav('panel')+'<section class="hero rd-banner"><div><small>R&amp;D · Gestão de produto</small><h1>Lista de Desenvolvimento Chase</h1><p>Acompanhe as peças da abertura da ficha até o lançamento.</p></div>'+(state.admin?btn('＋ Abrir ficha','new','primary'):'')+'</section>'+supplierNavigation()+'<div class="metrics">'+stages.slice(0,3).map(stage=>[stage,scopedProducts.filter(p=>p.status===stage).length]).map(([l,n])=>'<div class="metric">'+l+'<b>'+n+'</b></div>').join('')+'</div><div class="sectionhead"><h2>Produtos</h2>'+(state.admin?'<a class="textlink sub" href="#simulacao-multa">Ver simulação de multa</a>':'')+'<a class="textlink sub" href="#exemplo">Ver ficha de exemplo</a></div><div class="filters"><input id="search" aria-label="Buscar produto ou coleção" placeholder="Buscar produto ou coleção" value="'+esc(filters.q)+'"><select id="ft" aria-label="Etapa">'+options([['','Todas as etapas'],...stages.map(s=>[s,s])],filters.stage)+'</select><input type="month" id="fm" aria-label="Mês de lançamento" value="'+esc(filters.month)+'"><select id="fy" aria-label="Ano Desenvolvimento">'+yearFilterOptions()+'</select><button type="button" id="overdue-only" aria-pressed="'+Boolean(filters.overdue)+'" style="display:flex;align-items:center;gap:8px;border:1px solid #e2b3ab;border-radius:7px;padding:10px 14px;font-weight:600">Prazos vencidos <span id="overdue-count"></span></button></div><div id="list"></div>';
 function list(){const q=filters.q.toLocaleLowerCase('pt-BR');const matching=scopedProducts.map(p=>({...p,launch:developmentPlan(p).launch})).filter(p=>(!q||[p.finalName,p.name,p.collection,p.setName].some(v=>v?.toLocaleLowerCase('pt-BR').includes(q)))&&(!filters.stage||p.status===filters.stage)&&(!filters.month||p.launch?.startsWith(filters.month))&&(!filters.year||(p.developmentYear||'missing')===filters.year));
 const lateRows=matching.filter(p=>overdueIds.has(p.id));
 const rows=filters.overdue?lateRows:matching;
 const toggle=$('overdue-only');
 toggle.setAttribute('aria-pressed',String(Boolean(filters.overdue)));
 toggle.style.background=filters.overdue?'#a41f18':'#fff3f1';
 toggle.style.color=filters.overdue?'white':'#982525';
 $('overdue-count').textContent='('+lateRows.length+')';
 $('list').innerHTML=rows.length?'<div class="sheet product-list"><div class="prod head"><span>Produto</span><span>Gênero</span><span>Croqui</span><span>Fornecedor</span><span>Etapa</span><span>Lançamento</span><span>Ano Desenvolvimento</span><span>Observações</span></div>'+groupedRows(rows)+'</div>':'<div class="empty"><h3>'+(state.products.length?'Nenhum produto corresponde aos filtros':'Nenhuma ficha aberta')+'</h3><p>'+(state.products.length?'Ajuste a busca ou os filtros.':state.admin?'Abra a primeira ficha para começar o acompanhamento.':'As fichas atribuídas pela CHASE aparecerão aqui.')+'</p></div>';}
 $('overdue-only').onclick=()=>{filters.overdue=!filters.overdue;list();};
 for(const [el,key] of [['search','q'],['ft','stage'],['fm','month'],['fy','year']])$(el).oninput=e=>{filters[key]=e.target.value;list()};list();
}
function editRules(id){
 const supplier=state.suppliers.find(item=>item.id===id);
 if(!supplier||!state.admin)return;
 const days=label('Dias úteis para as próximas pilotos','<input type="number" min="1" max="365" name="pilot_days" required value="'+esc(supplier.pilot_days)+'">');
 const contract=label('Contrato, pagamento e cálculo de multa','<select name="workflow">'+options([['0','Desativado'],['1','Ativado']],supplier.contract_workflow?'1':'0')+'</select>');
 dialog('Regras de '+supplier.name,days+contract,async values=>{
  await post('suppliers/'+encodeURIComponent(id)+'/rules',{version:supplier.version,pilot_days:Number(values.pilot_days),contract_workflow:values.workflow==='1'});
  await route();
 });
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-supplier-rules]');
 if(button)editRules(button.dataset.supplierRules);
});

async function accessView(message=''){
 if(!state.manager)return panel();
 const token=routeEpoch,users=await api("accounts");if(token!==routeEpoch)return;const profile=u=>u.supplier_id?supplier(u.supplier_id):u.manager?'Gerenciador':'Equipe CHASE';
 app.innerHTML=nav('access')+'<section class="hero accessHero"><div><small>ADMINISTRAÇÃO</small><h1>Acessos</h1><p>Gerencie as contas da equipe CHASE e dos fornecedores.</p></div><button class="primary" id="addAccount">＋ Novo acesso</button></section><div class="accessTools"><input id="findAccount" type="search" placeholder="Buscar por nome ou e-mail" aria-label="Buscar contas"><select id="accountGroup" aria-label="Filtrar contas"><option value="">Todos os acessos</option><option value="team">Equipe CHASE</option><option value="manager">Gerenciadores</option><option value="supplier">Fornecedores</option><option value="blocked">Desativados</option></select></div><div id="accounts" class="sheet"></div><p class="meta" role="status">'+esc(message||'Somente gerenciadores podem criar e alterar acessos.')+'</p>';
 function list(){
 const q=$('findAccount').value.toLowerCase().trim(),g=$('accountGroup').value;
 $('accounts').innerHTML=users.map((u,i)=>{
 if(![u.email,u.name,profile(u)].join(' ').toLowerCase().includes(q)||g&&!({team:!u.supplier_id,manager:u.manager,supplier:u.supplier_id,blocked:u.blocked})[g])return '';
 const own=u.own;
 return '<div class="acct"><div><strong>'+esc(u.name||profile(u))+(own?' · Você':'')+'</strong><div class="meta">'+esc(u.email)+'</div></div><span>'+esc(u.supplier_id?'Fornecedor · '+profile(u):profile(u))+'</span><span class="pill '+(u.blocked?'off':'')+'">'+(u.blocked?'Desativado':'Ativo')+'</span><div>'+(!own?'<button data-edit="'+i+'">Editar</button> ':'')+'<button data-pass="'+i+'">Alterar senha</button></div></div>'
 }).join('')||'<p style="padding:20px">Nenhum acesso encontrado.</p>';
 }
 $('findAccount').oninput=$('accountGroup').onchange=list;list();
 $('addAccount').onclick=()=>accountDialog();
 $('accounts').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 const reset=b.dataset.pass!==undefined;accountDialog(users[b.dataset.pass??b.dataset.edit],reset);
 };
}
function accountDialog(user,reset=false){
 if(!state.manager)return;
 const u=user||{},role=u.supplier_id?'supplier':u.manager?'manager':'team';
 const password='<p class="meta">Use uma senha individual de pelo menos 12 caracteres.</p><label>Nova senha<input type="password" autocomplete="new-password" name="secret" required minlength="12"></label><label>Confirmar senha<input type="password" autocomplete="new-password" name="repeat" required minlength="12"></label>';
 const body=reset?'<strong>'+esc(u.email)+'</strong>'+password:
 '<label>Nome<input name="person" maxlength="100" value="'+esc(u.name||'')+'"></label><label>E-mail<input type="email" name="email" required value="'+esc(u.email||'')+'"></label><label>Perfil<select id="accessRole" name="profile">'+options([['team','Equipe CHASE'],['manager','Gerenciador'],['supplier','Fornecedor']],role)+'</select></label><p id="roleHelp" class="meta"></p><label id="accessCompany">Fornecedor<select name="company" id="company">'+options([['','Selecione'],...state.suppliers.map(s=>[s.id,s.name])],u.supplier_id)+'</select></label>'+(user?'<label>Situação<select name="status">'+options([['on','Ativo'],['off','Desativado']],u.blocked?'off':'on')+'</select></label>':password);
 dialog(reset?'Alterar senha':user?'Editar acesso':'Novo acesso',body,async b=>{
 if(!state.manager)throw Error('Acesso restrito.');
 if(!user||reset){
 if(!b.secret||b.secret.length<12||b.secret!==b.repeat)throw Error('Confira a senha e a confirmação.');
 }
 const key=user?{id:u.id,version:u.version}:{};
 const body=reset?{...key,action_type:'password',password:b.secret}:
 {...key,person:b.person,email:b.email,profile:b.profile,company:b.company,status:b.status||'on',...(!user?{password:b.secret}:{})};
 await post('accounts',body);
 $('dbody').replaceChildren();
 await accessView(reset?'Senha atualizada.':user?'Acesso atualizado.':'Acesso criado.');
 },reset?'Alterar senha':user?'Salvar alterações':'Criar acesso');
 if(!reset){
 const sync=()=>{const r=$('accessRole').value;$('accessCompany').style.display=r==='supplier'?'block':'none';$('company').required=r==='supplier';$('roleHelp').textContent=({team:'Todos os produtos, coleções, fornecedores e pagamentos. Sem gestão de usuários.',manager:'Todo o portal, incluindo senhas e permissão para nomear outros gerenciadores.',supplier:'Somente os projetos do fornecedor selecionado e as coleções liberadas.'})[r]};
 $('accessRole').onchange=sync;sync();
 }
}

function suppliers(){app.innerHTML=nav('supplier')+'<section class="hero"><div><small>Acesso ao portal</small><h1>Fornecedores</h1><p>Cada contato acessa apenas as fichas do próprio fornecedor.</p></div>'+(state.manager?btn('＋ Vincular contato','supplier','primary'):'')+'</section><div class="sectionhead"><h2>Fornecedores cadastrados</h2></div>'+(state.suppliers.length?'<div class="sheet">'+state.suppliers.map(s=>'<div class="contact"><strong>'+esc(s.name)+'</strong><span><button type="button" class="textlink" data-supplier-rules="'+esc(s.id)+'">Regras</button> · <span class="meta">'+state.contacts.filter(c=>c.supplier_id===s.id).map(c=>esc(c.email)).join(' · ')+'</span></span></div>').join('')+'</div>':'<div class="empty">Nenhum fornecedor cadastrado.</div>');}
const history=k=>detail.revisions.filter(r=>r.field===k).sort((a,b)=>b.version-a.version);
const colorPalette=new Map([
 ['sand','#d4c4ab'],['raw','#e1d6c2'],['natural','#e8dfcb'],['chocolate','#65483b'],
 ['black','#222224'],['preto','#222224'],['white','#ffffff'],['branco','#ffffff'],
 ['coffee','#614436'],['cafe','#614436'],['urban grey','#818489'],['urban gray','#818489'],
 ['wheat','#d9c39d'],['brownie','#593b32'],['bege','#d4c3a8'],['beige','#d4c3a8'],['cinza','#999b9d'],
 ['off white','#f5f1e7'],['snow','#f6f7f8'],['dark brown','#4a352a'],['chocolate martini','#685046'],
 ['tibetan red','#873e46'],['burgundy','#722c41'],['dark sea','#364854'],['poseidon','#315966'],
 ['azul','#58779c'],['verde','#65816c'],['vermelho','#b64448'],['rosa','#d994ac'],
 ['amarelo','#e3c56d'],['laranja','#d48955'],['roxo','#80668e'],['marrom','#795748']
]);
function fieldValueHTML(k,value){
 if(k==='launchPlan'){const v=JSON.parse(value);return esc(Object.values(v.completed||{}).filter(Boolean).length+' de '+Object.keys(dropDates).length+' etapas concluídas');}
 if(k!=='color'||!value)return esc(display(k,value));
 const names=value.split(/[/,;|\n]+/).map(s=>s.trim()).filter(Boolean);
 if(!names.length)return esc(value);
 return '<span class="color-list">'+names.map(name=>{
  const key=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[-\s]+/g,' ');
  const tone=colorPalette.get(key);
  const square=tone?'<i class="color-swatch" aria-hidden="true" style="--tone:'+tone+'"></i>':'<i class="color-swatch unassigned" aria-hidden="true"></i>';
  return '<span class="color-item">'+square+'<span>'+esc(name)+'</span></span>';
 }).join(' ')+'</span>';
}
function revisionLine(k,r,showField=false){return '<div class="hist"><strong>'+(showField?esc(labels[k])+' · ':'')+fieldValueHTML(k,r.value)+'</strong><span class="meta">Versão '+r.version+' · '+esc(stamp(r.updated))+' · '+esc(r.author)+'</span>'+(fileFields.includes(k)?'<a class="sub textlink" href="/api/products/'+esc(detail.id)+'/file/'+k+'/'+r.version+'">Baixar esta versão</a>':'')+'</div>';}
function selectedPriceLevel(product){
 const latest=product.revisions.filter(r=>r.field==='productLevels').sort((a,b)=>b.version-a.version)[0];
 return resolvedPriceLevel(latest?.value,product.sourceFields);
}
function priceResult(cost,raw){
 const factor=String(raw).trim().replace(',','.');
 if(!/^\d{1,6}(\.\d{1,6})?$/.test(factor))return {valid:false,low:false,pv:''};
 const low=Number(factor)<5;
 if(cost===''||cost==null)return {valid:true,low,pv:''};
 const [whole,part='']=String(cost).split('.'),cents=BigInt(whole)*100n+BigInt(part.padEnd(2,'0').slice(0,2));
 const [units,decimal='']=factor.split('.'),scale=10n**BigInt(decimal.length);
 const total=(2n*cents*(BigInt(units)*scale+BigInt(decimal||0))+scale)/(2n*scale);
 return {valid:true,low,pv:String(total/100n)+'.'+String(total%100n).padStart(2,'0')};
}
function paymentList(rows){
 const cells=rows.sort((a,b)=>a.number.localeCompare(b.number,'pt-BR',{numeric:true})).map(r=>{
  const data=JSON.parse(r.value),v=paymentView(data);
  const penalty=usesContractWorkflow(r.supplier_id)?purchasePenalty(penaltyModels(r.supplier_id,r.number),r.number,r.contractTotal||data.total,scheduleClock.format(new Date())):null;
  const estimate=!penalty?'—':penalty.total===null?'Cálculo pendente':money(penalty.total/100);
  return '<tr>'+[r.number+(r.description?' · '+r.description:''),supplier(r.supplier_id),v.total,v.first,v.second,v.paid,v.pending,date(r.revisedDelivery)||'—',estimate].map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>';
 }).join('');
 app.innerHTML=nav('payments')+'<div class="sectionhead"><h2>Pagamentos por pedido</h2></div><div class="sheet pay-table"><table><thead><tr>'+['Pedido','Fornecedor','Valor total','1º pagamento · Entrada','2º pagamento','Valor pago','Valor pendente','Entrega reagendada','Multa estimada'].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+cells+'</tbody></table></div>';
}
function paymentSnapshot(revision){
 return revision?JSON.parse(revision.value):{total:'',paid:''};
}
function paymentView(values){
 const show=v=>v===''?'':money(v);
 const pending=values.total!==''&&values.paid!==''?((Math.round(Number(values.total)*100)-Math.round(Number(values.paid)*100))/100).toFixed(2):'';
 return {total:show(values.total),paid:show(values.paid),pending:show(pending),first:show(values.first??''),second:show(values.second??'')};
}
function paymentSummary(v){const amount=paymentView(JSON.parse(v));return 'Total '+amount.total+(JSON.parse(v).first!==undefined?' · Entrada '+amount.first+' · 2º pagamento '+amount.second:'')+' · Pago '+amount.paid+' · Pendente '+amount.pending;}
function orderFiles(demo){
 const comparison=detail.orderComparison;
 const documentCard=k=>{
  const revisions=history(k),last=revisions[0],attached=last?JSON.parse(last.value):null;
  const status=attached?'<a class="textlink" href="/api/products/'+esc(detail.id)+'/file/'+k+'/'+last.version+'">'+esc(attached.name)+'</a>':'<span class="meta">A anexar</span>';
  return '<div class="card doc-item"><strong>'+esc(labels[k])+'</strong>'+status+(!demo?btn(attached?'Anexar nova versão':'Anexar documento','edit-'+k):'')+(revisions.length?'<details><summary>Histórico do documento</summary>'+revisions.map(r=>revisionLine(k,r)).join('')+'</details>':'')+'</div>';
 };
 const note=comparison?'<p class="'+(comparison.total!==comparison.planner?'order-compare':'meta')+'">Contrato assinado: '+esc(money(comparison.total))+' · Inventory Planner: '+esc(money(comparison.planner))+'.'+(comparison.note?' '+esc(comparison.note):'')+'</p>':'';
 return '<section class="order-docs"><h3>Contrato</h3>'+note+'<div class="grid">'+orderFileFields.map(documentCard).join('')+'</div></section>';
}
function orderSection(demo){
 if(!state.admin)return '<div class="sectionhead"><h2>Pedido</h2></div><div class="grid">'+fieldCard('moq',demo)+'</div>';
 const rows=history('orderPayment'),amount=paymentView(paymentSnapshot(rows[0]));
 const number=history('orderNumber')[0]?.value;
 const lines=rows.map(r=>revisionLine('orderPayment',r)).join('');
 return '<div class="sectionhead"><h2>Pedido</h2></div><div class="grid order-grid">'+['moq','orderMoq','orderNumber'].map(k=>fieldCard(k,demo)).join('')+'<article class="card"><span class="label">Valor do pedido</span><strong class="value">'+esc(amount.total)+'</strong>'+(number?'<span class="meta">Compartilhado entre as fichas do pedido '+esc(number)+'</span>':'')+'<div class="payment-subtotals"><div><span class="label">1º pagamento · Entrada</span><strong>'+esc(amount.first)+'</strong></div><div><span class="label">2º pagamento</span><strong>'+esc(amount.second)+'</strong></div><div><span class="label">Valor pago</span><strong>'+esc(amount.paid)+'</strong></div><div><span class="label">Valor pendente</span><strong>'+esc(amount.pending)+'</strong></div></div>'+(!demo?btn('Atualizar valores','payment-edit'):'')+(rows.length?'<details class="price-extra"><summary>Histórico dos valores</summary>'+lines+'</details>':'')+'</article></div>'+penaltySection(demo)+orderFiles(demo);
}
function inputAmount(raw){
 const s=String(raw??'').trim();
 if(s==='')return '';
 const value=s.includes(',')?s.replace(/^(\d{1,3}(?:\.\d{3})+)(?=,)/,m=>m.replaceAll('.','')).replace(',','.'):s;
 if(!/^\d{1,10}(?:\.\d{1,2})?$/.test(value))throw Error('Informe um valor em reais, como 1.234,56.');
 return Number(value).toFixed(2);
}
function paymentEditor(){
 const latest=history('orderPayment')[0],previous=paymentSnapshot(latest),id=detail.id;
 const number=history('orderNumber')[0]?.value||'';
 const amountInput=(name,value)=>'<input inputmode="decimal" name="'+name+'" placeholder="0,00" value="'+esc(value.replace('.',','))+'">';
 const inputs=label('Valor total do pedido (R$)',amountInput('total',previous.total))+label('1º pagamento · Entrada (R$)',amountInput('first',previous.first||''))+label('2º pagamento (R$)',amountInput('second',previous.second||''))+label('Valor pago (R$)',amountInput('paid',previous.paid))+label('Valor pendente','<output id="payment-pending">'+paymentView(previous).pending+'</output>');
 const values=b=>normalizedPayment(JSON.stringify({total:inputAmount(b.total),first:inputAmount(b.first),second:inputAmount(b.second),paid:inputAmount(b.paid)}));
 dialog('Valor do pedido',inputs,async b=>{
  await post('products/'+id+'/fields/orderPayment',{value:values(b),orderNumber:number},{'X-Field-Version':String(latest?.version||0)});
  detail=await api('products/'+id);ficha();notify('Valores do pedido atualizados.');
 });
 const form=$('dialogForm'),fields=form.elements;
 function preview(){
  fields.paid.readOnly=Boolean(fields.first.value||fields.second.value);
  try{
   const sum=JSON.parse(values(Object.fromEntries(new FormData(form))));
   if(fields.paid.readOnly)fields.paid.value=sum.paid.replace('.',',');
   $('payment-pending').textContent=paymentView(sum).pending;
  }catch{$('payment-pending').textContent='Confira os valores';}
 }
 for(const k of ['total','first','second','paid'])fields[k].oninput=preview;
 preview();
}


function priceSection(demo){
 const heading='<div class="sectionhead"><div class="owner-title"><h2>Informações e Precificação</h2>'+ownerBadge('CHASE')+'</div></div>';
 const costCard=fieldCard('cost',demo);
 if(!state.admin)return heading+'<div class="grid">'+costCard+'</div>';
 const level=selectedPriceLevel(detail),cost=history('cost')[0]?.value||'',factor=history('factor')[0]?.value||'5';
 const result=priceResult(cost,factor),disabled=demo?' disabled':'';
 const edits=['productLevels','levelScore','cost','factor','retailPrice'].map(k=>'<div><strong>'+esc(labels[k])+'</strong>'+history(k).map(r=>revisionLine(k,r)).join('')+'</div>').join('');
 return heading+'<div class="price-editor card"><label class="price-control">Nível do produto<select id="price-level"'+disabled+'>'+options([['','Selecione o nível'],...priceLevels.map(v=>[v,v])],level)+'</select></label><label class="price-control">Nível (1–5)<select id="price-score"'+disabled+'>'+options([['','Selecione'],...['1','2','3','4','5'].map(n=>[n,n])],history('levelScore')[0]?.value||'')+'</select></label>'+costCard+'<form id="factor-form" class="price-control"><label for="price-factor">Fator</label><div class="factor-input"><input id="price-factor" name="factor" inputmode="decimal" required value="'+esc(factor.replace('.',','))+'"'+disabled+'>'+(!demo?'<button type="submit">Salvar fator</button>':'')+'</div></form><div class="price-control">PV (preço de venda)<output id="price-result" aria-live="polite" class="'+(result.low?'price-low':'')+'">'+esc(result.pv?money(result.pv):'')+'</output><span id="price-warning" class="price-low" '+(result.low?'':'hidden')+'>Precificação abaixo do sugerido</span></div><span id="price-message" role="status"></span></div><details class="price-extra"><summary>Histórico da precificação</summary>'+edits+'</details>';
}
function previewFactor(){
 const result=priceResult(history('cost')[0]?.value||'',$('price-factor').value);
 $('price-result').textContent=result.valid?(result.pv?money(result.pv):''):'—';
 $('price-result').classList.toggle('price-low',result.low);$('price-warning').hidden=!result.low;
 $('price-message').textContent=result.valid?'':'Digite um fator válido, por exemplo 5 ou 4,5.';
 return result.valid;
}
async function savePriceField(k,value){
 const id=detail.id,base=history(k)[0]?.version||0;
 try{
  await post('products/'+id+'/fields/'+k,{value},{'X-Field-Version':String(base)});
  const updated=await api('products/'+id);if(detail.id!==id||!$('price-factor'))return;
  const draft=$('price-factor').value;detail=updated;ficha();
  if(k!=='factor'){$('price-factor').value=draft;previewFactor();}
  $('price-message').textContent=k==='factor'?'Fator salvo.':'Nível salvo.';
 }catch(e){if(detail.id===id&&$('price-message')){$('price-message').textContent=e.message;if(k==='productLevels')$('price-level').value=selectedPriceLevel(detail);if(k==='levelScore')$('price-score').value=history('levelScore')[0]?.value||'';}}
}
document.addEventListener('input',e=>{if(e.target.id==='price-factor')previewFactor();});
document.addEventListener('change',e=>{if(e.target.id==='price-level')savePriceField('productLevels',e.target.value);if(e.target.id==='price-score')savePriceField('levelScore',e.target.value);});
document.addEventListener('submit',e=>{if(e.target.id!=='factor-form')return;e.preventDefault();if(previewFactor())savePriceField('factor',$('price-factor').value.trim().replace(',','.'));});

function pricingOrigin(k){
 const col={cost:'N',factor:'O',retailPrice:'P'}[k];
 if(!col||!detail.sourceFields)return '';
 const values=detail.sourceFields.find(f=>f.col===col)?.values||[];
 const levels=detail.sourceFields.find(f=>f.col==='J')?.values||[];
 const matches=values.map(([cell])=>[cell,levels.find(([j])=>j.slice(1)===cell.slice(1))?.[1]]).filter(([,level])=>level);
 return matches.length?'<span class="meta">Origem na planilha · '+matches.map(([cell,level])=>esc(level)+' ('+esc(cell)+')').join(', ')+'</span>':'';
}
function fittingPhotoURL(r,file,i){
 return '/api/products/'+encodeURIComponent(detail.id)+'/file/fitting/'+r.version+'?photo='+i;
}
function fittingRecord(r){
 const data=JSON.parse(r.value);
 const lines=[['Descrição',data.description],['F ou M',data.fit],['Fábrica',data.factory],['Data',date(data.date)],['Vídeo de prova enviado para',data.videoTo],['Observações e ajustes',data.notes]];
 const info=lines.filter(([,v])=>v).map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('');
 const photos=data.photos.map((file,i)=>'<button type="button" class="fit-thumb" data-act="fitting-photo" data-version="'+r.version+'" data-index="'+i+'" aria-label="Ampliar foto '+(i+1)+' da prova '+r.version+'"><img loading="lazy" src="'+esc(fittingPhotoURL(r,file,i))+'" alt="'+esc(file.name)+'"></button>').join('');
 return '<dl class="fit-info">'+info+'</dl><div class="fit-photos">'+photos+'</div>';
}
function fittingCard(demo){
 const rows=history('fitting');
 const latest=rows.length?JSON.parse(rows[0].value).status:'';
 const tones={'Aprovado':'approved','Reprovado':'rejected','Aprovado com ajustes':'adjustments','Repilotar':'repeat'};
 const badge=fittingStatuses.includes(latest)?'<span class="fit-status '+tones[latest]+'">'+esc(latest)+'</span>':'';
 const records=rows.map((r,i)=>{
  const data=JSON.parse(r.value);
  return '<details '+(i===0?'open':'')+'><summary>Prova '+r.version+(data.date?' · '+esc(date(data.date)):'')+(data.status?' · '+esc(data.status):'')+'</summary>'+fittingRecord(r)+'</details>';
 }).join('');
 return '<article class="card fitting"><div class="fit-head"><div class="fit-title"><h3>Ficha de prova</h3>'+badge+'</div>'+(!demo?btn('Registrar prova','new-fitting'):'')+'</div>'+(records||'<p class="meta">Nenhuma prova registrada.</p>')+'</article>';
}
function newFitting(){
 const id=detail.id,version=history('fitting')[0]?.version||0;
 const field=(title,k,value='')=>label(title,'<input name="'+k+'" maxlength="3000" value="'+esc(value)+'">');
 const form=label('Descrição','<input name="description" required maxlength="3000" value="'+esc(currentProductName()||'')+'">')+label('F ou M','<select name="fit">'+options([['','Selecione'],['F','Feminino'],['M','Masculino']],'')+'</select>')+field('Fábrica','factory',supplier(detail.supplier_id))+label('Data da prova','<input type="date" name="date">')+field('Vídeo de prova enviado para','videoTo')+label('Observações e ajustes','<textarea name="notes" maxlength="3000"></textarea>')+label('Fotos da prova','<input type="file" name="photos[]" accept="image/jpeg,image/png,image/webp" multiple><small>JPG, PNG ou WebP · até 8 MB por foto</small>');
 const status=label('Status da prova','<select name="status">'+options([['','Selecione o status'],...fittingStatuses.map(s=>[s,s])],'')+'</select>');
 dialog('Registrar prova',status+form,async()=>{
  const body=new FormData($('dialogForm'));readFitting(body);
  await api('products/'+id+'/fields/fitting',{method:'POST',headers:{'X-Field-Version':String(version)},body});
  detail=await api('products/'+id);ficha();notify('Prova registrada.');
 },'Salvar prova');
}
const fieldOwners={finalName:'João',cost:'Fornecedor',moq:'Fornecedor'};
function ownerBadge(owner){
 if(!owner)return '';
 return '<span class="owner-badge '+(owner==='CHASE'?'owner-team':'owner-supplier')+'" title="Responsável pela ação"><i class="owner-icon" aria-hidden="true"></i><span>'+esc(owner)+'</span></span>';
}
function currentProductName(){return history('finalName')[0]?.value||history('name')[0]?.value||'';}
function fieldCard(k,demo,pricing=false){
 if(k==='fitting')return fittingCard(demo);
 const rows=history(k),latest=k==='name'?{value:currentProductName()}:rows[0],open=expanded.has(k),editable=!demo&&(state.admin||!protectedFields.includes(k));
 return '<article class="card '+k+'" data-pricing="'+pricing+'"><button type="button" class="field" data-field="'+k+'" aria-expanded="'+open+'"><span><span class="owner-title"><span class="label">'+esc(pricing&&k==='cost'?'Cost Price (preço de custo)':labels[k])+'</span>'+ownerBadge(fieldOwners[k])+'</span><strong class="value">'+(latest?.value?fieldValueHTML(k,latest.value):'')+'</strong>'+(pricing?pricingOrigin(k):'')+'</span><span class="glyph" aria-hidden="true">'+(open?'−':'+')+'</span></button>'+(open?'<div class="history"><b class="sub">Histórico do campo</b>'+(rows.length?rows.map(r=>revisionLine(k,r)).join(''):'<p class="muted">Nenhum registro.</p>')+(editable?'<div class="actions">'+btn(fileFields.includes(k)?'Enviar arquivo':'Atualizar campo','edit-'+k)+'</div>':'')+'</div>':'')+'</article>';
}
function sketchURL(r,id=detail.id){return '/api/products/'+encodeURIComponent(id)+'/file/sketch/'+r.version+'?preview=1';}
function sketchHeader(demo){
 const r=history('sketch')[0],src=r?sketchURL(r):'';
 const upload=state.admin&&!demo;
 return '<div class="sketch-box">'+(src?'<button type="button" data-act="zoom-sketch" class="sketch-thumb" aria-label="Ampliar croqui"><img src="'+esc(src)+'" alt="Croqui de '+esc(currentProductName())+'"></button>':upload?btn('＋ Adicionar croqui','edit-sketch','sketch-empty'):'<span class="sketch-empty">Croqui a incluir</span>')+'</div>';
}
function zoomSketch(){const r=history('sketch')[0];if(!r)return;dialog('Croqui do produto','<img class="sketch-zoom" src="'+esc(sketchURL(r))+'" alt="'+esc(currentProductName())+'">',async()=>{});$('dactions').innerHTML=btn('Fechar','close');}
function ficha(){const demo=detail.id==='exemplo';app.innerHTML=nav('panel')+'<a href="#painel" class="back">‹ Voltar para produtos</a><section class="hero product-hero"><div class="product-heading">'+sketchHeader(demo)+'<div><small>'+esc(demo?'Ficha de exemplo':supplier(detail.supplier_id))+'</small><h1>'+esc(currentProductName())+'</h1></div></div>'+(state.admin&&!demo?'<button type="button" class="badge" data-act="edit-status" aria-label="Alterar etapa: '+esc(history('status')[0]?.value)+'">'+esc(history('status')[0]?.value)+' ▾</button>':'<span class="badge">'+esc(history('status')[0]?.value)+'</span>')+'</section>'+setLinks()+'<section class="product-observations"><h2>Observações</h2>'+observations(detail.pendingFields||currentInfo(detail.revisions,detail.sourceFields),{status:history('status')[0]?.value,notes:history('notes')[0]?.value})+'</section>'+'<p class="panelnote">'+(demo?'Dados ilustrativos. ':'')+'Clique no valor de um campo para consultar suas versões.</p>'+Object.entries(groups).map(([g,keys])=>g==='Cronograma'?'<section class="development-block">'+scheduleSection(demo):g==='Precificação'?priceSection(demo):g==='Pedido'?orderSection(demo)+'</section>'+productLaunchForm(demo):'<div class="sectionhead"><h2>'+g+'</h2></div><div class="grid">'+keys.map(k=>fieldCard(k,demo,g==='Precificação')).join('')+'</div>').join('')+'<div class="sectionhead"><h2>Histórico completo</h2></div><div class="sheet timeline">'+detail.revisions.map(r=>revisionLine(r.field,r,true)).join('')+'</div>';bindProductLaunch(demo);}
const label=(title,input)=>'<label class="form">'+title+input+'</label>';
function dialog(title,body,save,action='Salvar'){saveDialog=save;$('dtitle').textContent=title;$('dbody').innerHTML=body;$('error').textContent='';$('dactions').innerHTML=btn('Cancelar','close')+'<button class="primary">'+action+'</button>';if(!modal.open)modal.showModal();}
function supplierDialog(after){if(!state.manager)return;dialog('Vincular fornecedor',label('Nome do fornecedor','<input name="name" list="vendors" required maxlength="120"><datalist id="vendors">'+state.suppliers.map(s=>'<option value="'+esc(s.name)+'">').join('')+'</datalist>')+label('E-mail do contato','<input type="email" name="email" required>')+label('Senha individual (mínimo de 12 caracteres)','<input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="72" required>'),async b=>{await post('suppliers',b);state=await api('portal');if(after){newDialog();return false}await route();},'Vincular contato');}
function newDialog(){if(!state.suppliers.length){supplierDialog(true);return}dialog('Abrir ficha de produto',label('Nome do produto','<input name="name" required maxlength="160">')+label('Gênero',genderSelect('gender',''))+label('Fornecedor','<select name="supplier_id" required>'+options([['','Selecione'],...state.suppliers.map(s=>[s.id,s.name])],filters.supplier)+'</select>')+label('Coleção','<input name="collection">')+label('Ano Desenvolvimento','<input type="number" min="1000" max="9999" name="developmentYear" placeholder="AAAA">')+label('Lançamento previsto','<input type="date" name="launch">'),async b=>{const r=await post('products',b);location.hash='produto/'+r.id;},'Abrir ficha');}
function edit(k){const latest=history(k)[0],v=latest?.value||'';let input;
 if(k==='developmentType'||k==='pilotCount'){
  const plan=developmentPlan(detailSchedule());
  const choices=k==='developmentType'?['Casual','Fitness']:['1','2','3'];
  input='<select name="value">'+options(choices.map(x=>[x,x]),k==='developmentType'?plan.type:String(plan.rounds))+'</select>';
 }
 else if(fileFields.includes(k))input='<input type="file" required name="value" accept="'+(k==='contractFile'?'.pdf,.docx':k==='plannerFile'||k==='tech'?'application/pdf':'image/jpeg,image/png,image/webp')+'">';
 else if(k==='modelContractValue'){
  const data=v?JSON.parse(v):null,number=history('orderNumber')[0]?.value;
  input='<input name="value" inputmode="decimal" placeholder="0,00" value="'+esc(data?.number===number?data.amount.replace('.',','):'')+'">';
 }
 else if(k==='finalName')input='<input name="value" maxlength="200" value="'+esc(v)+'">';
 else if(k==='gender')input=genderSelect('value',v);
 else if(k==='setName')input='<input name="value" list="set-names" maxlength="120" value="'+esc(v)+'" placeholder="Escolha ou digite o nome"><datalist id="set-names">'+[...new Set(state.products.map(p=>p.setName).filter(Boolean))].map(n=>'<option value="'+esc(n)+'">').join('')+'</datalist>';
 else if(k==='status')input='<select name="value">'+options(stages.map(x=>[x,x]),v)+'</select>';
 else if(k==='levelScore')input='<select name="value">'+options([['',''],...['1','2','3','4','5'].map(n=>[n,n])],v)+'</select>';
 else if(k==='moq')input='<input type="text" name="value" maxlength="17" placeholder="Ex.: 50 ou 50 por cor" value="'+esc(v)+'">';
 else if(['cost','factor','retailPrice'].includes(k))input='<input name="value" inputmode="decimal" placeholder="0,00" value="'+esc(v.replace('.',','))+'">';
 else if(k==='developmentYear')input='<input type="number" min="1000" max="9999" name="value" placeholder="AAAA" value="'+esc(v)+'">';
 else if(dateFields.includes(k))input='<input type="date" name="value" value="'+esc(v)+'">';
 else input='<textarea name="value" maxlength="3000" '+('')+'>'+esc(v)+'</textarea>';
 dialog('Atualizar campo',label(labels[k],input),async b=>{const path='products/'+detail.id+'/fields/'+k,h={'X-Field-Version':String(latest?.version||0)};
 if(orderDateFields.includes(k))h['X-Order-Number']=encodeURIComponent(history('orderNumber')[0]?.value||'');
  if(fileFields.includes(k)){const file=b.value;if(file.size>8*1024*1024)throw Error('O limite por arquivo é 8 MB.');await api(path,{method:'POST',headers:{...h,'Content-Type':file.type,'X-Filename':encodeURIComponent(file.name),'X-Order-Number':encodeURIComponent(history('orderNumber')[0]?.value||'')},body:file});}
 else if(k==='modelContractValue')await post(path,{value:JSON.stringify({number:history('orderNumber')[0]?.value,amount:inputAmount(b.value)})},h);
 else await post(path,{value:['cost','factor','retailPrice'].includes(k)?b.value.trim().replace(',','.'):b.value},h);
 detail=await api('products/'+detail.id);if(['finalName','namedOn','setName','setPiece','name','orderNumber','modelContractValue','delivery','revisedDelivery','finalReceived','pilotApproval','status'].includes(k))state=await api('portal');expanded.add(k);ficha();notify('Campo atualizado.');});}
document.getElementById('close-dialog').onclick=()=>modal.close();
const dialogForm=$('dialogForm');
modal.addEventListener('close',()=>{dialogForm.reset();$('dbody').replaceChildren();saveDialog=null;});
async function saveOpenDialog(){
 const button=$('dactions').querySelector('.primary');
 if(!modal.open||!button||button.disabled||!dialogForm.reportValidity())return;
 button.disabled=true;
 $('error').textContent='';
 try{
  const values=Object.fromEntries(new FormData(dialogForm));
  const result=await saveDialog(values);
  if(result!==false){modal.close();dialogForm.reset();}
 }catch(err){
  $('error').textContent=err.message||'Não foi possível salvar. Tente novamente.';
 }finally{
  button.disabled=false;
 }
}
$('dactions').onclick=e=>{
 if(!e.target.closest('button.primary'))return;
 e.preventDefault();
 saveOpenDialog();
};
dialogForm.onsubmit=e=>{e.preventDefault();saveOpenDialog();};
document.addEventListener('click',e=>{const target=e.target.closest('button');if(!target)return;if(target.dataset.supplierTab!==undefined){filters.supplier=target.dataset.supplierTab;panel();document.querySelector('.supplier-tabs [aria-pressed="true"]')?.focus();return;}const {act,field,open}=target.dataset;if(open){location.hash='produto/'+open;return}if(field){if(expanded.has(field))expanded.delete(field);else expanded.add(field);const scope=target.closest('article').dataset.pricing;for(const button of document.querySelectorAll('[data-field="'+field+'"]')){const card=button.closest('article');card.outerHTML=fieldCard(field,detail.id==='exemplo',card.dataset.pricing==='true');}document.querySelector('article[data-pricing="'+scope+'"] [data-field="'+field+'"]').focus();return}
 if(act==='new-fitting')newFitting();else if(act==='fitting-photo'){
  const r=history('fitting').find(r=>r.version===Number(target.dataset.version));
  if(!r)return;const i=Number(target.dataset.index),file=JSON.parse(r.value).photos[i];if(!file)return;
  dialog('Foto da prova '+r.version,'<img class="sketch-zoom" src="'+esc(fittingPhotoURL(r,file,i))+'" alt="'+esc(file.name)+'">',async()=>{});
  $('dactions').innerHTML=btn('Fechar','close');
 }else if(act==='payment-edit')paymentEditor();else if(act==='zoom-sketch')zoomSketch();else if(act==='new')newDialog();else if(act==='supplier')supplierDialog(false);else if(act==='close')modal.close();else if(act?.startsWith('edit-'))edit(act.slice(5));});
async function route(){const token=++routeEpoch;try{const result=await api('portal');if(token!==routeEpoch)return;state=result;$('identity').textContent=state.admin?'Equipe CHASE':supplier(state.suppliers[0]?.id);const hash=location.hash.slice(1);expanded=new Set();
 if(canReadDrops()&&(hash==='colecoes'||(hash==='nova-colecao'&&state.admin)||hash.startsWith('colecao/'))){
  if(hash==='nova-colecao'){dropEditor({});return;}
  const rows=await api('drops');if(token!==routeEpoch)return;
  if(hash==='colecoes')dropGallery(rows);else{const item=rows.find(d=>d.id===decodeURIComponent(hash.slice(8)));if(!item)throw Error('Coleção não encontrada.');dropEditor(item);}
 }
 else if(hash.startsWith('produto/')){const r=await api('products/'+encodeURIComponent(hash.slice(8)));if(token!==routeEpoch)return;detail=r;ficha();}
 else if(hash==='simulacao-multa'&&state.admin){app.innerHTML=nav('panel')+'<a class="back" href="#painel">‹ Voltar para produtos</a>'+penaltyDemo();}
 else if(hash==='pagamentos'&&state.admin){const rows=await api('payments');if(token===routeEpoch)paymentList(rows);}
 else if(hash==='exemplo'){detail=sample();expanded.add('cost');ficha();}
 else if(hash==='acessos'&&state.manager)await accessView();else if(hash==='fornecedores'&&state.admin)suppliers();else panel();
 }catch(e){if(token!==routeEpoch)return;app.innerHTML='<section class="hero"><div><small>CHASE</small><h1>Desenvolvimento de produtos</h1><p>'+esc(e.message)+'</p></div>'+(e.status===401?'<a target="_top" class="btn primary" href="/">Entrar no portal</a>':'<a href="#painel" class="btn">Voltar ao painel</a>')+'</section>';}}
window.addEventListener('hashchange',route);route();
