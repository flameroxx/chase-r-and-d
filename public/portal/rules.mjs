const fittingStatuses=['Aprovado','Reprovado','Aprovado com ajustes','Repilotar'];
const fittingTextFields=['description','status','fit','factory','date','videoTo','notes'];
const fittingImageTypes=['image/jpeg','image/png','image/webp'];
function readFitting(form){
 const data={};
 for(const k of fittingTextFields){
  const value=form.get(k)||'';
  if(typeof value!=='string'||value.length>3000)throw Error('Revise as informações da prova.');
  data[k]=value.trim();
 }
 if(!data.description)throw Error('Informe a descrição da prova.');
 if(data.status&&!fittingStatuses.includes(data.status))throw Error('Selecione um status válido para a prova.');
 if(data.fit&&!['F','M'].includes(data.fit))throw Error('Selecione F ou M.');
 if(data.date&&(!/^\d{4}-\d{2}-\d{2}$/.test(data.date)||isNaN(Date.parse(data.date))||new Date(data.date).toISOString().slice(0,10)!==data.date))throw Error('Confira a data da prova.');
 const files=form.getAll('photos[]').filter(f=>typeof f!=='string'&&f.name);
 if(files.some(f=>!fittingImageTypes.includes(f.type)||!f.size||f.size>8*1024*1024))throw Error('Use fotos JPG, PNG ou WebP com até 8 MB cada.');
 return {data,files};
}

function normalizedModelValue(value){
 let data;try{data=JSON.parse(value);}catch{throw Error('Revise o valor contratado.');}
 if(!data||typeof data.number!=='string'||!data.number.trim()||data.number.length>100||typeof data.amount!=='string'||(data.amount!==''&&!/^\d{1,10}(\.\d{1,2})?$/.test(data.amount)))throw Error('Informe o valor contratado do modelo em reais.');
 return JSON.stringify({number:data.number.trim(),amount:data.amount===''?'':Number(data.amount).toFixed(2)});
}
function normalizedPayment(value){
 let data;try{data=JSON.parse(value);}catch{throw Error('Confira os valores do pedido.');}
 function normalize(n){
  if(n==='')return '';
  if(typeof n!=='string'||!/^\d{1,10}(\.\d{1,2})?$/.test(n))throw Error('Informe os valores em reais, com até duas casas decimais.');
  return Number(n).toFixed(2);
 }
 const total=normalize(data?.total),first=normalize(data?.first??''),second=normalize(data?.second??'');
 const split=first!==''||second!=='';
 const paid=split?((Math.round(Number(first)*100)+Math.round(Number(second)*100))/100).toFixed(2):normalize(data?.paid);
 if(total!==''&&paid!==''&&Number(paid)>Number(total))throw Error('O valor pago supera o valor do pedido.');
 return JSON.stringify(split?{total,paid,first,second}:{total,paid});
}

const priceLevels=['Premium','Standard','Basic'];
function resolvedPriceLevel(current,records=[]){
 if(priceLevels.includes(current))return current;
 if(!current||!current.includes('\n'))return '';
 const costCells=records.find(f=>f.col==='N')?.values||[];
 const levels=records.find(f=>f.col==='J')?.values||[];
 const matched=costCells.map(([cell])=>levels.find(([j])=>j.slice(1)===cell.slice(1))?.[1]);
 return matched.length===1&&priceLevels.includes(matched[0])?matched[0]:'';
}

const genders=['Feminino','Masculino'];
function missingProductInfo(values,sourceFields){
 const missing=[];
 if(!values.finalName?.trim())missing.push('finalName');
 if(!resolvedPriceLevel(values.productLevels,sourceFields))missing.push('productLevels');
 if(!/^[1-5]$/.test(values.levelScore||''))missing.push('levelScore');
 if(!values.cost?.trim())missing.push('cost');
 if(!values.moq?.trim())missing.push('moq');
 return missing;
}
function currentInfo(revisions,sourceFields){
 const newest={};
 for(const r of revisions){
  if(!newest[r.field]||r.version>newest[r.field].version)newest[r.field]=r;
 }
 return missingProductInfo(Object.fromEntries(Object.entries(newest).map(([k,r])=>[k,r.value])),sourceFields);
}

const dropStatuses={
 receipt:['Recebimento','Não Recebido','Na Logística','Recebido'],
 site:['Site','Não Recebido','Na Logística','Recebido'],
 distribution:['Distribuição','Em distribuição','Distribuído'],
 studio:['Foto Estúdio','Pendente','Feito'],
 girl:['Foto ChaseGirl','Enviado (aguardando recebimento)','Feito']
};
const dropDates={
 purchase:'Pedido de compra',photo:'Peça foto',shoot:'Shooting',media:'Mídias / catálogo / cadastro de produto',
 expected:'Previsão de entrega',actual:'Entrega real',logistics:'Recebimento na logística',
 siteArrival:'Recebimento no site',stores:'Recebimento nas lojas',launch:'Data de lançamento'
};
function validateDrop(input){
 const bad=msg=>{throw Object.assign(Error(msg),{status:400});};
 const str=(v,limit)=>{if(typeof v!=='string'||v.length>limit)bad('Revise os dados da coleção.');return v.trim();};
 if(!input||typeof input!=='object')bad('Coleção inválida.');
 const d={};
 for(const key of ['name','pantone','colorName','month','hex','influencer'])d[key]=str(input[key]??'',key==='influencer'?1500:160);
 if(!d.name||!/^#[a-f0-9]{6}$/i.test(d.hex))bad('Informe o nome do drop e uma cor válida.');
 if(d.month&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.month))bad('Mês inválido.');
 Object.assign(d,launchValues(input));
 if(!Array.isArray(input.products)||input.products.length>500)bad('Confira a lista de produtos.');
 const names=new Set();
 d.products=input.products.map(p=>{
  const name=str(p?.name,200),key=name.toLocaleLowerCase('pt-BR');
  if(!name||names.has(key))bad('Use um nome distinto por produto.');
  names.add(key);
  const product={name,selected:p.selected===true};
  if(p.photo){
   product.photo=str(p.photo,80000);
   if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(product.photo))bad('Foto inválida.');
  }
  return product;
 });
 return d;
}


function launchValues(input){
 const bad=msg=>{throw Object.assign(Error(msg),{status:400});};
 if(!input||typeof input!=='object')bad('Cronograma inválido.');
 const note=input.influencer??'';
 if(typeof note!=='string'||note.length>1500)bad('Revise a anotação da Foto ChaseGirl.');
 const d={influencer:note.trim()};
 d.statuses={};d.dates={};d.completed={};
 for(const [k,opts] of Object.entries(dropStatuses)){
  const v=input.statuses?.[k]??'';if(v!==''&&!opts.slice(1).includes(v))bad('Status inválido.');d.statuses[k]=v;
 }
 if(d.statuses.distribution&&d.statuses.receipt!=='Recebido')bad('Confirme o recebimento antes de registrar a distribuição.');
 for(const k of Object.keys(dropDates)){
  const v=input.dates?.[k]??'';
  if(v&&(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))bad('Data inválida.');
  d.dates[k]=v;
  d.completed[k]=input.completed?.[k]===true;
 }
 return d;
}
function normalizedLaunch(value){
 let data;
 try{data=JSON.parse(value);}catch{throw Object.assign(Error('Cronograma inválido.'),{status:400});}
 return JSON.stringify(launchValues(data));
}

export { fittingStatuses, fittingTextFields, fittingImageTypes, readFitting, normalizedModelValue, normalizedPayment, priceLevels, resolvedPriceLevel, genders, missingProductInfo, currentInfo, dropStatuses, dropDates, validateDrop, launchValues, normalizedLaunch };
