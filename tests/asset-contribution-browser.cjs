const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1500,height:1000}}),errors=[],requests=[];
  page.on('pageerror',error=>errors.push(error.message));page.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url());});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../local.html')).href,{waitUntil:'load'});
  await page.evaluate(async()=>{
   const dates=Array.from({length:181},(_,i)=>new Date(Date.UTC(2011,i,1))),keys=['ES0000000001','ES0000000002'],weights={[keys[0]]:.6,[keys[1]]:.4},returns={[keys[0]]:dates.slice(1).map((_,i)=>.004+.015*Math.sin(i*.7)),[keys[1]]:dates.slice(1).map((_,i)=>.01+.07*Math.cos(i*.5))},settings={rebalance:'quarterly',costBps:15};
   const path=FinanceCore.portfolioPath(keys.map(ticker=>({ticker,weight:weights[ticker]})),dates,returns,settings);let price=100;const portfolioSeries=dates.map((date,i)=>({date,price:i?price*=1+path[i-1]:price}));
   assetAllocationState={keys,weights,returns,labels:{[keys[0]]:'Bonos EUR',[keys[1]]:'Renta variable global'},sourceLabel:'Cartera de prueba',portfolioSeries,originalWeights:{...weights},calculationSettings:settings,frequency:'M',dates:dates.slice(1)};
   switchSection('cartera');PortfolioWorkspace.scope='individual';PortfolioWorkspace.step='diagnosis';PortfolioWorkspace.tool='assets';portfolioWorkflowRefresh();
   renderAssetAllocationWeights();updateAssetAllocationAnalysis();await FinancialVisuals.settled();
  });
  assert.equal(await page.locator('#assetAllocationMetricsBody tr').count(),3);
  assert.equal(await page.locator('#assetAllocationContributionBody tr').count(),4);
  assert.match(await page.locator('#assetAllocationMetricsBody').locator('..').innerText(),/Sharpe anual/);
  const heat=await page.locator('#assetAllocationMetricsBody tr').evaluateAll(rows=>({a:rows[0].cells[1].style.backgroundColor,b:rows[1].cells[1].style.backgroundColor,total:rows.at(-1).cells[1].style.backgroundColor}));
  assert.ok(heat.a&&heat.b&&heat.a!==heat.b);assert.equal(heat.total,'');
  assert.match(await page.locator('#assetAllocationContributions').innerText(),/Costes de rebalanceo/);
  assert.equal(await page.getByRole('combobox',{name:'Plazo de contribución al retorno'}).inputValue(),'12');
  await page.getByRole('combobox',{name:'Plazo de contribución al retorno'}).selectOption('36');
  assert.match(await page.locator('[data-attribution-summary]').innerText(),/3 años anualizado/);
  assert.equal(await page.evaluate(()=>document.getElementById('assetAllocationRiskContributionChart').data[1].x.length),3);
  await page.getByRole('combobox',{name:'Indicador comparado con el peso'}).selectOption('sharpe');
  assert.equal(await page.evaluate(()=>document.getElementById('assetAllocationRiskContributionChart').layout.xaxis2.title.text),'Ratio Sharpe');
  assert.equal(await page.evaluate(()=>document.getElementById('assetAllocationRiskContributionChart').data[1].x.length),2);
  const oldSharpe=await page.locator('#assetAllocationMetricsBody tr').first().locator('td').last().innerText();
  await page.getByRole('spinbutton',{name:'Tasa libre de riesgo anual para Sharpe'}).fill('2.5');await page.getByRole('spinbutton',{name:'Tasa libre de riesgo anual para Sharpe'}).press('Tab');
  assert.notEqual(await page.locator('#assetAllocationMetricsBody tr').first().locator('td').last().innerText(),oldSharpe);
  assert.equal(await page.locator('#portfolioRiskFree').inputValue(),'2.5');
  if(process.env.ATTRIBUTION_SCREENSHOT)await page.locator('#assetAllocationContributions').screenshot({path:process.env.ATTRIBUTION_SCREENSHOT.replace('.png','-sharpe.png')});
  for(const metric of ['return','drawdown']){await page.getByRole('combobox',{name:'Indicador comparado con el peso'}).selectOption(metric);assert.match(await page.locator('[data-comparison-note]').innerText(),/escalas distintas/);assert.equal(await page.evaluate(()=>document.getElementById('assetAllocationRiskContributionChart').data[1].xaxis),'x2');}
  await page.getByRole('combobox',{name:'Indicador comparado con el peso'}).selectOption('risk');
  await page.evaluate(async()=>{setAssetAllocationWeight(0,80);await FinancialVisuals.settled();});
  assert.equal(await page.getByRole('combobox',{name:'Plazo de contribución al retorno'}).inputValue(),'36');
  const values=await page.evaluate(()=>{const h=assetAllocationState.analysisRows.find(h=>h.months===36),text=document.querySelector('[data-attribution-summary]').textContent;return {mean:h.mean,text,rows:document.querySelectorAll('#assetAllocationContributionBody tr').length};});
  assert.match(values.text,new RegExp((values.mean*100).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2}).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  assert.equal(values.rows,4);
  if(process.env.ATTRIBUTION_SCREENSHOT)await page.locator('#assetAllocationContributions').screenshot({path:process.env.ATTRIBUTION_SCREENSHOT});
  // A mismatch must replace old output with an explicit message, not stale contributions.
  await page.evaluate(()=>{assetAllocationState.weights={...assetAllocationState.originalWeights};assetAllocationState.returns.ES0000000001[1]+=.1;updateAssetAllocationAnalysis();});
  assert.match(await page.locator('#assetAllocationContributions').innerText(),/no coincide/);
  assert.equal(await page.locator('#assetAllocationContributionBody').count(),0);
  // The standalone monthly allocation reuses real month labels, not synthetic calendar dates.
  await page.evaluate(async()=>{
   const data=Object.fromEntries(['A','B'].map((key,k)=>[key,Array.from({length:72},(_,i)=>({dateKey:new Date(Date.UTC(2020,i,1)).toISOString().slice(0,7),ret:.005+.02*Math.sin(i+k)}))]));
   setupAssetAllocationState(data,{A:'Activo A',B:'Activo B'},'Series mensuales');await FinancialVisuals.settled();
  });
  assert.match(await page.locator('#assetAllocationContributions').innerText(),/31\/12\/2019/);
  assert.equal(await page.locator('#assetAllocationMetricsBody tr').count(),3);
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log('Asset distribution: metrics, linked contributions, risk chart, horizon selector and weight refresh verified; no network.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
