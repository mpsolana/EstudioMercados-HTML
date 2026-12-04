const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  for(const edition of ['web','local']){
   const page=await browser.newPage({viewport:{width:1500,height:1000}}),errors=[],requests=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
   if(edition==='web')await page.route('https://**/*',route=>{
    const url=route.request().url(),manifest=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../assets/vendor/local/manifest.json'))),entry=manifest.find(e=>e.url===url||url.startsWith('https://cdn.tailwindcss.com/')&&e.file==='tailwind.js');
    return entry?route.fulfill({path:path.resolve(__dirname,'../assets/vendor/local',entry.file)}):route.abort();
   });
   await page.goto(pathToFileURL(path.resolve(__dirname,edition==='web'?'../dist/web/index.html':'../local-release/local.html')).href,{waitUntil:'domcontentloaded',timeout:60000});
   await page.waitForTimeout(1200);
   assert.deepEqual(errors,[],edition+' initial errors');
   const sections=await page.locator('.app-section').evaluateAll(nodes=>nodes.map(n=>n.id));
   if(edition==='web'){
    assert.deepEqual(sections,['section-mercados','section-valoraciones','section-macro']);
    assert.equal(await page.locator('input[type=file]').count(),0);
    assert.equal(await page.evaluate(()=>typeof SharedData),'undefined');assert.equal(await page.evaluate(()=>typeof OverviewPanel),'undefined');
    assert.equal(await page.evaluate(()=>typeof loadPortfolioSeries),'undefined');
    await page.evaluate(()=>{
     const points=Array.from({length:300},(_,i)=>({date:new Date(Date.UTC(2025,0,i+1)),price:100+i/10}));
     for(const m of marketIndices)globalIndicesData[m.s]=points;for(const m of assetClasses)globalAssetsData[m.s]=points;
     filterMarketsSection('indices','YTD');filterMarketsSection('assets','YTD');renderMarketDrawdown();
    });
    assert.ok(await page.locator('#section-mercados .js-plotly-plot').count());
    // Export path with deterministic public data; no private modules are present.
    await page.evaluate(()=>{MarketData.prices=async ticker=>{MarketData.metadata.set(ticker,{currency:'EUR',priceType:'adjusted-close',name:ticker});return [{date:new Date('2025-01-01'),price:100},{date:new Date('2025-02-01'),price:102}];};});
    const download=page.waitForEvent('download');await page.locator('#gpDownloadPrices').click();const file=await download;await file.saveAs(path.resolve(__dirname,'../test-results/public-prices.json'));
   }else{
    assert.deepEqual(sections,['section-panel','section-cartera','section-ayuda','section-individual']);
    assert.equal(await page.evaluate(()=>typeof loadMarketsData),'undefined');assert.equal(await page.evaluate(()=>typeof fetchOpenFigiJson),'function');
    await page.locator('#gpPriceFile').setInputFiles(path.resolve(__dirname,'../test-results/public-prices.json'));
    await page.waitForFunction(()=>document.getElementById('gpPriceStatus').textContent.includes('históricos importados.'));
    const points=await page.evaluate(()=>MarketData.prices('^GSPC','2025-01-01','2025-02-01'));assert.equal(points.length,2);
    await assert.rejects(()=>page.evaluate(()=>MarketData.prices('MISSING','2025-01-01','2025-02-01')),/No hay precios importados/);
    await page.locator('#section-btn-cartera').click();
    await page.locator('#section-btn-individual').click();
    assert.equal(await page.evaluate(()=>document.getElementById('section-individual').classList.contains('active')),true);
    assert.deepEqual(requests,[],'private edition attempted network');
   }
   assert.deepEqual(errors,[],edition+' interaction errors');
   await page.screenshot({path:path.resolve(__dirname,'../test-results/gp-'+edition+'.png'),fullPage:false});
   await page.close();console.log(edition+': separated sections, startup and data transfer OK.');
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
