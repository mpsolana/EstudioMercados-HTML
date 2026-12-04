document.addEventListener('DOMContentLoaded',()=>{
 const input=document.getElementById('gpPriceFile'),status=document.getElementById('gpPriceStatus');
 input.addEventListener('change',async()=>{try{status.textContent='Validando históricos…';const result=await MarketData.importFile(input.files[0]);status.textContent=result.count+' históricos importados. Los análisis anteriores conservan sus resultados: vuelve a calcular para usar estos precios.';const list=document.getElementById('gpPriceList');list.replaceChildren();for(const row of result.rows){const li=document.createElement('li');li.textContent=`${row.ticker} · ${row.currency} · ${row.start} → ${row.end} · ${row.count} precios · ${row.priceType==='adjusted-close'?'ajustados':'cierre sin ajustar'}`;list.append(li);}}catch(error){status.textContent='No se ha importado: '+error.message;}finally{input.value='';}});
 // These controls are created by shared UI modules; use local terminology, not download promises.
 const adapt=()=>{
  const set=(node,text)=>{if(node&&node.textContent!==text)node.textContent=text;};
  set(document.querySelector('#portfolioSubtabContent-yahoo h3'),'Crear cartera con históricos importados');
  set(document.querySelector('[data-load-yahoo-assets]'),'Leer evolución importada');
  set(document.getElementById('loadPortfolioBtn'),'Cargar históricos importados');
  const note=document.querySelector('#overviewYahooStatus')?.previousElementSibling?.previousElementSibling;if(note?.classList.contains('overview-context'))set(note,'Los tickers identifican los históricos públicos importados. Este programa no consulta Yahoo. La hoja «Yahoo tickers» conserva la correspondencia por ISIN.');
  const tools=document.querySelectorAll('button');for(const tool of tools)if(tool.textContent.trim()==='Cartera Yahoo')tool.textContent='Históricos importados';
 };
 adapt();new MutationObserver(adapt).observe(document.body,{childList:true,subtree:true});
});
