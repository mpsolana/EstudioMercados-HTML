const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:950}});
  page.setDefaultTimeout(4000);
  page.setDefaultNavigationTimeout(20000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.accept());
  await page.goto(pathToFileURL(path.resolve(__dirname,'../local-release/local.html')).href);
  await page.click('#section-btn-carga');
  await page.evaluate(async()=>{
   const a='ES0000000001',b='ES0000000002',c='ES0000000003';
   const book=XLSX.utils.book_new();
   for(const [name,rows] of Object.entries({
    weights:[['ticker','weight','name','asset_class'],[a,0.5,'Fondo A','RF'],[b,0.5,'Fondo B','RF']],
    prices:[['date',b,a],[45000,200,100],[45031,210,120]],
    bench:[['date','Indice'],[45000,100],[45031,105]],
    'bench categ':[['ticker','name','asset class'],['Indice','Indice','RF']]
   }))XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(rows),name);
   window.copy=new File([XLSX.write(book,{type:'array',bookType:'xlsx'})],'posicionesGDC.xlsx');
   await SharedData.scan('bbdd',[copy]);
   aggregatePositionsState=aggregateFundPositions([{isin:a,name:'Fondo A',amount:150},{isin:c,name:'Fondo C',amount:50}],'Posis');
   OverviewPanel.state.categories=new Map([a,c].map(isin=>[isin,{benchCategory:'RF'}]));
   renderAggregateScoringResults();
  });
  await page.check('#sharedMasterEur');
  await page.click('[data-action=load]');
  await page.waitForFunction(()=>!SharedData.state.busy);
  await page.evaluate(()=>{
   SharedData.state.loaded.aggregateMaster.handle={name:copy.name,getFile:async()=>copy,queryPermission:async()=>'granted',createWritable:async()=>({write:async data=>window.copy=new File([data],copy.name),close:async()=>{}})};
  });
  await page.click('[data-action=sync-aggregate]');
  await page.waitForFunction(()=>SharedData.state.saveResults?.aggregateMaster.status==='success',null,{timeout:5000});
  assert.deepEqual(await page.evaluate(async()=>{
   const s=XLSX.read(await copy.arrayBuffer()).Sheets;
   return [s.weights.B2.v,s.weights.D3.v,s.prices.B1.v,s.prices.B2.v,s.prices.C1.v,s.prices.C2?.v??null,s['Bajas 1'].B2.v,
    loadedPortfolio,massiveComparisonAssetsForBench('indice').assets.map(f=>f.key),s.bench.B3.v];
  }),[.75,'RF','ES0000000001',100,'ES0000000003',null,200,null,['ES0000000001'],105]);
  await page.click('#section-btn-cartera');
  await page.click('[data-workspace-scope=aggregate]');
  const row=page.locator('#aggregatePositionsTableBody tr[data-aggregate-bucket]').first();
  await row.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const bounds=()=>row.evaluate(r=>Array.from(r.cells).slice(0,5).map(c=>c.getBoundingClientRect().left));
  const before=await bounds();
  await row.evaluate(r=>r.closest('table').parentElement.scrollLeft=450);
  const after=await bounds();
  assert.deepEqual(after.slice(0,3),before.slice(0,3));
  assert.ok(after[4]<before[4]);
  await page.evaluate(async()=>{
   const [original,proxy,target]=['ES0000000001','ES0000000002','ES0000000003'];
   const records=[{isin:original,name:'Fondo A',ter:1,category:'RF'},{isin:proxy,name:'Clase B',ret3:2,ter:.7,category:'RF'},{isin:target,name:'Fondo C',category:'RF'}];
   fundUniverseState={records,isinIndex:new Map(records.map(row=>[row.isin,row]))};
   const position=aggregatePositionsState.aggregated.find(row=>row.isin===original);
   aggregateScoringResults=[createAggregateResultState(position,{record:records[0]},null)];
   setAggregateOrigin(0,proxy);
   editAggregateOriginMetrics(0);
  });
  await page.locator('.initial-origin-dialog input[name=ter]').fill('0.4');
  await page.locator('.initial-origin-dialog button[type=submit]').click();
  await page.evaluate(()=>{
   applyAggregateRecord(0,'ES0000000003');
   aggregateScoringResults[0].reviewNote='Menor coste';
   renderAggregateScoringResults();
  });
  await page.click('#aggregateReviewSave');
  await page.waitForFunction(()=>document.querySelector('#aggregateReviewStatus').textContent.includes('Guardado completado'));
  assert.deepEqual(await page.evaluate(async()=>{
   const book=XLSX.read(await copy.arrayBuffer()),row=sheetRows(book,'Revisión de fondos')[0];
   fundUniverseState.isinIndex.get('ES0000000002').ret3=7;
   AggregateWorkbook.activate(book,copy.name);
   const item=aggregateScoringResults[0];
   return [row.isin,row['ter (%) del origen'],row['retorno 3a (%) del origen'],book.Sheets.prices.B2.v,
    item.originOverride.ret3,item.originOverride.ter,item.currentRecord.isin,AggregateModelTransfer.changes()[0].rationale];
  }),['ES0000000001',.4,null,100,7,.4,'ES0000000003','Menor coste']);
  const report=await page.evaluate(async()=>{
   const date=year=>new Date(Date.UTC(year,11,30));
   const series=(years,prices)=>years.map((year,index)=>({date:date(year),price:prices[index]}));
   const years=[2019,2020,2021,2023,2024];
   const [actual,destination]=[aggregateScoringResults[0].originalRecord,aggregateScoringResults[0].currentRecord];
   Object.assign(actual,{ter:1.6,score:2,fundId:'F1',currency:'EUR'});
   Object.assign(destination,{ter:.9,score:3,fundId:'F2',currency:'EUR'});
   const cheap={...destination,isin:'ES0000000004',name:'Clase alternativa',ter:.4};
   fundUniverseState.records.push(cheap);
   fundUniverseState.isinIndex.set(cheap.isin,cheap);
   aggregateMaster={...aggregateMaster,priceSeries:{
    [actual.isin]:{key:actual.isin,label:actual.name,assetClass:'RF',data:series(years,[100,110,110,160,168])},
    [destination.isin]:{key:destination.isin,label:destination.name,assetClass:'RF',data:series([2023,2024],[100,110])}},
    benchmarks:{i:{label:'Benchmark RF',data:series(years,[100,105,110.25,120,126])}},benchCategories:{i:{assetClass:'RF'}}};
   populateFundComparisonControls();
   setMassiveCompareRange('3M');
   const ranking=document.querySelector('#massiveAnnualAlphaRanking').textContent;
   ReportControls.manager.range='YTD';
   document.getElementById('reportIncludeCharts').checked=false;
   const rankingReport=await buildManagerMassiveComparisonSections();
   const row=aggregateScoringResults[0];
   const summary=aggregateScoringSummary(),alpha=aggregateAnnualAlphaHtml(actual.isin);
   const other=createAggregateResultState({isin:'ES0000000005',name:'Fondo pendiente'},null,null);
   const changes=buildManagerProposedChangesSection({...summary,noScore:[other],weak:[other]});
   document.getElementById('reportIncludeCharts').checked=false;
   document.getElementById('reportIncludeDetails').checked=false;
   fundProposalState.rows=[{isin:actual.isin,current:actual,proposed:destination,weight:100}];
   await ReportControls.generateInitial();
   const doc=new DOMParser().parseFromString(fundProposalState.reportHtml,'text/html');
   const classes=[...doc.querySelectorAll('h2')].find(h=>h.textContent.includes('ISIN de la cartera final'))?.parentElement.textContent;
   window.changesPdf='<!doctype html><html><body><main class="report manager-report">'+changes+rankingReport+'</main></body></html>';
   return {alpha,changes,classes,ranking,rankingReport,note:row.reviewNote};
  });
  assert.match(report.alpha,/33[.,]33.*1\/3.*Benchmark RF/);
  for(const ranking of [report.ranking,report.rankingReport]){
   assert.match(ranking,/100(?:[.,]00)?\s*%/);
   assert.ok(ranking.indexOf('ES0000000003')<ranking.indexOf('ES0000000001'));
   assert.match(ranking,/2020–2024/);
   assert.match(ranking,/1 \/ 3/);
  }
  assert.match(report.changes,/Fondo actual/);
  assert.match(report.changes,/Fondo destino/);
  assert.doesNotMatch(report.changes,/Fondo pendiente/);
  assert.match(report.changes,/Menor coste/);
  assert.match(report.classes,/ES0000000003.*ES0000000004.*0\.50 pp/s);
  assert.doesNotMatch(report.classes,/ES0000000001/);
  const pdf=page.waitForEvent('download');
  assert.equal(await page.evaluate(()=>ReportDesign.downloadPdf(window.changesPdf,'Cambios-prueba.pdf')),true);
  assert.equal((await pdf).suggestedFilename(),'Cambios-prueba.pdf');
  assert.deepEqual(errors,[]);
  console.log('Aggregate workbook, annual ranking, report PDF and final share-class comparison verified');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
