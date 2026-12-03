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

  const save=async(expected)=>{await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();await page.waitForFunction(n=>memoryFiles.categories.writes===n&&!SharedData.state.busy,expected);};
  // Direct click from an edited field, including a second real write to the same handle.
  for(const [index,value] of ['4.25','5.5'].entries()){
   await page.getByRole('spinbutton',{name:'Duración ES0000000001',exact:true}).fill(value);await save(index+1);
   assert.equal(await page.evaluate(()=>XLSX.read(memoryFiles.categories.bytes(),{type:'array'}).Sheets['Renta fija'].D2.v),Number(value));
  }
  await page.getByRole('button',{name:'Activos en cartera',exact:true}).click();
  for(const [index,value] of ['NEW.TEST','SECOND.TEST'].entries()){
   await page.getByRole('textbox',{name:'Ticker Yahoo de ES0000000001',exact:true}).fill(value);await save(index+3);
   assert.equal(await page.evaluate(()=>XLSX.read(memoryFiles.categories.bytes(),{type:'array'}).Sheets['Yahoo tickers'].C2.v),value);
  }
  // Position metadata appends missing classification rows while retaining inactive catalog records.
  await page.evaluate(()=>{
   OverviewPanel.state.categories.set('ES0000000009',{isin:'ES0000000009',instrument:'Activo fuera de cartera',generic:'RF EUROPA',type:'RF'});
   OverviewPanel.capturePositions([{'ISIN':'ES0000000001','INSTRUMENT':'Fondo de prueba','ACCOUNT':'ACCT1','DIV INSTITUTION COUNTER VALUE':1000},{'ISIN':'ES0000000002','INSTRUMENT':'Posicion nueva','ACCOUNT':'ACCT1','DIV INSTITUTION COUNTER VALUE':250}],'Posis.xlsx');
   OverviewPanel.state.tab='categories';OverviewPanel.state.categoryView='yahoo';OverviewPanel.render();
  });
  await page.getByRole('textbox',{name:'Ticker Yahoo de ES0000000002',exact:true}).fill('NEW2.TEST');await save(5);
  assert.equal(await page.evaluate(()=>XLSX.utils.sheet_to_json(XLSX.read(memoryFiles.categories.bytes(),{type:'array'}).Sheets['Categorización']).some(row=>row.ISIN==='ES0000000002')),true);
  await page.getByRole('button',{name:'Clasificación',exact:true}).click();
  assert.equal(await page.locator('[data-catalog-row]').count(),3);
  await page.locator('[data-catalog-search]').fill('fuera');assert.equal(await page.locator('[data-catalog-row]:visible').count(),1);
  await page.locator('[data-add-asset] [name=isin]').fill('ES0000000003');await page.locator('[data-add-asset] [name=instrument]').fill('Añadido manualmente');await page.getByRole('button',{name:'Añadir activo',exact:true}).click();
  await page.locator('.overview-map-form[data-isin="ES0000000003"] [name=generic]').fill('RF EUROPA');await page.locator('.overview-map-form[data-isin="ES0000000003"] [name=type]').selectOption('RF');await save(6);
  assert.equal(await page.evaluate(()=>XLSX.utils.sheet_to_json(XLSX.read(memoryFiles.categories.bytes(),{type:'array'}).Sheets['Categorización']).length),4);
  await page.evaluate(()=>{OverviewPanel.state.balances=[{account:'CASH1',description:'Peña Núñez',currency:'EUR',amount:125}];OverviewPanel.state.tab='parameters';OverviewPanel.render();});
  assert.equal(await page.locator('[data-import-balance-links],[data-export-balance-links]').count(),0);
  const cashFilter=page.locator('[data-balance-link]').first().locator('xpath=preceding-sibling::input');
  await cashFilter.fill('pena nunez');assert.equal(await page.locator('[data-balance-link] option[value=CASH1]').getAttribute('hidden'),null);
  await cashFilter.fill('inexistente');assert.notEqual(await page.locator('[data-balance-link] option[value=CASH1]').getAttribute('hidden'),null);
  await page.locator('[data-balance-source="CASH1"]').selectOption('ACCT1');await save(7);
  assert.deepEqual(await page.evaluate(()=>XLSX.utils.sheet_to_json(XLSX.read(memoryFiles.categories.bytes(),{type:'array'}).Sheets['Correspondencias efectivo'])),[{'Cuenta efectivo':'CASH1','Cuenta valores':'ACCT1'}]);
  await page.evaluate(()=>{const book=XLSX.read(memoryFiles.categories.bytes(),{type:'array'});OverviewPanel.state.balanceLinks={};OverviewPanel.loadCategoriesWorkbook(book,'Categorizacion.xlsx');});
  assert.equal(await page.evaluate(()=>OverviewPanel.state.balanceLinks.CASH1),'ACCT1');
  // Existing assignments remain editable and removing a link deletes its Excel row.
  await page.locator('[data-balance-source="CASH1"]').selectOption('');await save(8);
  assert.equal(await page.evaluate(()=>XLSX.utils.sheet_to_json(XLSX.read(memoryFiles.categories.bytes(),{type:'array'}).Sheets['Correspondencias efectivo']).length),0);
  // A real RV/RF model, direct Update after editing the band, then reopen the saved workbook.
  await page.evaluate(async()=>{
   const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Categoria','Subcategoria','Cartera estratégica Prudente'],['RF EUR','Bonos',75],['RV GLOBAL','Acciones',25]]),'Carteras Modelo');
   GdcModel.loadWorkbook(book,'GDC.xlsx');await bindFile('gdc','GDC.xlsx',new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx'})));
   switchSection('cartera');PortfolioWorkspace.scope='model';portfolioWorkflowRefresh();
  });
  for(const [index,target] of ['90','40.5'].entries()){
   await page.locator('#gdcBandNumber').fill(target);await page.locator('#gdcUpdateSource').click();
   await page.waitForFunction(n=>memoryFiles.gdc.writes===n&&!SharedData.state.busy,index+1);
   const band=await page.evaluate(()=>{const book=XLSX.read(memoryFiles.gdc.bytes(),{type:'array',cellNF:true});GdcModel.loadWorkbook(book,'GDC.xlsx');return ModelPortfolioCore.allocation(GdcModel.state.models[0]).bandPosition;});
   assert.ok(Math.abs(band-Number(target))<.04,`${target}: ${band}`);
  }
  assert.equal(await page.locator('#scoringDataStatus-gdc').getAttribute('data-loaded'),'true');
  await page.evaluate(async()=>{
   const bytes=memoryFiles.gdc.bytes(),book=XLSX.read(bytes,{type:'array'}),gici=XLSX.read(bytes,{type:'array'});
   gici.Sheets['GICI Estado']=gici.Sheets['GDC Estado'];delete gici.Sheets['GDC Estado'];gici.SheetNames=gici.SheetNames.map(name=>name==='GDC Estado'?'GICI Estado':name);gici.Sheets['Tipo Modelo'].A2.v='GICI';
   delete SharedData.state.loaded.gdc;delete SharedData.state.loaded.gici;
   await SharedData.scan('models',[new File([XLSX.write(book,{type:'array',bookType:'xlsx'})],'GDC.xlsx'),new File([XLSX.write(gici,{type:'array',bookType:'xlsx'})],'GICI.xlsx')]);
   await SharedData.load();
  });
  for(const role of ['gdc','gici']){assert.equal(await page.locator(`#scoringDataStatus-${role}`).getAttribute('data-loaded'),'true');assert.match(await page.locator(`#scoringDataStatus-${role}`).innerText(),/Cargado/);}
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log('V4 browser checks passed: repeated direct saves, catalog append, cash links and band persistence; no network.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
