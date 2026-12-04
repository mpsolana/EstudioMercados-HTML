// GP APP reads historical prices exclusively from workbooks already loaded by the application.
const ExcelAnalysis=(()=>{
 function sources(){
  const result=new Map();
  const add=collection=>{for(const [id,item] of Object.entries(collection||{})){const data=item?.data||item;if(Array.isArray(data)&&data.length>1)result.set(String(id).toUpperCase(),{label:item.label||item.name||id,data});}};
  add(window.masterPriceSeries);
  if(typeof loadedPortfolio!=='undefined'){add(loadedPortfolio?.benchmarks);add(loadedPortfolio?.priceSeries);}
  return result;
 }
 function series(id,start,end){
  const item=sources().get(String(id).toUpperCase());if(!item)throw Error('Selecciona un activo con históricos del Maestro Excel.');
  const from=Date.parse(start),to=Date.parse(end);if(!Number.isFinite(from)||!Number.isFinite(to)||to<from)throw Error('Revisa las fechas de inicio y fin.');
  const data=item.data.map(point=>({date:new Date(point.date),price:point.price})).filter(point=>+point.date>=from&&+point.date<=to);
  FinanceCore.validateSeries(data,id);if(data.length<2)throw Error('El Excel no contiene dos precios válidos del activo en ese periodo.');return data;
 }
 function selectAsset(){
  const select=document.getElementById('gpExcelAsset'),key=select.value,item=sources().get(key);if(!item)return;
  document.getElementById('tickerInput').value=key;
  const dates=item.data.map(p=>+new Date(p.date)).filter(Number.isFinite);
  document.getElementById('startDate').value=new Date(Math.min(...dates)).toISOString().slice(0,10);
  document.getElementById('endDate').value=new Date(Math.max(...dates)).toISOString().slice(0,10);
 }
 function refresh(){
  const select=document.getElementById('gpExcelAsset');if(!select)return;
  const previous=select.value,query=document.getElementById('gpExcelSearch').value.toLocaleLowerCase('es'),items=[...sources()].filter(([id,item])=>(id+' '+item.label).toLocaleLowerCase('es').includes(query));
  select.replaceChildren(new Option(items.length?'Selecciona un activo':'Carga el Maestro Excel en Carga de datos',''));
  for(const [id,item] of items)select.add(new Option(item.label===id?id:`${item.label} · ${id}`,id));
  if(items.some(([id])=>id===previous))select.value=previous;
  else{document.getElementById('tickerInput').value='';select.value='';}
 }
 async function run(useLoaded=false){
  const ticker=document.getElementById('tickerInput').value,start=document.getElementById('startDate').value,end=document.getElementById('endDate').value;
  const loader=document.getElementById('loader'),results=document.getElementById('resultsArea');loader.classList.remove('hidden');results.classList.add('hidden');document.getElementById('statusBox').classList.remove('hidden');
  try{
   const rawData=useLoaded&&ticker==='CARTERA'?currentData.map(p=>({date:new Date(p.date),price:p.price})):series(ticker,start,end);
   FinanceCore.validateSeries(rawData,ticker);currentData=rawData;currentTicker=ticker;
   currentDataFrequency=useLoaded&&ticker==='CARTERA'?(loadedPortfolio?.frequency||inferDataFrequency(rawData)):inferDataFrequency(rawData);
   if(useLoaded&&ticker==='CARTERA')preparePortfolioReportAllocationState();
   globalVixData=null;globalOilData=null;globalRatesData=null;
   updateStatus(`Calculando indicadores con ${rawData.length} precios del Excel…`);
   await PortfolioLoading.phase(50,'Calculando rentabilidad, riesgo y ventanas móviles…');
   const stats=calculateRollingStats(rawData,currentDataFrequency),timeSeries=calculateTimeSeries(rawData,currentDataFrequency),ddData=calculateDrawdownData(rawData),episodes=calculateEpisodes(rawData,ddData.cumulativeMax),yearly=calculateYearlyStats(rawData,currentDataFrequency);
   const tech=calculateTechnicalIndicators(rawData),season=calculateSeasonality(rawData,currentDataFrequency),annual=calculateAnnualDistribution(rawData),ath=calculateATHAnalysis(rawData),general=calculateGeneralMetrics(rawData,currentDataFrequency),dip=calculateDipAnalysis(rawData,ddData.drawdowns),best=calculateBestDaysAnalysis(rawData);
   globalTechData=tech;globalATHResults=ath.results;globalDipResults=dip;
   renderTable(stats);renderForwardReturnsMatrix(rawData);renderBarChart(stats);renderRollingVolatility(rawData,currentDataFrequency);renderLineChart(timeSeries);renderDrawdownChart(rawData,ddData,ticker);renderDrawdownSpaghettiChart(rawData,ddData,ticker);renderDrawdownTable(episodes);renderDrawdownQualityTable(calculateDrawdownQualityMetrics(rawData,ddData,currentDataFrequency));renderYearlyTable(yearly);renderTechnicalChart(rawData,tech,ticker);renderGeneralMetrics(general,ticker);
   await FinancialVisuals.settled();await PortfolioLoading.phase(85,'Completando gráficos del histórico…');
   renderSeasonalityCharts(season,ticker);renderAnnualDistributionChart(annual,ticker);renderAnnualHistWithYears(annual);renderATHPriceChart(rawData,ath,ticker);renderATHForwardChart(ath.results);updateATHWidgets();updateDipWidgets();renderBestDaysCharts(best,ticker);renderDrawdownDurationTable(calculateDrawdownDurations(rawData,ddData.cumulativeMax));renderSeasonalityYoY(calculateYoYAnalysis(rawData),ticker);renderSeasonalityDeciles(rawData,ticker);renderMonthlyHeatmap(rawData);renderSigmaEvents(general);
   await FinancialVisuals.settled();results.classList.remove('hidden');
   updateStatus(`Análisis completado · ${rawData[0].date.toLocaleDateString('es-ES')} a ${rawData.at(-1).date.toLocaleDateString('es-ES')} · fuente: Excel.`);
   await Promise.all([...document.querySelectorAll('#section-cartera .js-plotly-plot, #resultsArea .js-plotly-plot')].filter(el=>el.getClientRects().length&&el.clientWidth>0).map(el=>Plotly.Plots.resize(el)));
  }catch(error){updateStatus(error.message);if(useLoaded)throw error;}finally{loader.classList.add('hidden');}
 }
 function init(){
  document.getElementById('gpExcelAsset').addEventListener('change',selectAsset);document.getElementById('gpExcelSearch').addEventListener('input',refresh);
  for(const name of ['importFundScoringPortfolioFile','importPortfolioExcel']){const original=window[name];if(typeof original==='function')window[name]=async(...args)=>{try{return await original(...args);}finally{refresh();}};}
  refresh();document.getElementById('section-btn-individual').addEventListener('click',refresh);
 }
 document.addEventListener('DOMContentLoaded',init);return {sources,series,refresh,run};
})();
