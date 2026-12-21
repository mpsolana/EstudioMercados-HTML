const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:950}});
  page.setDefaultTimeout(4000);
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
  assert.deepEqual(errors,[]);
  console.log('Aggregate workbook, benchmark isolation and pinned columns OK');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
