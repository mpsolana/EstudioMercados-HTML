const AggregateWorkbook=(()=>{
 'use strict';
 function layout(book){
  const weights=findSheet(book,['weights']),prices=findSheet(book,['prices']);
  const grid=name=>XLSX.utils.sheet_to_json(book.Sheets[name],{header:1,defval:null,raw:true,range:0});
  if(!weights||!prices)throw Error('posicionesGDC necesita las hojas weights y prices.');
  const w=grid(weights),p=grid(prices),headers=w[0]?.map(SharedDataCore.key)||[];
  const cols=['ticker','name','asset class','weight'].map(key=>headers.indexOf(key));
  if(cols.slice(0,3).includes(-1)||!['date','fecha'].includes(SharedDataCore.key(p[0]?.[0])))throw Error('Revisa la fila 1 de weights (ticker, name, asset_class) y prices (date en A1).');
  return {weights,prices,w,p,cols};
 }
 function read(book,name){
  const {w,cols:[ticker,label,category],prices}=layout(book);
  const entries=w.slice(1).filter(row=>isLikelyIsin(row[ticker])).map(row=>({ticker:normalizeIsin(row[ticker]),name:row[label],assetClass:row[category]}));
  const priceSeries=seriesMapToComparable(priceSheetToSeriesMap(book,prices,entries),entries);
  const benchmarks=benchmarkSheetToSeriesMap(book,findSheet(book,['bench','benchmark','benchmarks']));
  const benchCategories=benchmarkCategorySheetToMap(book,findSheet(book,['bench categ','bench category','benchmark categ']));
  applyBenchmarkCategoryMetadata(benchmarks,benchCategories);
  return {entries,priceSeries,benchmarks,benchCategories,name};
 }
 function activate(book,name){
  aggregateMaster=read(book,name);
  AggregateReview.activate(book,name);
  refreshStatus();
  populateFundComparisonControls();
  invalidatePortfolioReports();
  portfolioWorkflowRefresh();
 }
 function refreshStatus(){
  if(!aggregateMaster)return;
  const status=document.getElementById('aggregateHistoryStatus');
  const funds=aggregatePositionsState.aggregated;
  const pending=funds.filter(f=>!aggregateMaster.priceSeries[f.isin]).map(f=>f.isin);
  if(status)status.textContent=aggregateMaster.name+' · '+Object.keys(aggregateMaster.benchmarks).length+' índices'+
   (funds.length?' · '+(funds.length-pending.length)+' de '+funds.length+' fondos de Posis con histórico.':' · Carga Posis.')+
   (pending.length?' Pendientes de histórico: '+pending.join(', '):'');
 }
 function prepare(book,positions,categories,specs){
  const {weights,prices,w,p,cols:[ticker,label,category,weight]}=layout(book);
  const funds=positions.aggregated;
  if(!funds.length||!positions.hasAmounts||positions.rows.some(row=>!Number.isFinite(row.amount)||row.amount<0))throw Error('Carga Posis con contravalores EUR completos y positivos antes de actualizar.');
  if(!categories.size)throw Error('Carga Categorización para obtener TIPO ACTIVO VS BENCH.');
  const old=new Map(),history=new Map();
  function track(map,value,index,sheet){
   const isin=normalizeIsin(value);
   if(!isLikelyIsin(isin)||map.has(isin))throw Error('ISIN inválido o duplicado en '+sheet+': '+value);
   map.set(isin,index);
  }
  w.forEach((row,i)=>{if(i&&row[ticker])track(old,row[ticker],i,weights);});
  p[0].forEach((value,i)=>{if(i&&value)track(history,value,i,prices);});
  for(const [key,cell] of Object.entries(book.Sheets[prices])){
   if(key.startsWith('!'))continue;
   const {c,r}=XLSX.utils.decode_cell(key);
   if(c&&cell.f)throw Error('prices!'+key+' contiene una fórmula. Pega los precios como valores antes de actualizar.');
   if(r&&c&&cell.v!=null&&!p[0][c])throw Error('Revisa prices!'+key+'. Hay datos sin un ISIN en la cabecera.');
  }
  const current=new Set(funds.map(f=>f.isin));
  const removed=[...history.keys()].filter(isin=>!current.has(isin));
  const ordered=[...funds].sort((a,b)=>(old.get(a.isin)??Infinity)-(old.get(b.isin)??Infinity)||a.isin.localeCompare(b.isin));
  const missing=[];
  const rows=ordered.map(f=>{
   if(!isLikelyIsin(f.isin))throw Error('Revisa el ISIN en Posis: '+f.isin);
   const meta=categories.get(f.isin),row=old.has(f.isin)?[...w[old.get(f.isin)]]:[];
   row[ticker]=f.isin;row[label]=f.name||meta?.instrument||f.isin;
   row[category]=meta?.benchCategory||'';
   if(!row[category])missing.push(f.isin);
   if(weight>=0)row[weight]=f.weightDecimal;
   return row;
  });
  const targets={};
  function add(name,grid,extra={}){
   targets[name]=XLSX.utils.aoa_to_sheet(grid);
   specs.push({name,replaceRows:true,...extra});
  }
  const updated=[w[0],...rows];
  const priceGrid=p.map((row,i)=>[row[0],...ordered.map(f=>i?row[history.get(f.isin)]??null:f.isin)]);
  // Clear obsolete columns even when the new universe is narrower.
  while(priceGrid[0].length<p[0].length)priceGrid[0].push('');
  add(weights,updated,{keepCell:(r,c)=>!r||(![ticker,label,category,weight].includes(c)&&old.get(updated[r]?.[ticker])===r)});
  add(prices,priceGrid,{keepCell:(r,c)=>!c||!!(r&&p[0][c]&&normalizeIsin(p[0][c])===ordered[c-1]?.isin)});
  if(removed.length){
   let suffix=1;
   while(findSheet(book,['Bajas '+suffix]))suffix++;
   add('Bajas '+suffix,p.map((row,r)=>[r&&typeof row[0]==='number'?XLSX.SSF.format('yyyy-mm-dd',row[0]):row[0],...removed.map(isin=>row[history.get(isin)])]));
  }
  const message=positions.fileName+' → '+aggregateMaster.name+'\n'+ordered.length+' fondos · '+removed.length+' históricos retirados (se conservan en Bajas)'+(missing.length?' · Sin categoría vs. benchmark: '+missing.join(', ')+'. Quedarán en blanco.':'');
  if(!confirm(message+'\nSe actualizarán ticker, peso sobre fondos, nombre y categoría de weights y se alineará prices por ISIN. Las fórmulas de nombre y categoría se sustituirán por valores. ¿Guardar en '+aggregateMaster.name+'?'))throw Error('Actualización cancelada. El archivo sigue intacto.');
  return {Sheets:targets};
 }
 return {read,activate,prepare,layout,refreshStatus};
})();
