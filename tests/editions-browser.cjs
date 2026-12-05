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
    assert.deepEqual(sections,['section-mercados','section-cartera','section-individual','section-valoraciones','section-macro','section-descargas']);
    assert.equal(await page.locator('input[type=file]').count(),1);assert.equal(await page.locator('#publicCatalogFile').count(),1);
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
    await page.locator('#section-btn-descargas').click();await page.locator('#gpConsultPrices').click();await page.waitForFunction(()=>!document.getElementById('gpDownloadPrices').disabled);
    const download=page.waitForEvent('download');await page.locator('#gpDownloadPrices').click();const file=await download;await file.saveAs(path.resolve(__dirname,'../test-results/public-prices.xlsx'));
   }else{
    assert.deepEqual(sections,['section-panel','section-cartera','section-ayuda','section-individual']);
    assert.equal(await page.evaluate(()=>typeof loadMarketsData),'undefined');assert.equal(await page.evaluate(()=>typeof fetchOpenFigiJson),'function');
    assert.equal(await page.locator('#gpExchange,#gpPriceFile').count(),0);
    assert.equal(await page.title(),'GP APP');
    for(const name of ['vix','oil','rates','correlation'])assert.equal(await page.locator('#tab-'+name+',#content-'+name).count(),0);
    assert.equal(await page.locator('[data-workspace-tool=yahoo],#individualComparePanel,#portfolioCompareYahooTicker').count(),0);
    await page.evaluate(async()=>{
     const book=XLSX.utils.book_new(),rows=Array.from({length:181},(_,i)=>[new Date(Date.UTC(2011,i,1)).toISOString().slice(0,10),100*Math.exp(i*.004+Math.sin(i*.4)*.03),100*Math.exp(i*.002+Math.cos(i*.3)*.01)]);
     XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['ticker','weight','name'],['ES0000000001',.6,'Activo A'],['ES0000000002',.4,'Activo B']]),'weights');
     XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['date','ES0000000001','ES0000000002'],...rows]),'prices');
     document.getElementById('portfolioPricesInBase').checked=true;
     await importFundScoringPortfolioFile(new File([XLSX.write(book,{type:'array',bookType:'xlsx'})],'Maestro prueba.xlsx'));
    });
    assert.ok(await page.evaluate(()=>Object.keys(window.masterPriceSeries||{}).length>=2));
    await page.locator('#section-btn-cartera').click();
    await page.locator('#section-btn-individual').click();
    await page.locator('#gpExcelAsset').selectOption('ES0000000001');
    assert.equal(await page.locator('#startDate').inputValue(),'2011-01-01');assert.equal(await page.locator('#endDate').inputValue(),'2026-01-01');
    await page.locator('#startDate').fill('2015-01-01');await page.locator('#endDate').fill('2020-12-01');
    await page.locator('#section-individual button[onclick="runAnalysis()"]').click();
    await page.waitForFunction(()=>document.getElementById('statusText').textContent.startsWith('Análisis completado'),{},{timeout:60000});
    assert.equal(await page.evaluate(()=>currentData.length),72);assert.equal(await page.evaluate(()=>currentDataFrequency),'M');
    assert.ok(await page.locator('#resultsArea .js-plotly-plot').count()>5);
    await page.locator('#section-btn-panel').click();
    await page.evaluate(async()=>{const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Fondos aprobados'],[],['ISIN','Nombre','Categoría SL'],['ES0000000001','Activo A','RF']]),'Fondos');await SharedData.scan('bbdd',[new File([XLSX.write(book,{type:'array',bookType:'xlsx'})],'Fondos de terceros 202611.xlsx')]);await SharedData.load();});
    assert.equal(await page.evaluate(()=>SharedData.state.loaded.approved?.name),'Fondos de terceros 202611.xlsx');assert.equal(await page.evaluate(()=>approvedFundsState.records.length),1);
    const publicBook=await page.evaluate(()=>{OverviewPanel.state.categories=new Map([['ES0000000001',{instrument:'Activo público',type:'RF',generic:'RF EUROPA',account:'PRIVATE_ACCOUNT',client:'PRIVATE_NAME'}]]);OverviewPanel.state.yahooTickers=new Map([['ES0000000001','AAA']]);const book=OverviewPanel.exportMarketCatalog({returnWorkbook:true});return {names:book.SheetNames,rows:book.SheetNames.map(name=>XLSX.utils.sheet_to_json(book.Sheets[name],{header:1}))};});
    assert.deepEqual(publicBook.names,['Categorización','Yahoo tickers']);assert.ok(!JSON.stringify(publicBook).includes('PRIVATE_'));
    const catalogDownload=page.waitForEvent('download');await page.getByRole('button',{name:'Exportar catálogo de mercados',exact:true}).click();const exportedCatalog=await catalogDownload;assert.equal(exportedCatalog.suggestedFilename(),'Catalogo de mercados.xlsx');await exportedCatalog.saveAs(path.resolve(__dirname,'../test-results/exported-public-catalog.xlsx'));
    if(process.env.GP_APPROVED_FILE){await page.locator('#sharedFiles').setInputFiles(process.env.GP_APPROVED_FILE);await page.waitForFunction(()=>!SharedData.state.busy&&SharedData.state.candidates.some(item=>item.role==='approved'));await page.getByRole('button',{name:'Cargar selección',exact:true}).click();await page.waitForFunction(()=>!SharedData.state.busy&&approvedFundsState.records.length>1);console.log('Real approved funds workbook: recognized and loaded without writes.');}
    await page.locator('#section-btn-individual').click();
    assert.equal(await page.evaluate(()=>document.getElementById('section-individual').classList.contains('active')),true);
    assert.deepEqual(requests,[],'private edition attempted network');
   }
   assert.deepEqual(errors,[],edition+' interaction errors');
   await page.waitForTimeout(500); // Let the existing tab fade finish before visual verification.
   await page.screenshot({path:path.resolve(__dirname,'../test-results/gp-'+edition+'.png'),fullPage:false});
   await page.close();console.log(edition+': separated sections and '+(edition==='local'?'Excel-only analysis, approved funds and no network':'public downloads')+' OK.');
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
