const PublicPortfolios=(()=>{
 const state={models:[{name:'Cartera 1',rows:[{ticker:'SPY',weight:50},{ticker:'TLT',weight:50}]}],result:null,version:0};let panel;
 const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function changed(){state.result=null;state.version++;panel.querySelector('[data-public-results]').hidden=true;panel.querySelector('[role=status]').textContent='Parámetros modificados. Vuelve a calcular.';panel.querySelectorAll('[data-public-view]').forEach(button=>button.disabled=true);}
 function cards(){
  panel.querySelector('[data-public-cards]').innerHTML=state.models.map((model,index)=>`<article class="public-portfolio-card" data-public-card="${index}"><header><label>Nombre<input data-public-name="${index}" value="${safe(model.name)}" maxlength="100"></label><button data-public-clone="${index}">Duplicar</button><button data-public-remove="${index}" ${state.models.length===1?'disabled':''}>Eliminar</button></header><table><thead><tr><th>Ticker Yahoo</th><th>Peso (%)</th><th></th></tr></thead><tbody>${model.rows.map((row,i)=>`<tr><td><input data-public-ticker="${index}:${i}" value="${safe(row.ticker)}" placeholder="SPY"></td><td><input data-public-weight="${index}:${i}" type="number" min="0" max="100" step="any" value="${safe(row.weight)}"></td><td><button data-public-row-remove="${index}:${i}" aria-label="Quitar posición">×</button></td></tr>`).join('')}</tbody></table><footer><button data-public-row="${index}">Añadir posición</button><button data-public-normalize="${index}">Normalizar</button><button data-public-view="${index}" disabled>Analizar cartera</button></footer></article>`).join('');
 }
 async function quote(ticker,start,end,base){
  const points=await MarketData.prices(ticker,start,end),meta=MarketData.metadata.get(ticker)||{},unit=PublicPortfolioCore.currencyUnit(meta.currency);
  let fx=[];if(unit.currency!==base){const from=new Date(start);from.setUTCDate(from.getUTCDate()-7);fx=await MarketData.prices(unit.currency+base+'=X',from.toISOString().slice(0,10),end);}
  return {data:PublicPortfolioCore.convert(points,meta.currency,base,fx),originalCurrency:meta.currency,priceType:meta.priceType};
 }
 async function calculate(){
  const status=panel.querySelector('[role=status]'),button=panel.querySelector('#publicPortfolioRun');button.disabled=true;const version=state.version;
  panel.querySelector('[data-public-results]').hidden=true;state.result=null;
  try{
   const start=panel.querySelector('#publicPortfolioStart').value,end=panel.querySelector('#publicPortfolioEnd').value,base=panel.querySelector('#publicPortfolioCurrency').value,rf=Number(panel.querySelector('#publicPortfolioRf').value)/100,cost=Number(panel.querySelector('#publicPortfolioCost').value),rebalance=panel.querySelector('#publicPortfolioRebalance').value;
   if(!start||!end||start>=end)throw Error('Revisa las fechas de inicio y fin.');if(!Number.isFinite(cost)||cost<0||cost>1000||!Number.isFinite(rf)||rf<=-1)throw Error('Revisa los costes y la tasa libre de riesgo.');
   const models=state.models.map(model=>({name:model.name.trim(),entries:PublicPortfolioCore.entries(model.rows,model.name),series:{}}));
   if(models.some(model=>!model.name)||new Set(models.map(model=>model.name)).size!==models.length)throw Error('Utiliza nombres distintos para las carteras.');
   const tickers=[...new Set(models.flatMap(model=>model.entries.map(row=>row.ticker)))],quotes=new Map();let completed=0;
   await Promise.all(tickers.map(async ticker=>{status.textContent=`Validando históricos y divisas · ${completed}/${tickers.length} · ${ticker}`;try{quotes.set(ticker,await quote(ticker,start,end,base));}catch(error){throw Error(ticker+': '+error.message+' Se conserva la composición; no se elimina ni se renormaliza ninguna posición.');}finally{completed++;}}));
   for(const model of models)for(const entry of model.entries)model.series[entry.ticker]=quotes.get(entry.ticker).data;
   const built=PortfolioCompareCore.build(models,{rebalance,costBps:cost}),benchmarkTicker=panel.querySelector('#publicPortfolioBenchmark').value.trim().toUpperCase();let benchmark=null;
   if(benchmarkTicker){if(!/^[A-Z0-9^=._-]{1,60}$/.test(benchmarkTicker))throw Error('Ticker del benchmark no válido.');const data=quotes.get(benchmarkTicker)||await quote(benchmarkTicker,start,end,base);benchmark={ticker:benchmarkTicker,name:'Benchmark · '+benchmarkTicker,currency:base,data:data.data,priceType:data.priceType};}
   if(version!==state.version)throw Error('La configuración cambió durante la descarga. Vuelve a calcular.');
   const assets=built.assets.map(asset=>({...asset,currency:base,priceType:'portfolio'})),result=MultiAssetCompare.compare(assets,'ALL',rf,benchmark);
   panel.querySelector('[data-public-results]').hidden=false;panel.querySelector('[data-public-results]').innerHTML=MultiAssetCompare.resultsHtml('publicPortfolio');
   const note=MultiAssetCompare.renderResults(panel,result,'publicPortfolio',{showBenchmarkMetrics:true});await FinancialVisuals.settled();
   if(version!==state.version)throw Error('La configuración cambió durante el cálculo. Vuelve a calcular.');
   state.result=result;panel.querySelectorAll('[data-public-view]').forEach(control=>control.disabled=false);
   const unadjusted=tickers.filter(ticker=>quotes.get(ticker).priceType==='close');
   status.textContent=`${models.length} cartera(s) · moneda base ${base} · ${note}${unadjusted.length?' Cierres sin ajustar: '+unadjusted.join(', ')+'.':''} Sin impuestos ni coste inicial; se descuentan los costes indicados del rebalanceo.`;
  }catch(error){status.textContent=error.message;}finally{button.disabled=false;}
 }
 async function view(index){
  const item=state.result?.assets[index];if(!item)return;currentData=item.data.map(point=>({...point}));loadedPortfolio={frequency:state.result.frequency};document.getElementById('tickerInput').value='CARTERA';document.getElementById('startDate').value=item.data[0].date.toISOString().slice(0,10);document.getElementById('endDate').value=item.data.at(-1).date.toISOString().slice(0,10);switchSection('individual');document.querySelector('[data-individual-mode=single]')?.click();await runAnalysis(true);
 }
 function init(){
  panel=document.getElementById('publicPortfolioRoot');if(!panel)return;
  panel.innerHTML='<h2>Análisis y comparación de carteras ad hoc</h2><p>Construye carteras con tickers públicos y compara su histórico con las mismas fechas, moneda base e hipótesis. No cargues cuentas, clientes ni posiciones corporativas.</p><div class="workspace-settings"><label>Desde<input id="publicPortfolioStart" type="date" value="2010-01-01"></label><label>Hasta<input id="publicPortfolioEnd" type="date"></label><label>Moneda base<select id="publicPortfolioCurrency"><option>EUR</option><option>USD</option><option>GBP</option></select></label><label>Rebalanceo<select id="publicPortfolioRebalance"><option value="monthly">Mensual</option><option value="period">Cada observación</option><option value="hold">Comprar y mantener</option></select></label><label>Coste por volumen negociado (pb)<input id="publicPortfolioCost" type="number" min="0" max="1000" value="0"></label><label>Tasa libre de riesgo anual (%)<input id="publicPortfolioRf" type="number" min="-99" step="any" value="0"></label><label>Benchmark opcional<input id="publicPortfolioBenchmark" placeholder="SPY"></label></div><div class="workspace-tools"><button id="publicPortfolioAdd">Añadir cartera</button><button id="publicPortfolioRun">Calcular y comparar</button></div><div class="public-portfolio-cards" data-public-cards></div><p role="status" aria-live="polite">Introduce pesos que sumen 100 % en cada cartera.</p><section data-public-results hidden></section>';
  panel.querySelector('#publicPortfolioEnd').value=new Date().toISOString().slice(0,10);cards();
  panel.addEventListener('input',event=>{const target=event.target;if(target.dataset.publicName!==undefined)state.models[Number(target.dataset.publicName)].name=target.value.replace(/[<>]/g,'');for(const [attribute,key] of [['publicTicker','ticker'],['publicWeight','weight']])if(target.dataset[attribute]!==undefined){const [m,r]=target.dataset[attribute].split(':').map(Number);state.models[m].rows[r][key]=target.value;}changed();});
  panel.addEventListener('change',event=>{if(event.target.tagName==='SELECT')changed();});
  panel.addEventListener('click',event=>{
   const button=event.target.closest('button');if(!button)return;
   if(button.id==='publicPortfolioRun'){calculate();return;}if(button.dataset.publicView!==undefined){view(Number(button.dataset.publicView));return;}
   let mutation=false;
   if(button.id==='publicPortfolioAdd'||button.dataset.publicClone!==undefined){if(state.models.length>=20){panel.querySelector('[role=status]').textContent='Máximo 20 carteras.';return;}let name='Cartera '+(state.models.length+1),n=state.models.length+1;while(state.models.some(model=>model.name===name))name='Cartera '+(++n);const rows=button.dataset.publicClone!==undefined?state.models[Number(button.dataset.publicClone)].rows.map(row=>({...row})):[{ticker:'',weight:100}];state.models.push({name,rows});mutation=true;}
   for(const [attribute,action] of [['publicRemove',index=>state.models.splice(index,1)],['publicRow',index=>state.models[index].rows.push({ticker:'',weight:''})],['publicNormalize',index=>{const rows=state.models[index].rows,total=rows.reduce((sum,row)=>sum+Number(row.weight),0);if(!(total>0)||rows.some(row=>!Number.isFinite(Number(row.weight))||Number(row.weight)<0))throw Error('Introduce pesos positivos antes de normalizar.');rows.forEach(row=>row.weight=Number((Number(row.weight)/total*100).toFixed(6)));}]])if(button.dataset[attribute]!==undefined){try{action(Number(button.dataset[attribute]));mutation=true;}catch(error){panel.querySelector('[role=status]').textContent=error.message;return;}}
   if(button.dataset.publicRowRemove!==undefined){const [m,r]=button.dataset.publicRowRemove.split(':').map(Number);state.models[m].rows.splice(r,1);mutation=true;}
   if(mutation){changed();cards();}
  });
 }
 document.addEventListener('DOMContentLoaded',init);return {state,calculate,view};
})();
