window.APP_EDITION='web';
window.APP_CONFIDENTIAL=false;
// The public build contains no private loaders. It does not expose a filesystem bridge.
document.addEventListener('DOMContentLoaded',()=>{
 const status=document.getElementById('gpDownloadStatus'),button=document.getElementById('gpDownloadPrices');
 button.addEventListener('click',async()=>{
  button.disabled=true;const entries=[];let failures=[];
  try{
   const tickers=[...new Set(document.getElementById('gpPublicTickers').value.toUpperCase().split(/[\s,;]+/).filter(Boolean))];
   const start=document.getElementById('gpPublicStart').value,end=document.getElementById('gpPublicEnd').value;
   if(!tickers.length||tickers.length>100||tickers.some(t=>!/^[A-Z0-9^=._-]{1,60}$/.test(t)))throw Error('Introduce entre 1 y 100 tickers públicos válidos.');
   if(!start||!end||start>=end)throw Error('La fecha inicial debe ser anterior a la final.');
   for(let i=0;i<tickers.length;i++){
    const ticker=tickers[i];status.textContent=`Descargando ${i+1}/${tickers.length}: ${ticker}…`;
    try{const data=await MarketData.prices(ticker,start,end),meta=MarketData.metadata.get(ticker);if(!meta?.currency)throw Error('sin divisa');entries.push({ticker,name:meta.name||ticker,currency:meta.currency,priceType:meta.priceType,points:data.map(p=>[p.date.toISOString().slice(0,10),p.price])});}catch(error){failures.push(ticker+': '+error.message);}
   }
   if(!entries.length)throw Error(failures.join(' · '));
   const payload={format:'gp-public-prices',version:1,createdAt:new Date().toISOString(),series:entries};PriceExchangeCore.validate(payload);
   const link=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'}));link.href=url;link.download='GP-APP-precios-'+new Date().toISOString().slice(0,10)+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
   status.textContent=`Descargados ${entries.length} históricos. Importa el archivo en GP APP Local.${failures.length?' No incluidos: '+failures.join(' · '):''}`;
  }catch(error){status.textContent='No se ha completado: '+error.message;}finally{button.disabled=false;}
 });
 const today=new Date();document.getElementById('gpPublicEnd').value=today.toISOString().slice(0,10);today.setFullYear(today.getFullYear()-15);document.getElementById('gpPublicStart').value=today.toISOString().slice(0,10);
});
