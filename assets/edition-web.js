window.APP_EDITION='web';
window.APP_CONFIDENTIAL=false;
const PublicDownloads=(()=>{
 const state={entries:[],failures:[],start:'',end:'',loading:false};let host;
 const el=id=>document.getElementById(id),day=date=>new Date(date).toISOString().slice(0,10);
 const frequencies={daily:'Diaria',weekly:'Semanal',monthly:'Mensual',quarterly:'Trimestral',annual:'Anual'};
 function series(){return state.entries.map(entry=>({...entry,data:PublicDownloadCore.sample(entry.data,el('gpPublicFrequency').value)}));}
 function workbook(){
  const entries=series();if(!entries.length)throw Error('Consulta primero los históricos.');
  const book=XLSX.utils.book_new(),rows=[['date','ticker','price','currency']],metadata=[['Ticker','ISIN de referencia','Nombre','Categoría','Tipo activo','Divisa','Frecuencia','Tipo precio','Fuente','Desde solicitado','Hasta solicitado (exclusiva)','Primer dato','Último dato','Observaciones','Consultado UTC']];
  for(const entry of entries){for(const point of entry.data)rows.push([new Date(day(point.date)+'T00:00:00Z'),entry.ticker,point.price,entry.currency]);metadata.push([entry.ticker,entry.isins.join(', '),entry.name,entry.category,entry.type,entry.currency,frequencies[el('gpPublicFrequency').value],entry.priceType,entry.source,state.start,state.end,entry.data[0]?day(entry.data[0].date):'',entry.data.at(-1)?day(entry.data.at(-1).date):'',entry.data.length,entry.retrievedAt]);}
  const prices=XLSX.utils.aoa_to_sheet(rows,{cellDates:true});for(const [address,cell] of Object.entries(prices))if(cell?.t==='d')cell.z='dd/mm/yyyy';else if(address[0]==='C'&&cell?.t==='n')cell.z='0.000000';prices['!cols']=[{wch:14},{wch:24},{wch:18},{wch:12}];
  prices['!autofilter']={ref:prices['!ref']};
  const info=XLSX.utils.aoa_to_sheet(metadata);info['!autofilter']={ref:info['!ref']};info['!cols']=metadata[0].map((_,i)=>({wch:[20,28,45,24,20,12,16,22,22,18,28,18,18,18,28][i]}));
  XLSX.utils.book_append_sheet(book,prices,'prices');XLSX.utils.book_append_sheet(book,info,'Metadatos');
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Criterio','Detalle'],['Frecuencia','Último precio disponible de cada periodo; se conserva su fecha real. La primera y última ventana pueden estar incompletas.'],['Precio','Cierre ajustado si Yahoo lo suministra; en otro caso cierre sin ajustar, identificado en Metadatos.'],['Divisa','Precios en divisa de cotización; no se convierten ni se suman entre activos.'],['Incidencias',state.failures.join(' · ')||'Sin incidencias']]),'Notas');return book;
 }
 function render(){
  const entries=series(),select=el('gpPreviewTicker'),previous=select.value;select.replaceChildren();for(const entry of entries)select.add(new Option(`${entry.name} · ${entry.ticker}`,entry.ticker));if(entries.some(e=>e.ticker===previous))select.value=previous;
  const entry=entries.find(e=>e.ticker===select.value);el('gpDownloadPrices').disabled=!entries.length||state.loading;
  const body=el('gpPreviewBody');body.replaceChildren();if(!entry)return;
  for(const point of entry.data.slice(-200)){const row=document.createElement('tr');for(const value of [day(point.date),point.price.toLocaleString('es-ES',{maximumFractionDigits:6}),entry.currency]){const cell=row.insertCell();cell.textContent=value;}body.append(row);}
  el('gpPreviewNote').textContent=`${entry.data.length} observaciones · ${frequencies[el('gpPublicFrequency').value]} · últimos ${Math.min(200,entry.data.length)} registros en la tabla. El Excel contiene todos. Precios en ${entry.currency}, ${entry.priceType==='adjusted-close'?'ajustados':'sin ajustar'}.`;
  FinancialVisuals.newPlot('gpDownloadChart',[{x:entry.data.map(p=>p.date),y:entry.data.map(p=>p.price),mode:'lines',name:entry.ticker,line:{color:'#245b80',width:2}}],{title:`${entry.ticker} · ${frequencies[el('gpPublicFrequency').value]}`,yaxis:{title:entry.currency},margin:{t:50,l:65,r:25,b:50},height:380},{responsive:true});
 }
 function clear(){if(state.loading)return;state.entries=[];el('gpDownloadPrices').disabled=true;el('gpDownloadPreview').hidden=true;el('gpDownloadStatus').textContent='Parámetros modificados. Consulta de nuevo los históricos.';}
 async function load(){
  if(state.loading)return;const tickers=[...new Set(el('gpPublicTickers').value.toUpperCase().split(/[\s,;]+/).filter(Boolean))],start=el('gpPublicStart').value,end=el('gpPublicEnd').value,status=el('gpDownloadStatus');
  state.entries=[];state.failures=[];el('gpDownloadPrices').disabled=true;el('gpDownloadPreview').hidden=true;
  try{
   if(!tickers.length||tickers.length>250||tickers.some(t=>!/^[A-Z0-9^=._-]{1,60}$/.test(t)))throw Error('Introduce entre 1 y 250 tickers públicos válidos.');
   if(!start||!end||start>=end)throw Error('La fecha inicial debe ser anterior a la final.');
   state.loading=true;host.querySelectorAll('input,textarea,button,select').forEach(n=>n.disabled=true);state.start=start;state.end=end;
   let completed=0;status.textContent=`Consultando históricos · 0/${tickers.length}…`;
   // MarketData limits provider concurrency to four and reuses its price cache.
   const results=await Promise.all(tickers.map(async ticker=>{
    try{const data=await MarketData.prices(ticker,start,end),meta=MarketData.metadata.get(ticker),catalog=PublicMarketCatalog.state.items.find(item=>item.s===ticker);if(!PublicCatalogCore.hasPrices(data))throw Error('histórico insuficiente');if(!meta?.currency)throw Error('sin divisa');return {ticker,data,currency:meta.currency,priceType:meta.priceType,source:meta.source||'Yahoo',retrievedAt:meta.retrievedAt||new Date().toISOString(),name:catalog?.n||meta.name||ticker,category:catalog?.category||'',type:catalog?.type||'',isins:catalog?.isins||[]};}catch(error){state.failures.push(ticker+': '+error.message);return null;}finally{completed++;status.textContent=`Consultando históricos · ${completed}/${tickers.length} · ${ticker}`;}
   }));state.entries=results.filter(Boolean);
   if(!state.entries.length)throw Error(state.failures.join(' · '));
   status.textContent=`${state.entries.length} históricos disponibles.${state.failures.length?' No incluidos: '+state.failures.join(' · '):''}`;
  }catch(error){status.textContent='No se ha completado: '+error.message;}
  finally{state.loading=false;host.querySelectorAll('input,textarea,button,select').forEach(n=>n.disabled=false);el('gpDownloadPreview').hidden=!state.entries.length;render();}
 }
 function init(){
  host=el('gpExchange');host.innerHTML='<h2>Descarga de datos</h2><p>Consulta, visualiza y descarga históricos públicos en Excel. La frecuencia se aplica a la vista y al archivo; se utiliza el último precio disponible de cada periodo. La fecha final es exclusiva según Yahoo.</p><label>Tickers públicos<textarea id="gpPublicTickers" rows="2">^GSPC ^STOXX50E</textarea></label><div class="workspace-tools"><button id="gpUseCatalog">Usar activos con datos del catálogo</button></div><div class="workspace-settings"><label>Desde<input id="gpPublicStart" type="date"></label><label>Hasta<input id="gpPublicEnd" type="date"></label><label>Frecuencia<select id="gpPublicFrequency">'+Object.entries(frequencies).map(([v,n])=>`<option value="${v}">${n}</option>`).join('')+'</select></label></div><div class="workspace-tools"><button id="gpConsultPrices">Consultar y visualizar</button><button id="gpDownloadPrices" disabled>Descargar Excel</button></div><p id="gpDownloadStatus" role="status" aria-live="polite">Selecciona los activos y el periodo.</p><section id="gpDownloadPreview" hidden><label>Activo a visualizar<select id="gpPreviewTicker"></select></label><div id="gpDownloadChart"></div><p id="gpPreviewNote"></p><div class="proposal-chart-scroll"><table class="wide-report-table"><thead><tr><th>Fecha real</th><th>Precio</th><th>Divisa</th></tr></thead><tbody id="gpPreviewBody"></tbody></table></div></section>';
  const today=new Date();el('gpPublicEnd').value=day(today);today.setFullYear(today.getFullYear()-15);el('gpPublicStart').value=day(today);
  for(const id of ['gpPublicTickers','gpPublicStart','gpPublicEnd'])el(id).addEventListener('input',clear);
  el('gpUseCatalog').addEventListener('click',()=>{const items=PublicMarketCatalog.available();if(!items.length){el('gpDownloadStatus').textContent='Carga el Excel de categorías en Mercados y espera a que se consulten sus precios.';return;}clear();el('gpPublicTickers').value=items.map(i=>i.s).join(' ');});
  el('gpConsultPrices').addEventListener('click',load);el('gpPublicFrequency').addEventListener('change',render);el('gpPreviewTicker').addEventListener('change',render);
  el('gpDownloadPrices').addEventListener('click',()=>{try{XLSX.writeFile(workbook(),`GP-APP-precios-${el('gpPublicFrequency').value}-${day(new Date())}.xlsx`);el('gpDownloadStatus').textContent=`Excel generado con ${state.entries.length} activos.${state.failures.length?' No incluidos: '+state.failures.join(' · '):''}`;}catch(error){el('gpDownloadStatus').textContent=error.message;}});
 }
 document.addEventListener('DOMContentLoaded',init);return {state,series,workbook,load};
})();
