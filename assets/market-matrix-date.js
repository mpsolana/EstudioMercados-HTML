const MarketMatrixDate=(()=>{
 const core=ComparisonExtensionsCore;
 function selected(){const value=document.getElementById('marketsMatrixStartDate')?.value||'';return core.validDate(value)?value:'';}
 const label=value=>value?value.split('-').reverse().join('/'):'—';
 function headers(tableId,date){
  const table=document.getElementById(tableId)?.closest('table');if(!table)return;
  const rows=table.querySelectorAll('thead tr');if(rows.length<2)return;
  rows[1].querySelector('[data-market-date-column]')?.remove();
  if(date){const th=document.createElement('th');th.dataset.marketDateColumn='';th.className='px-3 py-2 border-r';th.textContent='Desde '+label(date);th.title='Rendimiento acumulado desde el cierre de esa fecha o el anterior disponible hasta el último dato de cada activo.';rows[1].insertBefore(th,rows[1].children[7]||null);}
  const group=rows[0].querySelector('th[colspan]');if(group)group.colSpan=date?7:6;
 }
 function cell(result){
  const td=document.createElement('td');td.className='px-3 py-2 border-r';td.dataset.marketDateValue='';
  td.dataset.sortValue=Number.isFinite(result.value)?String(result.value):'';
  if(!Number.isFinite(result.value)){td.textContent='—';td.title=result.reason||'Histórico insuficiente';td.style.color='#78828c';}
  else{td.textContent=fmtPct(result.value);td.title=`Cierre inicial ${label(result.base)} · último dato ${label(result.end)}`;td.style.color=FinancialVisuals.signColor(result.value);}
  return td.outerHTML;
 }
 function refresh(){
  const date=selected();
  updateMarketsTable('indices',globalIndicesData);updateMarketsTable('assets',globalAssetsData);updateMarketsTable('currencies',globalCurrenciesData);
  if(typeof renderMarketsPortfolioAssetsTable==='function')renderMarketsPortfolioAssetsTable();
  const status=document.getElementById('marketsMatrixDateStatus');if(status)status.textContent=date?`Columna «Desde ${label(date)}» activa en las matrices de índices, clases de activo, divisas y activos del Excel. Cada celda indica al pasar el cursor el cierre inicial y el último dato utilizados.`:'Sin fecha seleccionada: las matrices muestran sus columnas habituales.';
 }
 function init(){
  const anchor=document.querySelector('#marketsContent > div');if(!anchor)return;
  const section=document.createElement('section');section.className='market-date-controls';section.innerHTML='<label>Fecha inicial opcional para todas las matrices<input id="marketsMatrixStartDate" type="date"></label><button type="button" id="marketsMatrixDateClear">Quitar fecha</button><p>La columna adicional calcula el rendimiento acumulado desde el cierre de la fecha elegida hasta el último dato de cada activo. Si no cotiza ese día, toma el cierre anterior disponible. Sin histórico previo o si el último dato es anterior a la fecha elegida, muestra «—». La fecha no modifica los demás horizontes ni descarga datos adicionales.</p><p id="marketsMatrixDateStatus" role="status">Sin fecha seleccionada: las matrices muestran sus columnas habituales.</p>';
  anchor.after(section);section.querySelector('input').addEventListener('change',refresh);section.querySelector('button').addEventListener('click',()=>{section.querySelector('input').value='';refresh();});
 }
 document.addEventListener('DOMContentLoaded',init);
 return {selected,headers,cell,refresh};
})();
