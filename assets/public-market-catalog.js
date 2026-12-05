const PublicMarketCatalog=(()=>{
 const state={items:[],issues:[],failed:[],file:'',revision:0,category:'',type:'',range:'YTD'};let host;
 const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function catalog(){return state.items.filter(item=>(!state.category||item.category===state.category)&&(!state.type||item.type===state.type)).map(item=>({...item,n:safe(item.n)}));}
 function available(){return catalog().filter(item=>PublicCatalogCore.hasPrices(globalAssetsData[item.s]));}
 function paint(){
  if(!host)return;
  const status=host.querySelector('[role=status]'),count=available().length;
  status.textContent=state.file?`${state.file} · ${state.items.length} tickers asociados por ISIN · ${count} con precios válidos en la vista actual.${state.failed.length?' '+state.failed.length+' no disponibles en esta carga: no se representan.':''}`:'Carga un catálogo para mostrar sus fondos y activos. Los índices públicos se cargan por separado.';
  const details=host.querySelector('[data-catalog-issues]');details.replaceChildren();for(const text of [...state.issues,...state.failed]){const li=document.createElement('li');li.textContent=text;details.append(li);}
 }
 function options(){for(const [field,property,label] of [['category','category','Todas las categorías'],['type','type','Todos los tipos']]){const select=host.querySelector('[data-catalog-filter='+field+']');select.replaceChildren(new Option(label,''));for(const value of [...new Set(state.items.map(i=>i[property]))].sort())select.add(new Option(value,value));select.value=state[field];}}
 function refresh(){updateMarketsTable('assets',globalAssetsData);filterMarketsSection('assets',state.range);renderMarketDrawdown();decorate();paint();}
 function decorate(){
  for(const id of ['assetsTableBody','assetsHeatmapBody']){const rows=document.getElementById(id)?.rows||[],items=available();for(let i=0;i<rows.length;i++){const item=items[i];if(!item)continue;const cell=rows[i].cells[0],name=document.createElement('span'),info=document.createElement('small');name.textContent=state.items.find(value=>value.s===item.s)?.n||item.s;info.textContent=`${item.s} · ${item.category} · ${item.type}`;info.style.cssText='display:block;font-weight:400;color:#64748b';cell.replaceChildren(name,info);cell.title=item.isins.join(', ');}}
 }
 async function importFile(file){
  if(!file||file.size>10*1024*1024)throw Error('Selecciona un catálogo Excel de hasta 10 MB.');
  const buffer=await file.arrayBuffer(),index=XLSX.read(buffer,{type:'array',bookSheets:true}),names=PublicCatalogCore.sheets(index.SheetNames);
  const book=XLSX.read(buffer,{type:'array',sheets:[names.categories,names.yahoo]}),parsed=PublicCatalogCore.parse(XLSX.utils.sheet_to_json(book.Sheets[names.categories],{header:1,defval:null}),XLSX.utils.sheet_to_json(book.Sheets[names.yahoo],{header:1,defval:null}));
  Object.assign(state,{items:parsed.items,issues:parsed.issues,file:file.name,failed:[],category:'',type:'',revision:state.revision+1});
  for(const symbol of Object.keys(globalAssetsData))delete globalAssetsData[symbol];options();refresh();return parsed;
 }
 async function loadPrices(start,end){
  const revision=state.revision,items=[...state.items],data={},failures=[];let completed=0;
  await Promise.all(items.map(async item=>{try{const points=await fetchYahooData(item.s,start,end);if(!PublicCatalogCore.hasPrices(points))throw Error('Histórico insuficiente');data[item.s]=points;}catch(error){failures.push(item.s+' · '+error.message);}finally{completed++;if(host&&revision===state.revision)host.querySelector('[role=status]').textContent=`Descargando precios ${completed}/${items.length} · ${item.s}`;}}));
  if(revision!==state.revision)throw Error('El catálogo ha cambiado durante la descarga. Vuelve a cargar Mercados.');
  for(const symbol of Object.keys(globalAssetsData))delete globalAssetsData[symbol];Object.assign(globalAssetsData,data);state.failed=failures;paint();return data;
 }
 function init(){
  const anchor=document.querySelector('#marketsContent > div');host=document.createElement('section');host.className='public-catalog';host.id='publicMarketCatalog';host.innerHTML='<h2>Activos del catálogo</h2><p>Une nombres y categorías con tickers Yahoo por ISIN. Selecciona un Excel con solo las hojas Categorización y Yahoo tickers; puedes obtenerlo con «Exportar catálogo de mercados» en GP APP.</p><label>Catálogo Excel <input id="publicCatalogFile" type="file" accept=".xlsx,.xls"></label><div class="workspace-settings"><label>Tipo de activo<select data-catalog-filter="type"></select></label><label>Categoría<select data-catalog-filter="category"></select></label></div><p role="status" aria-live="polite"></p><details><summary>Incidencias y activos no representados</summary><ul data-catalog-issues></ul></details><small>Las consultas externas reciben solo el ticker y las fechas. Los gráficos muestran una serie por ticker; compartir ticker entre varias clases ISIN no acredita que sean equivalentes.</small>';
  anchor.before(host);options();paint();host.querySelector('input').addEventListener('change',async event=>{try{await importFile(event.target.files[0]);}catch(error){host.querySelector('[role=status]').textContent=error.message;}finally{event.target.value='';}});
  host.addEventListener('change',event=>{const field=event.target.dataset.catalogFilter;if(field){state[field]=event.target.value;refresh();}});
  const original=window.updateMarketsTable;window.updateMarketsTable=(...args)=>{const result=original(...args);if(args[0]==='assets')decorate();return result;};
  const filter=window.filterMarketsSection;window.filterMarketsSection=(kind,range,...rest)=>{if(kind==='assets')state.range=range;return filter(kind,range,...rest);};
 }
 document.addEventListener('DOMContentLoaded',init);return {state,catalog,available,loadPrices,importFile,refresh,decorate};
})();
