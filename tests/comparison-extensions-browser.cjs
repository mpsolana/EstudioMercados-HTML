const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1100}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  if(process.env.RATE_TEST_LIB_DIR)await page.route('https://**/*',route=>{
   const url=route.request().url(),file=url.includes('cdn.tailwindcss.com')?'mandate-tailwind.js':url.endsWith('/plotly.min.js')?'mandate-plotly-alt.js':url.endsWith('/xlsx.full.min.js')?'mandate-xlsx.cjs':url.endsWith('/math.min.js')?'mandate-math.js':null;
   return file?route.fulfill({path:path.join(process.env.RATE_TEST_LIB_DIR,file),contentType:'application/javascript'}):route.abort();
  });
  await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href,{waitUntil:'load'});
  await page.evaluate(()=>{
   const records=Array.from({length:15},(_,i)=>({isin:'ES'+String(i+1).padStart(10,'0'),name:'Fondo de prueba '+i,category:'Bonos EUR',currency:'EUR',manager:'Gestora A',score:i%5,ter:.3+i/100,aum:50+i,ret1:2+i,ret3:3+i,ret5:i===14?NaN:4+i,ret10:NaN,risk1:1+i/10,risk3:2+i/10,risk5:3+i/10,risk10:NaN,dd1:-i,dd3:-i*2,dd5:-i*3,dd10:NaN}));
   records.push({...records[4],isin:'US0000000001',currency:'USD',ret1:1000});
   fundUniverseState={records,isinIndex:new Map(records.map(record=>[record.isin,record])),quartiles:buildFundQuartiles(records)};
   document.getElementById('fundUniverseCompareOriginInput').value=records[0].isin;
   fundUniverseCompareState.proposedIsin=records[2].isin;fundUniverseCompareState.comparisons=[records[1].isin];
   switchSection('cartera');PortfolioWorkspace.scope='initial';PortfolioWorkspace.step='metrics';portfolioWorkflowRefresh();renderFundUniverseMetricComparison();
  });
  await page.waitForFunction(()=>document.getElementById('universeMetricBarChart').data?.length===3&&document.getElementById('universeMetricRangeChart').layout?.shapes.length>0);
  assert.deepEqual(await page.evaluate(()=>document.getElementById('universeMetricBarChart').data[0].y),[2,3,4,null]);
  assert.match(await page.locator('#universeMetricRangeChart').innerText(),/n=12/);
  assert.match(await page.locator('#universeMetricRangeChart').innerText(),/n=11/);
  assert.ok(await page.evaluate(()=>document.getElementById('universeMetricRangeChart').layout.shapes.every(shape=>shape.y1<1000)));
  await page.locator('#universeExtraMetric').selectOption('risk');
  await page.waitForFunction(()=>document.getElementById('universeMetricBarChart').data[0].y[0]===1);
  await page.locator('#universeExtraMetric').selectOption('ter');
  await page.waitForFunction(()=>document.getElementById('universeMetricBarChart').data[0].y.length===1);
  await page.locator('#universeExtraMetric').selectOption('ret');
  if(process.env.COMPARISON_SCREENSHOT)await page.locator('#universeExtraCharts').screenshot({path:process.env.COMPARISON_SCREENSHOT});
  await page.setViewportSize({width:700,height:1000});
  await page.waitForFunction(()=>document.getElementById('universeMetricBarChart')._fullLayout.width<700);
  assert.ok(await page.locator('#universeExtraCharts').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.setViewportSize({width:1600,height:1100});
  await page.evaluate(()=>{
   const series=[{date:new Date(2026,0,9),price:100},{date:new Date(2026,0,12),price:110},{date:new Date(2026,0,14),price:120}];
   globalIndicesData[marketIndices[0].s]=series;globalAssetsData[assetClasses[0].s]=series;globalCurrenciesData[currencyTickers[0]]=series;
   MarketMatrixDate.refresh();switchSection('mercados');
  });
  for(const id of ['indices','assets','currencies'])assert.equal(await page.locator(`#${id}TableBody tr:first-child td`).count(),15);
  await page.locator('#marketsMatrixStartDate').fill('2026-01-11');await page.locator('#marketsMatrixStartDate').dispatchEvent('change');
  for(const id of ['indices','assets','currencies']){
   assert.equal(await page.locator(`#${id}TableBody tr:first-child td`).count(),16);
   const cell=page.locator(`#${id}TableBody [data-market-date-value]`).first();assert.match(await cell.innerText(),/20\.00%/);assert.match(await cell.getAttribute('title'),/09\/01\/2026.*14\/01\/2026/);
   const table=page.locator(`#${id}TableBody`).locator('..');assert.equal(await table.locator('thead [data-market-date-column]').count(),1);
   assert.equal(await table.locator('thead tr:first-child th[colspan]').first().getAttribute('colspan'),'7');
   assert.match(await page.locator(`#${id}TableFoot [data-market-date-footer]`).innerText(),/100\.00%/);
   assert.equal(await table.locator('tfoot tr').evaluate(row=>[...row.cells].reduce((sum,cell)=>sum+cell.colSpan,0)),16);
  }
  await page.evaluate(()=>{
   globalIndicesData[marketIndices[1].s]=[{date:new Date(2026,0,9),price:100},{date:new Date(2026,0,12),price:90},{date:new Date(2026,0,14),price:80}];
   globalIndicesData[marketIndices[2].s]=[{date:new Date(2026,0,12),price:110},{date:new Date(2026,0,14),price:120}];
  });
  await page.locator('#marketsMatrixStartDate').fill('2026-01-11');await page.locator('#marketsMatrixStartDate').dispatchEvent('change');
  const dateHeader=page.locator('#indicesTableBody').locator('..').locator('[data-market-date-column]');await dateHeader.click();
  let sorted=await page.locator('#indicesTableBody [data-market-date-value]').evaluateAll(cells=>cells.map(cell=>cell.dataset.sortValue));
  assert.ok(Number(sorted[0])<0&&Number(sorted[1])>0&&sorted[2]==='');
  await dateHeader.click();sorted=await page.locator('#indicesTableBody [data-market-date-value]').evaluateAll(cells=>cells.map(cell=>cell.dataset.sortValue));
  assert.ok(Number(sorted[0])>0&&Number(sorted[1])<0&&sorted[2]==='');
  await page.locator('#marketsMatrixDateClear').click();
  await page.locator('#indicesTableBody').locator('..').locator('thead tr').last().locator('th').nth(1).click();
  assert.match(await page.locator('#indicesTableBody tr').first().innerText(),/Euro Stoxx 50/);
  await page.locator('#marketsMatrixStartDate').fill('2025-01-01');await page.locator('#marketsMatrixStartDate').dispatchEvent('change');
  assert.equal(await page.locator('#indicesTableBody [data-market-date-value]').first().innerText(),'—');
  await page.locator('#marketsMatrixDateClear').click();
  for(const id of ['indices','assets','currencies']){
   assert.equal(await page.locator(`#${id}TableBody tr:first-child td`).count(),15);
   assert.equal(await page.locator(`#${id}TableBody`).locator('..').locator('[data-market-date-column]').count(),0);
  }
  await page.evaluate(()=>{fundUniverseState=null;renderFundUniverseMetricComparison();});
  assert.equal(await page.locator('#universeMetricBarChart svg').count(),0);
  await page.setViewportSize({width:700,height:1000});
  assert.deepEqual(errors,[]);
  console.log('Universe indicators, peer bands and optional date columns in all three matrices OK.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
