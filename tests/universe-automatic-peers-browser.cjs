const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1100}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(pathToFileURL(path.resolve(__dirname,'../local-release/local.html')).href,{waitUntil:'load'});
  const [origin,manual,proposed,approved,held,both,other]=await page.evaluate(()=>{
   const names=['Origen','Manual','Propuesto','Aprobado','En cartera','Ambos grupos','Otra categoría'];
   const records=names.map((name,i)=>({isin:'ES'+String(i+1).padStart(10,'0'),name,category:i===6?'Bonos globales':'Bonos EUR',currency:'EUR',manager:'Gestora A',score:i%5,ter:.3+i/100,aum:50+i,ret1:2+i,ret3:3+i,ret5:4+i,risk1:1+i/10,risk3:2+i/10,risk5:3+i/10}));
   fundUniverseState={records,isinIndex:new Map(records.map(record=>[record.isin,record])),quartiles:buildFundQuartiles(records)};
   approvedFundsState.records=[records[2],records[3],records[5],records[6]];
   OverviewPanel.capturePositions([records[4],records[5],records[6]].map(record=>({ISIN:record.isin,INSTRUMENT:record.name,ACCOUNT:'DEMO','DIV INSTITUTION COUNTER VALUE':1000})),'Posiciones sintéticas.xlsx');
   switchSection('cartera');PortfolioWorkspace.scope='initial';PortfolioWorkspace.step='metrics';portfolioWorkflowRefresh();
   renderFundUniverseMetricComparison();
   return records.map(record=>record.isin);
  });
  const originInput=page.locator('#fundUniverseCompareOriginInput');
  await originInput.fill(origin);await page.locator('#fundUniverseCompareOriginPanel button').filter({hasText:origin}).click();
  await page.evaluate(id=>setFundUniverseCompareProposed(id),proposed);
  await page.locator('#fundUniverseCompareAddInput').fill(manual);
  await page.locator('button[onclick="addFundUniverseComparisonFund()"]').click();
  const approvedBox=page.getByRole('checkbox',{name:'Añadir fondos aprobados'});
  const heldBox=page.getByRole('checkbox',{name:'Añadir fondos en cartera'});
  const identity=page.locator('#fundUniverseCompareBody tr').first();
  const columns=()=>identity.locator('td .font-mono').allTextContents();
  assert.deepEqual(await columns(),[origin,manual,proposed]);
  await approvedBox.check();await heldBox.check();
  assert.deepEqual(new Set(await columns()),new Set([origin,manual,proposed,approved,held,both]));
  assert.equal((await columns()).length,6);
  assert.ok(!(await columns()).includes(other));
  await page.waitForFunction(()=>document.querySelector('#fundUniverseCompareChart').data?.some(trace=>trace.name==='Aprobados y en cartera'));
  const colors=await page.locator('#fundUniverseCompareChart').evaluate(node=>Object.fromEntries(node.data.map(t=>[t.name,t.marker.color])));
  assert.equal(colors.Aprobados,'#0f766e');assert.equal(colors['En cartera'],'#92400e');assert.equal(colors['Aprobados y en cartera'],'#7c3aed');
  for(const id of ['universeMetricBarChart','universeMetricRangeChart']){
   await page.waitForFunction(chart=>document.getElementById(chart).data?.some(trace=>trace.legendgroup==='both'),id);
   assert.deepEqual(await page.locator('#'+id).evaluate(node=>node.data.filter(t=>t.legendgroup).map(t=>t.marker.color)),['#0f766e','#7c3aed','#92400e']);
  }
  if(process.env.GP_UNIVERSE_SCREENSHOT)await page.locator('#fundUniverseCompareChart').screenshot({path:process.env.GP_UNIVERSE_SCREENSHOT});
  const benchmark=page.locator('#fundUniverseCompareBenchmarkSelect');
  const proposedBox=page.getByRole('checkbox',{name:'Mostrar fondo propuesto'});
  const chartIds=['fundUniverseCompareChart','universeMetricBarChart','universeMetricRangeChart'];
  assert.equal(await proposedBox.isChecked(),true);
  await proposedBox.uncheck();
  assert.deepEqual(new Set(await columns()),new Set([origin,manual,approved,held,both]));
  assert.equal(await benchmark.locator('option[value="proposed"]').count(),0);
  assert.equal(await benchmark.inputValue(),'origin');
  assert.match(await page.locator('#fundUniverseCompareProposedBox').innerText(),new RegExp(proposed));
  await page.locator('#universeExtraMetric').selectOption('risk');
  await page.waitForFunction(({ids,isin})=>ids.every(id=>document.getElementById(id).data?.every(trace=>![trace.name,...(trace.text||[])].some(label=>String(label).includes(isin)))),{ids:chartIds,isin:proposed});
  await proposedBox.check();
  assert.ok((await columns()).includes(proposed));
  assert.equal(await benchmark.inputValue(),'proposed');
  await page.waitForFunction(({ids,isin})=>ids.every(id=>document.getElementById(id).data?.some(trace=>trace.name.includes(isin))),{ids:chartIds,isin:proposed});
  await page.locator('#universeExtraMetric').selectOption('ret');
  await benchmark.selectOption('comparison:'+approved);
  await approvedBox.uncheck();
  assert.deepEqual(new Set(await columns()),new Set([origin,manual,proposed,held,both]));
  assert.equal(await benchmark.inputValue(),'proposed');
  assert.match(await benchmark.locator(`option[value="comparison:${both}"]`).innerText(),/En cartera/);
  await heldBox.uncheck();
  assert.deepEqual(await columns(),[origin,manual,proposed]);
  await page.waitForFunction(()=>document.querySelector('#universeMetricBarChart').data?.length===3);
  await approvedBox.check();await heldBox.check();
  await originInput.fill(other);await page.locator('#fundUniverseCompareOriginPanel button').filter({hasText:other}).click();
  assert.deepEqual(await columns(),[other,manual]);
  assert.deepEqual(errors,[]);
  console.log('Comparativa universo: categoría del origen, colores, duplicados, selección manual y retirada de referencias verificados.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
