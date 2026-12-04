const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1500,height:1000}}),errors=[],requests=[];
  page.on('pageerror',error=>errors.push(error.message));page.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url());});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../local.html')).href,{waitUntil:'load'});
  await page.evaluate(async()=>{
   const make=(name,grids)=>{const book=XLSX.utils.book_new();for(const [sheet,rows] of Object.entries(grids))XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(rows),sheet);return {book,name};};
   const category=make('Categorizacion.xlsx',{'Categorización':[['ISIN','INSTRUMENTO','Tipo Activo','TIPO ACTIVO +','Campo propio','eur+usd'],['ES0000000001','Fondo de prueba','RENTA FIJA','RF EUROPA','Conservar',1]],'Renta fija':[['Tipo','Identificador','Nombre','Duracion modificada (anos)','YTM (%)'],['FONDO','ES0000000001','Fondo de prueba',3,.035]],'Yahoo tickers':[['ISIN','Instrumento','Ticker Yahoo','Columna privada'],['ES0000000001','Fondo de prueba','OLD','Conservar']],'Notas internas':[['No modificar'],[4]]});
   category.book.Sheets['Categorización'].F2={t:'n',f:'1+1',v:2};category.book.Sheets['Renta fija'].E2.z='0.00%';category.book.Sheets['Notas internas'].A2={t:'n',f:'2+2',v:4};category.book.Sheets['Categorización']['!cols']=[{wch:28},{wch:42}];
   let bytes=new Uint8Array(XLSX.write(category.book,{type:'array',bookType:'xlsx'}));const zipped=fflate.unzipSync(bytes);zipped['customXml/keep.xml']=fflate.strToU8('<keep>unaltered</keep>');bytes=fflate.zipSync(zipped);
   window.originalCategoryZip=fflate.unzipSync(bytes);
   window.memoryFiles={};
   window.bindFile=async(role,name,contents)=>{
    let data=new Uint8Array(contents);const memory={writes:0,version:0};
    memory.handle={name,queryPermission:async()=> 'granted',requestPermission:async()=> 'granted',getFile:async()=>new File([data],name,{lastModified:1700000000000+memory.version}),createWritable:async()=>{let staged;return {write:async value=>{staged=new Uint8Array(value);},close:async()=>{data=staged;memory.writes++;memory.version++;},abort:async()=>{}};}};
    memory.bytes=()=>data;memory.externalChange=()=>{data=new Uint8Array([...data,0]);memory.version++;};memoryFiles[role]=memory;
    await SharedData.register(role,await memory.handle.getFile(),role==='categories'?XLSX.read(data,{type:'array',cellNF:true}):undefined);SharedData.state.loaded[role].handle=memory.handle;
   };
   const file=new File([bytes],category.name);await OverviewPanel.importCategories(file);await bindFile('categories',category.name,bytes);
   OverviewPanel.capturePositions([{'ISIN':'ES0000000001','INSTRUMENT':'Fondo de prueba','ACCOUNT':'ACCT1','DIV INSTITUTION COUNTER VALUE':1000}],'Posis.xlsx');
   OverviewPanel.state.tab='categories';OverviewPanel.state.categoryView='rf';OverviewPanel.render();
  });


  await page.evaluate(()=>{OverviewPanel.capturePositions([{'ISIN':'ES0000000001','INSTRUMENT':'Fondo de prueba','ACCOUNT':'ACCT1','DIV INSTITUTION COUNTER VALUE':1000},{'ISIN':'ES0000000002','INSTRUMENT':'Fondo nuevo','ACCOUNT':'ACCT1','DIV INSTITUTION COUNTER VALUE':500}],'Posis.xlsx');OverviewPanel.state.tab='parameters';OverviewPanel.render();});
  if(process.env.V5_SCREENSHOT)await page.locator('#overviewPanel').screenshot({path:process.env.V5_SCREENSHOT});
  const form=id=>page.locator(`[data-pending-asset="${id}"]`),first=form('ES0000000001'),second=form('ES0000000002');
  await first.locator('[name=ter]').fill('0.45');
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();
  await page.waitForFunction(()=>memoryFiles.categories.writes===1&&!SharedData.state.busy);
  assert.equal(await page.evaluate(()=>XLSX.utils.sheet_to_json(XLSX.read(memoryFiles.categories.bytes(),{type:'array'}).Sheets['Fondos Santalucia']).find(row=>row.ISIN==='ES0000000001')['TER (%)']),.45);
  // Mixed metadata, including a new ISIN, writes together to newly created sheets.
  await second.locator('[name=type]').selectOption('RF');await second.locator('[name=generic]').fill('RF EUROPA');
  await second.locator('[name=duration]').fill('3.7');await second.locator('[name=ytm]').fill('4.25');await second.locator('[name=ter]').fill('0');
  assert.equal(await second.locator('[name=ticker]').count(),0);await second.locator('[name=eurExpo]').fill('100');await second.locator('[name=usdExpo]').fill('0');await second.locator('[name=otherExpo]').fill('0');
  await second.getByRole('button',{name:'Guardar activo',exact:true}).click();
  await page.waitForFunction(()=>memoryFiles.categories.writes===2&&!SharedData.state.busy);
  assert.equal(await second.count(),0);
  const saved=await page.evaluate(()=>{const book=XLSX.read(memoryFiles.categories.bytes(),{type:'array'}),row=sheet=>XLSX.utils.sheet_to_json(book.Sheets[sheet]).find(row=>row.ISIN==='ES0000000002'||row.Identificador==='ES0000000002');return {mapping:row('Categorización')['TIPO ACTIVO +'],ytm:row('Renta fija')['YTM (%)'],duration:row('Renta fija')['Duracion modificada (anos)'],preservedTicker:XLSX.utils.sheet_to_json(book.Sheets['Yahoo tickers'])[0]['Ticker Yahoo'],ter:row('Fondos Santalucia')['TER (%)']};});
  assert.deepEqual(saved,{mapping:'RF EUROPA',ytm:.0425,duration:3.7,preservedTicker:'OLD',ter:0});
  assert.match(await page.locator('[data-category-save-status]').innerText(),/Guardado completado.*celdas verificadas/);
  // No-op is explicit; it never reports a successful write.
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();assert.match(await page.locator('[data-category-save-status]').innerText(),/No hay cambios pendientes/);
  await first.locator('[name=ter]').fill('0.55');await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();await page.waitForFunction(()=>memoryFiles.categories.writes===3&&!SharedData.state.busy);
  // An invalid TER leaves the draft visible and never reports an old value as saved.
  await first.locator('[name=ter]').fill('-1');await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();assert.match(await page.locator('[data-category-save-status]').innerText(),/no pueden ser negativos/);assert.equal(await page.evaluate(()=>memoryFiles.categories.writes),3);
  await first.locator('[name=ter]').fill('0.60');await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();await page.waitForFunction(()=>memoryFiles.categories.writes===4&&!SharedData.state.busy);
  // Creation and repeat update of the cash links sheet through the same global save.
  await page.evaluate(()=>{OverviewPanel.state.balances=[{account:'CASH1',description:'Cliente sintético',currency:'EUR',amount:120}];OverviewPanel.render();});
  await page.locator('[data-balance-source="CASH1"]').selectOption('ACCT1');await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();await page.waitForFunction(()=>memoryFiles.categories.writes===5&&!SharedData.state.busy);
  assert.equal(await page.evaluate(()=>XLSX.utils.sheet_to_json(XLSX.read(memoryFiles.categories.bytes(),{type:'array'}).Sheets['Correspondencias efectivo'])[0]['Cuenta valores']),'ACCT1');
  // Navigating to another categorization section retains the draft; its Save is global too.
  await first.locator('[name=ter]').fill('0.65');await page.locator('[data-tab=categories]').click();
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();await page.waitForFunction(()=>memoryFiles.categories.writes===6&&!SharedData.state.busy);
  assert.equal(await page.evaluate(()=>XLSX.utils.sheet_to_json(XLSX.read(memoryFiles.categories.bytes(),{type:'array'}).Sheets['Fondos Santalucia']).find(row=>row.ISIN==='ES0000000001')['TER (%)']),.65);
  for(const mode of ['GDC','GICI']){
   await page.evaluate(async mode=>{
    const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Categoria','Subcategoria','Prudente'],['RF EUR','Bonos',75],['RV GLOBAL','Acciones',25]]),'Carteras Modelo');
    if(mode==='GDC')GdcModel.loadWorkbook(book,'GDC.xlsx');else{XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Tipo','Fecha'],['GICI','2026-12-03']]),'Tipo Modelo');GdcModel.switchMode('GICI');GdcModel.loadPriorWorkbook(book);}
    const model=GdcModel.state.models[0];for(const row of model.rows){row.currentPositions=[{isin:'ES0000000001',share:60},{isin:'ES0000000002',share:40}];row.proposedPositions=[{isin:'ES0000000003',share:30},{isin:'ES0000000004',share:70}];row.keepCurrent=false;}
    GdcModel.state.committeeDate='2026-12-18';GdcModel.state.fundNames={'ES0000000003':'Nombre del gestor'};GdcModel.state.views={'rf eur':{view:'OW',comment:'Racional del gestor'}};GdcModel.state.expected={TEST:{returnPct:4.5,riskPct:6}};GdcModel.state.rfMetrics={'F:ES0000000003':{duration:2.5,ytm:4.2}};
    const records=[3,4,6].map(n=>({isin:'ES000000000'+n,name:'Fondo sin indicador '+n,category:'Bonos',currency:'EUR',ter:NaN,score:NaN}));fundUniverseState={records,isinIndex:new Map(records.map(row=>[row.isin,row])),quartiles:buildFundQuartiles(records)};
    GdcModel.render();await bindFile(mode.toLowerCase(),mode+'.xlsx',new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx'})));
    SharedData.state.loaded[mode.toLowerCase()].source='directory-'+mode;
    SharedData.state.sources.set('directory-'+mode,{name:'BBDD de prueba',handle:{getFileHandle:async name=>{if(name!==mode+'.xlsx')throw Error('Destino equivocado');return memoryFiles[mode.toLowerCase()].handle;}}});
    SharedData.state.loaded[mode.toLowerCase()].handle={getFile:async()=>{throw new DOMException('Replaced by OneDrive','NotFoundError');}};
    switchSection('cartera');PortfolioWorkspace.scope='model';portfolioWorkflowRefresh();
   },mode);
   assert.equal(await page.locator('#gdcModels').isVisible(),false);assert.equal(await page.locator('#gdcPriorFile').locator('..').isVisible(),false);
   // Direct Update after leaving a current-position or weight editor must include that last edit.
   await page.locator('[data-gdc-current="0"]').fill('ES0000000001\nES0000000005');await page.locator('#gdcUpdateSource').click();
   await page.waitForFunction(role=>memoryFiles[role].writes===1&&!SharedData.state.busy,mode.toLowerCase());
   // Linking an identical workbook in a new folder must rebind the destination without reloading data.
   await page.evaluate(async mode=>{
    const role=mode.toLowerCase(),source='relinked-'+mode;
    await SharedData.scan(source,[await memoryFiles[role].handle.getFile()]);SharedData.state.sources.set(source,{name:'BBDD de origen actualizada',handle:{getFileHandle:async()=>memoryFiles[role].handle}});
    const original=GdcModel.loadPriorWorkbook;GdcModel.loadPriorWorkbook=()=>{throw Error('No debe recalcularse un archivo idéntico');};try{await SharedData.load();}finally{GdcModel.loadPriorWorkbook=original;}
   },mode);
   assert.equal(await page.evaluate(role=>SharedData.state.loaded[role].source,mode.toLowerCase()),'relinked-'+mode);
   await page.locator('[data-gdc-portfolio-weight="0"]').fill('72');await page.locator('#gdcUpdateSource').click();
   await page.waitForFunction(role=>memoryFiles[role].writes===2&&!SharedData.state.busy,mode.toLowerCase());
   await page.locator('[data-gdc-weight="0:0"]').fill('35');await page.locator('#gdcUpdateSource').click();
   await page.waitForFunction(role=>memoryFiles[role].writes===3&&!SharedData.state.busy,mode.toLowerCase());
   await page.locator('[data-gdc-select="0:0"]').evaluate(select=>select.add(new Option('Nuevo ISIN del gestor','ES0000000006')));
   await page.locator('[data-gdc-select="0:0"]').selectOption('ES0000000006');await page.locator('#gdcUpdateSource').click();
   await page.waitForFunction(role=>memoryFiles[role].writes===4&&!SharedData.state.busy,mode.toLowerCase());
   const before=await page.evaluate(()=>({models:JSON.parse(JSON.stringify(GdcModel.state.models)),names:GdcModel.state.fundNames,views:GdcModel.state.views,rf:GdcModel.state.rfMetrics,date:GdcModel.state.committeeDate}));
   const after=await page.evaluate(mode=>{const book=XLSX.read(memoryFiles[mode.toLowerCase()].bytes(),{type:'array',cellNF:true});if(mode==='GDC')GdcModel.loadWorkbook(book,'GDC.xlsx');else GdcModel.loadPriorWorkbook(book);return {models:JSON.parse(JSON.stringify(GdcModel.state.models)),names:GdcModel.state.fundNames,views:GdcModel.state.views,rf:GdcModel.state.rfMetrics,date:GdcModel.state.committeeDate};},mode);
   const relevant=models=>models.map(model=>({profile:model.profile,rows:model.rows.map(row=>({generic:row.generic,assetType:row.assetType,portfolioWeight:row.portfolioWeight,current:row.currentPositions,proposal:row.proposedPositions,keep:row.keepCurrent}))}));
   assert.deepEqual(relevant(after.models),relevant(before.models));assert.deepEqual(after.names,before.names);assert.deepEqual(after.rf,before.rf);assert.equal(after.date,before.date);assert.equal(after.views['rf eur'].comment,'Racional del gestor');
   assert.equal(await page.locator('#gdcSourceSaveStatus').getAttribute('data-save-state'),'success');
   await page.evaluate(()=>GdcModel.render());assert.match(await page.locator('#gdcSourceSaveStatus').innerText(),/Guardado con éxito/);
   // A locked workbook has a persistent warning and a retry is a genuine new save.
   await page.locator('[data-gdc-portfolio-weight="0"]').fill('73');
   await page.evaluate(role=>{const memory=memoryFiles[role];memory.originalWritable=memory.handle.createWritable;memory.handle.createWritable=async()=>{throw new DOMException('Locked','NoModificationAllowedError');};},mode.toLowerCase());
   await page.locator('#gdcUpdateSource').click();await page.waitForFunction(role=>SharedData.state.saveResults[role]?.status==='error',mode.toLowerCase());
   assert.match(await page.locator('#gdcSourceSaveStatus').innerText(),/bloqueado en Excel/);assert.equal(await page.locator('#gdcSourceSaveStatus').getAttribute('role'),'alert');
   assert.equal(await page.evaluate(role=>memoryFiles[role].writes,mode.toLowerCase()),4);
   await page.evaluate(role=>{memoryFiles[role].handle.createWritable=memoryFiles[role].originalWritable;},mode.toLowerCase());
   await page.locator('#gdcUpdateSource').click();await page.waitForFunction(role=>memoryFiles[role].writes===5&&SharedData.state.saveResults[role]?.status==='success',mode.toLowerCase());
   await page.evaluate(()=>{const original=WorkbookSourcePatch.patch;WorkbookSourcePatch.patch=(...args)=>{const result=original(...args);window.lastPatchEdits=result.edits;return result;};});
   await page.locator('#gdcUpdateSource').click();await page.waitForFunction(role=>['unchanged','success','error'].includes(SharedData.state.saveResults[role]?.status)&&!SharedData.state.busy,mode.toLowerCase());
   assert.equal(await page.evaluate(role=>SharedData.state.saveResults[role].status,mode.toLowerCase()),'unchanged',JSON.stringify(await page.evaluate(()=>window.lastPatchEdits)));
   assert.match(await page.locator('#gdcSourceSaveStatus').innerText(),/Sin cambios/);
   // Missing external TER/quality stays blank, not NaN, while a genuine invalid input has a direct fix.
   assert.equal(await page.evaluate(role=>{const book=XLSX.read(memoryFiles[role].bytes(),{type:'array'});return Object.values(book.Sheets.Prudente).filter(cell=>cell&&cell.t==='n'&&!Number.isFinite(cell.v)).length;},mode.toLowerCase()),0);
   await page.locator('[data-gdc-portfolio-weight="0"]').fill('101');await page.locator('#gdcUpdateSource').click();
   assert.match(await page.locator('#gdcSourceSaveStatus').innerText(),/Prudente/);assert.match(await page.locator('#gdcSourceSaveStatus').innerText(),/Peso de cartera RF EUR/);
   await page.getByRole('button',{name:'Ir al campo que debes corregir',exact:true}).click();assert.equal(await page.locator('[data-gdc-portfolio-weight="0"]').evaluate(el=>document.activeElement===el),true);
   await page.locator('[data-gdc-portfolio-weight="0"]').fill('73');await page.locator('#gdcUpdateSource').click();await page.waitForFunction(role=>SharedData.state.saveResults[role]?.status==='unchanged',mode.toLowerCase());
   const diagnostic=await page.evaluate(role=>{
    const bytes=memoryFiles[role].bytes(),original=XLSX.read(bytes,{type:'array',cellNF:true}),updated=GdcModel.exportExcel({returnWorkbook:true,includeHistory:false}),sheet=updated.Sheets.Prudente,grid=XLSX.utils.sheet_to_json(sheet,{header:1}),header=grid.findIndex(row=>row[0]==='Categoria GDC'),cell=XLSX.utils.encode_cell({r:header+1,c:5});sheet[cell]={t:'n',v:NaN};
    try{WorkbookSourcePatch.patch(bytes,original,updated,[{name:'Prudente',replaceRows:true}]);return null;}catch(error){return {message:error.message,details:error.details,cell};}
   },mode.toLowerCase());
   assert.equal(diagnostic.details.cell,diagnostic.cell);assert.equal(diagnostic.details.category,'RF EUR');assert.match(diagnostic.details.field,/Cartera/);assert.match(diagnostic.details.action,/Prudente/);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log('V5: unified pending saves, TER repeat saves, new sheets, validation and complete GDC/GICI edits round-trip verified; no network.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
