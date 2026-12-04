// Private edition: reads imported public histories only. No transport or API client.
const MarketData=(()=>{
 let imported=new Map();const metadata=new Map();
 async function prices(ticker,start,end){
  const item=imported.get(String(ticker).toUpperCase());
  if(!item)throw Error('No hay precios importados para '+ticker+'. Importa el archivo público GP APP.');
  const from=Date.parse(start),to=Date.parse(end);if(!Number.isFinite(from)||!Number.isFinite(to)||to<from)throw Error('Fechas inválidas.');
  const result=item.data.filter(point=>+point.date>=from&&+point.date<=to);
  if(result.length<2)throw Error('El histórico importado no tiene dos precios en el periodo elegido: '+ticker+'.');
  metadata.set(String(ticker).toUpperCase(),item.metadata);return result.map(point=>({...point,date:new Date(point.date)}));
 }
 async function importFile(file){
  if(!file||file.size>PriceExchangeCore.MAX_BYTES)throw Error('Elige un archivo de precios GP APP de hasta 50 MB.');
  const next=PriceExchangeCore.parse(await file.text()); // Validate everything before changing active data.
  imported=next;metadata.clear();for(const [ticker,item] of next)metadata.set(ticker,item.metadata);
  if(typeof OverviewPanel!=='undefined')OverviewPanel.state.yahooSeries.clear();
  if(typeof globalAssetsData!=='undefined')for(const [ticker,item] of next)globalAssetsData[ticker]=item.data.map(point=>({...point}));
  return {count:next.size,rows:[...next].map(([ticker,item])=>({ticker,...item.metadata,count:item.data.length}))};
 }
 return {prices,metadata,importFile};
})();
