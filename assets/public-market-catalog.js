const PublicMarketCatalog=(()=>{
 const state={items:[],data:{},issues:[],failed:[],file:'',revision:0,category:'',type:'',range:'10Y',loading:false};let host;
 function catalog(){return state.items.filter(item=>(!state.category||item.category===state.category)&&(!state.type||item.type===state.type));}
 function available(){return catalog().filter(item=>PublicCatalogCore.hasPrices(state.data[item.s]));}
 function paint(){
  if(!host)return;
  const status=host.querySelector('[role=status]'),count=available().length;
  status.textContent=state.file?`${state.file} · ${state.items.length} tickers asociados por ISIN · ${count} con precios válidos en la vista actual.${state.failed.length?' '+state.failed.length+' no disponibles en esta carga: no se representan.':''}`:'Sube el Excel de categorías para consultar los activos de su hoja Yahoo tickers o Yahoo finance. La sección de clases de activo se carga con «Cargar Mercados», sin necesitar un Excel.';
  const details=host.querySelector('[data-catalog-issues]');details.replaceChildren();for(const text of [...state.issues,...state.failed]){const li=document.createElement('li');li.textContent=text;details.append(li);}
 }
 function options(){
  for(const [field,property,label] of [['type','type','Todos los tipos'],['category','category','Todas las categorías']]){
   const select=host.querySelector('[data-catalog-filter='+field+']'),items=state.items.filter(item=>PublicCatalogCore.hasPrices(state.data[item.s])&&(field!=='category'||!state.type||item.type===state.type)),values=[...new Set(items.map(item=>item[property]))].sort();
   if(state[field]&&!values.includes(state[field]))state[field]='';select.replaceChildren(new Option(label,''));for(const value of values)select.add(new Option(value,value));select.value=state[field];
  }
 }
 function refresh(){
  if(!host)return;
  const items=state.items.filter(item=>PublicCatalogCore.hasPrices(state.data[item.s])&&(!state.type||item.type===state.type));
  // This card owns its prices; importing a catalog must never replace asset-class proxies.
  marketsPortfolioAssetsState.assets=items.map(item=>({ticker:item.s,yahoo:item.s,name:item.n,assetClass:item.category,type:item.type,isins:item.isins}));
  marketsPortfolioAssetsState.data=state.data;
  document.getElementById('marketsPortfolioAssetsPanel').classList.toggle('hidden',!items.length);
  options();populateMarketsPortfolioAssetSelect(false);renderMarketsPortfolioAssets();paint();
 }
 async function importFile(file){
  if(!file||file.size>10*1024*1024)throw Error('Selecciona un Excel de categorías de hasta 10 MB.');
  const buffer=await file.arrayBuffer(),index=XLSX.read(buffer,{type:'array',bookSheets:true}),names=PublicCatalogCore.sheets(index.SheetNames);
  const book=XLSX.read(buffer,{type:'array',sheets:[names.categories,names.yahoo]}),parsed=PublicCatalogCore.parse(XLSX.utils.sheet_to_json(book.Sheets[names.categories],{header:1,defval:null}),XLSX.utils.sheet_to_json(book.Sheets[names.yahoo],{header:1,defval:null}));
  Object.assign(state,{items:parsed.items,data:{},issues:parsed.issues,file:file.name,failed:[],category:'',type:'',revision:state.revision+1});refresh();return parsed;
 }
 async function loadPrices(start,end){
  const revision=state.revision,items=[...state.items],data={},failures=[];let completed=0;state.loading=true;
  await Promise.all(items.map(async item=>{try{const points=await fetchYahooData(item.s,start,end);if(!PublicCatalogCore.hasPrices(points))throw Error('Histórico insuficiente');data[item.s]=points;}catch(error){failures.push(item.s+' · '+error.message);}finally{completed++;if(host&&revision===state.revision)host.querySelector('[role=status]').textContent=`Consultando activos ${completed}/${items.length} · ${item.s}`;}}));
  if(revision!==state.revision)throw Error('El Excel ha cambiado durante la consulta. Vuelve a actualizar sus precios.');
  state.data=data;state.failed=failures;state.loading=false;refresh();return data;
 }
 async function reload(){
  const button=host.querySelector('[data-catalog-reload]');button.disabled=true;
  try{if(!state.items.length)throw Error('Selecciona primero el Excel de categorías.');const end=new Date(),start=new Date();start.setFullYear(start.getFullYear()-10);await loadPrices(start.toISOString().slice(0,10),end.toISOString().slice(0,10));}
  catch(error){host.querySelector('[role=status]').textContent=error.message;}finally{button.disabled=false;}
 }
 function init(){
  const status=document.getElementById('marketsPortfolioAssetsStatus');if(!status)return;host=status.parentElement;host.id='publicMarketCatalog';host.classList.add('public-catalog');
  const heading=host.querySelector('h3');heading.nextElementSibling.textContent='Sube Categorizacion_carteras.xlsx o el catálogo exportado de GP APP. Se leen Categorización y Yahoo tickers / Yahoo finance, asociando nombre y categoría por ISIN. Solo se representan activos con precios válidos.';
  // The edition builder removes all source file inputs. Recreate only this public selector
  // inside the visible upload label so clicking «Subir Excel» opens the actual chooser.
  const uploadLabel=heading.parentElement.nextElementSibling,input=document.createElement('input');input.id='publicCatalogFile';input.type='file';input.accept='.xlsx,.xls';input.hidden=true;uploadLabel.append(input);uploadLabel.htmlFor=input.id;
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  status.insertAdjacentHTML('beforebegin','<button type="button" data-catalog-reload>Actualizar precios de los activos</button>');
  status.insertAdjacentHTML('afterend','<details><summary>Incidencias y activos no representados</summary><ul data-catalog-issues></ul></details><small>El archivo se procesa en el navegador; a las consultas de cotizaciones se envían únicamente ticker y fechas. Las hojas auxiliares admitidas se omiten. Compartir ticker entre clases no acredita equivalencia.</small>');
  const category=document.getElementById('marketsPortfolioCategoryFilter'),group=category.parentElement.parentElement;group.className='catalog-selection-grid';category.removeAttribute('onchange');category.dataset.catalogFilter='category';
  category.parentElement.insertAdjacentHTML('beforebegin','<label class="catalog-type-filter">Tipo de activo<select data-catalog-filter="type"></select></label>');document.getElementById('marketsPortfolioAssetSelect').parentElement.className='catalog-assets-selector';
  input.addEventListener('change',async event=>{try{if(!event.target.files[0])return;host.querySelector('[role=status]').textContent='Leyendo las hojas de categorías y Yahoo…';await importFile(event.target.files[0]);await reload();}catch(error){host.querySelector('[role=status]').textContent=error.message;}finally{event.target.value='';}});
  host.querySelector('[data-catalog-reload]').addEventListener('click',reload);
  host.addEventListener('change',event=>{const field=event.target.dataset.catalogFilter;if(field){state[field]=event.target.value;refresh();}});
  options();paint();
 }
 document.addEventListener('DOMContentLoaded',init);return {state,catalog,available,loadPrices,importFile,refresh,decorate:()=>{}};
})();
