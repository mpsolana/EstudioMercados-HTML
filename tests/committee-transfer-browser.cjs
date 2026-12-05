const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1500,height:1000}}),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url());});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../local-release/local.html')).href,{waitUntil:'load'});
  await page.evaluate(async()=>{
   const ids=n=>'ES'+String(n).padStart(10,'0'),records=Array.from({length:7},(_,i)=>({isin:ids(i+1),name:'Fondo '+(i+1),category:i===3?'RV Global':'RF Europa',manager:'Gestora',score:2.5+i*.1,ter:1-i*.1,ret5:4,risk5:3}));
   fundUniverseState={records,isinIndex:new Map(records.map(r=>[r.isin,r])),quartiles:buildFundQuartiles(records)};
   const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Categoria','Subcategoria','Cartera estratégica Prudente','Cartera estratégica Decidido'],['RF EUR','RF Europa',80,40],['RV Global','RV Global',20,60]]),'Carteras Modelo');
   GdcModel.loadWorkbook(book,'GDC.xlsx');
   for(const model of GdcModel.state.models){model.rows[0].currentPositions=[{isin:ids(1),share:60},{isin:ids(3),share:40}];model.rows[0].keepCurrent=true;model.rows[1].currentPositions=[{isin:ids(4),share:100}];model.rows[1].keepCurrent=true;}
   GdcModel.state.models[1].rows[0].proposedPositions=[{isin:ids(2),share:100}];GdcModel.state.models[1].rows[0].keepCurrent=false;
   GdcModel.switchMode('GICI');GdcModel.state.models[0].rows[0].currentPositions=[{isin:ids(1),share:20},{isin:ids(3),share:80}];GdcModel.state.models[0].rows[0].keepCurrent=true;
   window.memoryFiles={};
   window.bindModel=async role=>{
    const original=GdcModel.exportExcel({returnWorkbook:true,includeHistory:false}),notes=XLSX.utils.aoa_to_sheet([['Conservar'],[4]]);notes.A2={t:'n',f:'2+2',v:4};notes.A2.z='0.00';XLSX.utils.book_append_sheet(original,notes,'Notas propias');
    let data=new Uint8Array(XLSX.write(original,{type:'array',bookType:'xlsx'})),version=0;const memory={writes:0};
    memory.handle={name:role+'.xlsx',queryPermission:async()=> 'granted',requestPermission:async()=> 'granted',getFile:async()=>new File([data],role+'.xlsx',{lastModified:1700000000000+version}),createWritable:async()=>{let staged;return {write:async value=>{staged=new Uint8Array(value);},close:async()=>{data=staged;memory.writes++;version++;},abort:async()=>{}};}};
    memory.bytes=()=>data;memoryFiles[role]=memory;await SharedData.register(role,await memory.handle.getFile());SharedData.state.loaded[role].handle=memory.handle;
   };
   await bindModel('gici');GdcModel.switchMode('GDC');await bindModel('gdc');
   aggregatePositionsState={fileName:'Agregado de prueba.xlsx',aggregated:[],rows:[],hasAmounts:true,totalAmount:100000};
   aggregateScoringResults=[0,2,3,6].map((r,index)=>createAggregateResultState({isin:records[r].isin,name:records[r].name,weight:25,amount:25000,amountCount:1,rows:1,accounts:new Set(),clientCount:1},{record:records[r]},{}));
   applyAggregateRecord(0,ids(2));applyAggregateRecord(1,ids(6));useAggregateChangeAsOrigin(1);applyAggregateRecord(2,ids(2));aggregateScoringResults[2].included=false;applyAggregateRecord(3,ids(2));
   GdcModel.render();PortfolioWorkspace.scope='aggregate';PortfolioWorkspace.step='report';PortfolioWorkspace.tool='aggregate';switchSection('cartera');portfolioWorkflowRefresh();
   window.beforeTransfer=JSON.stringify(GdcModel.aggregateTransferScopes());
  });
  await page.locator('#aggregateModelTransferButton').click();
  assert.equal(await page.locator('[data-transfer-preview] tbody tr').count(),2);
  await page.locator('#aggregateModelTransferDialog summary').click();
  assert.match(await page.locator('[data-transfer-issues]').innerText(),/ya es distinta/);
  assert.match(await page.locator('[data-transfer-issues]').innerText(),/no está en las posiciones/);
  await page.locator('[data-transfer-profile][value="GICI:0"]').uncheck();await page.locator('[data-transfer-profile][value="GICI:1"]').uncheck();
  assert.equal(await page.locator('[data-transfer-preview] tbody tr').count(),1);
  await page.getByRole('button',{name:'Cancelar',exact:true}).click();
  assert.equal(await page.evaluate(()=>JSON.stringify(GdcModel.aggregateTransferScopes())===beforeTransfer),true);
  await page.locator('#aggregateModelTransferButton').click();
  fs.mkdirSync(path.join(__dirname,'../test-results'),{recursive:true});await page.locator('#aggregateModelTransferDialog').screenshot({path:path.join(__dirname,'../test-results/committee-transfer-review.png')});
  await page.locator('[data-transfer-apply]').click();await page.waitForFunction(()=>PortfolioWorkspace.scope==='model');
  const applied=await page.evaluate(()=>({mode:GdcModel.state.mode,scopes:GdcModel.aggregateTransferScopes(),logs:GdcModel.state.transferHistory,notice:document.getElementById('gdcTransferStatus').textContent}));
  const gdc=applied.scopes.find(s=>s.mode==='GDC'),gici=applied.scopes.find(s=>s.mode==='GICI');
  assert.deepEqual(gdc.models[0].rows[0].proposedPositions,[{isin:'ES0000000002',share:60},{isin:'ES0000000003',share:40}]);
  assert.deepEqual(gici.models[0].rows[0].proposedPositions,[{isin:'ES0000000002',share:20},{isin:'ES0000000003',share:80}]);
  assert.deepEqual(gdc.models[0].rows[0].currentPositions,[{isin:'ES0000000001',share:60},{isin:'ES0000000003',share:40}]);assert.equal(gdc.models[0].rows[0].portfolioWeight,80);
  assert.deepEqual(gdc.models[1].rows[0].proposedPositions,[{isin:'ES0000000002',share:100}]);assert.equal(applied.logs.GDC.length,1);assert.equal(applied.logs.GICI.length,1);assert.match(applied.notice,/Actualizar archivo de origen/);
  await page.locator('#gdcUpdateSource').click();await page.waitForFunction(()=>memoryFiles.gdc.writes===1&&!SharedData.state.busy);
  await page.locator('[data-gdc-mode="GICI"]').click();await page.locator('#gdcUpdateSource').click();await page.waitForFunction(()=>memoryFiles.gici.writes===1&&!SharedData.state.busy);
  const saved=await page.evaluate(()=>Object.fromEntries(['gdc','gici'].map(role=>{const book=XLSX.read(memoryFiles[role].bytes(),{type:'array',cellNF:true}),prefix=role.toUpperCase();return [role,{edition:XLSX.utils.sheet_to_json(book.Sheets[prefix+' Edicion']),audit:XLSX.utils.sheet_to_json(book.Sheets[prefix+' Transferencias']),formula:book.Sheets['Notas propias'].A2.f,format:book.Sheets['Notas propias'].A2.z}];})));
  for(const [role,share] of [['gdc',60],['gici',20]]){
   const row=saved[role].edition.find(r=>r.Modelo==='Cartera estratégica Prudente'&&r['Categoria GDC']==='RF EUR'&&r.Lado==='Propuesta'&&r.ISIN==='ES0000000002');assert.equal(row['Peso (%)'],share);
   assert.equal(saved[role].audit.length,1);assert.equal(saved[role].audit[0]['ISIN origen'],'ES0000000001');assert.equal(saved[role].audit[0]['ISIN destino'],'ES0000000002');assert.equal(saved[role].audit[0]['Archivo origen'],'Agregado de prueba.xlsx');assert.equal(saved[role].formula,'2+2');assert.equal(saved[role].format,'0.00');
  }
  await page.locator('#gdcUpdateSource').click();await page.waitForFunction(()=>!SharedData.state.busy);assert.equal(await page.evaluate(()=>memoryFiles.gici.writes),1);
  const restored=await page.evaluate(()=>{
   GdcModel.switchMode('GDC');GdcModel.loadPriorWorkbook(XLSX.read(memoryFiles.gdc.bytes(),{type:'array',cellNF:true}));
   const gdc=GdcModel.state.transferHistory.GDC;GdcModel.switchMode('GICI');GdcModel.loadPriorWorkbook(XLSX.read(memoryFiles.gici.bytes(),{type:'array',cellNF:true}));
   const remaining=GdcModel.previewAggregateTransfer(AggregateModelTransfer.changes(),['GDC:0','GDC:1','GICI:0','GICI:1']).patches.length;
   GdcModel.state.models[0].rows[0].keepCurrent=true;
   const repeat=GdcModel.previewAggregateTransfer(AggregateModelTransfer.changes(),['GICI:0']);
   return {gdc,gici:GdcModel.state.transferHistory.GICI,remaining,repeat:repeat.patches.length,repeatReasons:repeat.issues.map(i=>i.reason).join(' ')};
  });
  assert.equal(restored.gdc.length,1);assert.equal(restored.gici.length,1);assert.equal(restored.remaining,0);assert.equal(restored.gici[0].share,20);assert.equal(restored.repeat,0);assert.match(restored.repeatReasons,/ya transferida/);assert.match(restored.gici[0].committeeDate,/^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);console.log('Committee transfer: review, cancellation, profile choices, proxy exclusion, weights, two source saves, repeat save and audit reload verified.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
