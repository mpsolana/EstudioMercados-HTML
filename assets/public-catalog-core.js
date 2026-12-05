(function(root){
 const key=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\+/g,' plus ').replace(/[^a-z0-9]+/g,' ').trim();
 const id=value=>String(value??'').toUpperCase().replace(/\s+/g,'');
 const ticker=value=>String(value??'').trim().toUpperCase();
 function sheets(names){
  const categories=names.find(n=>['categorizacion','categoria','categorias'].includes(key(n))),yahoo=names.find(n=>['yahoo tickers','tickers yahoo','yahoo finance','yahoo'].includes(key(n)));
  if(!categories||!yahoo)throw Error('El catálogo necesita las hojas Categorización y Yahoo tickers.');
  const auxiliary=new Set(['renta fija','limites rv','fondos santalucia','criterios de clasificacion']);
  const extra=names.filter(n=>![categories,yahoo].includes(n)&&!auxiliary.has(key(n)));
  if(extra.length)throw Error('Este libro contiene otras hojas no admitidas. Usa Categorizacion_carteras o exporta «Catálogo de mercados» desde GP APP. No cargues libros con datos de clientes.');
  return {categories,yahoo};
 }
 function records(matrix){
  const index=matrix.findIndex(row=>row.some(cell=>key(cell)==='isin'));if(index<0)throw Error('No se encuentra la columna ISIN.');
  const columns=matrix[index].map(key);return matrix.slice(index+1).filter(row=>row.some(v=>v!==null&&v!==undefined&&v!=='')).map(row=>Object.fromEntries(columns.map((name,i)=>[name,row[i]])));
 }
 function parse(categoryRows,yahooRows){
  const categories=new Map(),mapping=new Map(),issues=[];
  for(const row of records(categoryRows)){const isin=id(row.isin);if(!isin)continue;if(!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)){issues.push('ISIN no válido: '+isin);continue;}const item={isin,name:String(row.instrumento||row.nombre||row.name||row.instrument||isin).trim(),category:String(row['tipo activo plus']||row.categoria||row['nombre de la categoria']||row['category']||'Sin categoría').trim(),type:String(row['tipo activo']||row.tipo||'Sin tipo').trim()};if(categories.has(isin)&&JSON.stringify(categories.get(isin))!==JSON.stringify(item))throw Error('Categorías contradictorias para '+isin+'.');categories.set(isin,item);}
  for(const row of records(yahooRows)){const isin=id(row.isin),symbol=ticker(row['ticker yahoo']||row['ticker yf']||row.ticker||row['yahoo finance']);if(!isin||!symbol)continue;if(!/^[A-Z0-9^=._-]{1,60}$/.test(symbol)){issues.push('Ticker no válido de '+isin);continue;}if(mapping.has(isin)&&mapping.get(isin)!==symbol)throw Error('El ISIN '+isin+' tiene más de un ticker.');mapping.set(isin,symbol);}
  const byTicker=new Map();
  for(const [isin,symbol] of mapping){const item=categories.get(isin);if(!item){issues.push('Sin categoría para '+isin);continue;}if(!byTicker.has(symbol))byTicker.set(symbol,{s:symbol,n:item.name,category:item.category,type:item.type,f:'',isins:[isin]});else{const existing=byTicker.get(symbol);existing.isins.push(isin);if(existing.category!==item.category)existing.category='Categorías múltiples';if(existing.type!==item.type)existing.type='Tipos múltiples';}}
  if(!byTicker.size)throw Error('No hay coincidencias por ISIN con nombre, categoría y ticker válido.');
  return {items:[...byTicker.values()],issues};
 }
 function hasPrices(series){return Array.isArray(series)&&series.filter(p=>Number.isFinite(+new Date(p.date))&&Number.isFinite(p.price)&&p.price>0).length>=2;}
 const api={key,sheets,parse,hasPrices};if(typeof module!=='undefined')module.exports=api;else root.PublicCatalogCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
