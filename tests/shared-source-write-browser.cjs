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
  assert.equal(await page.getByRole('button',{name:'Guardar cambios',exact:true}).count(),1);
  await page.getByRole('spinbutton',{name:'Duración ES0000000001',exact:true}).fill('4.25');await page.getByRole('spinbutton',{name:'Duración ES0000000001',exact:true}).press('Tab');
  await page.getByRole('spinbutton',{name:'YTM ES0000000001',exact:true}).fill('4.1');await page.getByRole('spinbutton',{name:'YTM ES0000000001',exact:true}).press('Tab');
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();
  await page.waitForFunction(()=>memoryFiles.categories.writes===1&&!SharedData.state.busy);
  const saved=await page.evaluate(()=>{
   const zip=fflate.unzipSync(memoryFiles.categories.bytes()),book=XLSX.read(memoryFiles.categories.bytes(),{type:'array',cellNF:true});
   const equal=name=>fflate.strFromU8(originalCategoryZip[name])===fflate.strFromU8(zip[name]);
   return {duration:book.Sheets['Renta fija'].D2.v,ytm:book.Sheets['Renta fija'].E2.v,format:book.Sheets['Renta fija'].E2.z,styles:equal('xl/styles.xml'),notes:equal('xl/worksheets/sheet4.xml'),custom:equal('customXml/keep.xml'),other:book.Sheets['Categorización'].E2.v,formula:book.Sheets['Categorización'].F2.f};
  });
  assert.ok(Math.abs(saved.ytm-.041)<1e-12);delete saved.ytm;
  assert.deepEqual(saved,{duration:4.25,format:'0.00%',styles:true,notes:true,custom:true,other:'Conservar',formula:'1+1'});
  await page.getByRole('button',{name:'Activos en cartera',exact:true}).click();
  await page.getByRole('textbox',{name:'Ticker Yahoo de ES0000000001',exact:true}).fill('NEW.TEST');await page.getByRole('textbox',{name:'Ticker Yahoo de ES0000000001',exact:true}).press('Tab');
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();await page.waitForFunction(()=>memoryFiles.categories.writes===2&&!SharedData.state.busy);
  assert.deepEqual(await page.evaluate(()=>{const book=XLSX.read(memoryFiles.categories.bytes(),{type:'array'});return [book.Sheets['Yahoo tickers'].C2.v,book.Sheets['Yahoo tickers'].D2.v];}),['NEW.TEST','Conservar']);
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();
  await page.waitForFunction(()=>!SharedData.state.busy&&OverviewPanel.state.sourceSaveStatus?.includes('No hay cambios'));
  assert.equal(await page.evaluate(()=>memoryFiles.categories.writes),2);
  await page.getByRole('button',{name:'Clasificación',exact:true}).click();
  await page.locator('.overview-map-form [name=generic]').fill('RF GLOBAL');
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();await page.waitForFunction(()=>memoryFiles.categories.writes===3&&!SharedData.state.busy);
  assert.deepEqual(await page.evaluate(()=>{const book=XLSX.read(memoryFiles.categories.bytes(),{type:'array'});return [book.Sheets['Categorización'].D2.v,book.Sheets['Categorización'].E2.v,book.Sheets['Categorización'].F2.f];}),['RF GLOBAL','Conservar','1+1']);
  await page.locator('.overview-map-form [name=generic]').fill('');await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();
  assert.equal(await page.locator('.overview-map-form [name=generic]').inputValue(),'');assert.equal(await page.evaluate(()=>memoryFiles.categories.writes),3);
  await page.locator('.overview-map-form [name=generic]').fill('RF GLOBAL');
  // Concurrent changes reject the write without calling createWritable.
  await page.evaluate(()=>memoryFiles.categories.externalChange());await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();
  await page.waitForFunction(()=>!SharedData.state.busy&&OverviewPanel.state.sourceSaveStatus?.includes('ha cambiado'));
  assert.equal(await page.evaluate(()=>memoryFiles.categories.writes),3);
  // Same-version sources are skipped; a Control DNI update never touches other roles.
  await page.evaluate(async()=>{
   const header=Array(65).fill(null);header[2]='CUENTA (Inversis)';header[49]='PERFIL GESTION ID';const row=Array(65).fill(null);row[1]='Cliente de prueba';row[2]='ACCT1';row[49]='PRUDENTE';
   const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([[],[],header,row]),'Control DNI & TEST');
   const file=new File([XLSX.write(book,{type:'array',bookType:'xlsx'})],'Control DNI.xlsx');await SharedData.scan('control',[file]);
   window.loadCounts={categories:0,control:0};for(const [method,key] of [['importCategories','categories'],['importControl','control']]){const original=OverviewPanel[method];OverviewPanel[method]=async(...args)=>{loadCounts[key]++;return original(...args);};}
  });
  await page.getByRole('button',{name:'Actualizar',exact:true}).click();
  await page.getByRole('button',{name:'Cargar solo Control DNI',exact:true}).click();await page.waitForFunction(()=>!SharedData.state.busy&&SharedData.state.loaded.control);
  assert.deepEqual(await page.evaluate(()=>loadCounts),{categories:0,control:1});
  // Percentage formatting and fractional model weights retain their original units.
  const formatted=await page.evaluate(async()=>{
   const book=XLSX.utils.book_new();
   for(const [name,rows] of Object.entries({'Carteras Modelo':[['Categoria','Subcategoria','Cartera estratégica Prudente'],['RF EUR','Bonos',1]],'GDC Estado':[['Modelo','Categoria GDC','ISIN','Peso dentro categoria (%)','Peso categoria cartera (%)','Peso benchmark (%)','Fecha','Nombre fondo'],['Cartera estratégica Prudente','RF EUR','ES0000000001',1,1,1,'2026-01-01','Prueba']],'GDC RF':[['Tipo','Identificador','Nota adicional','Duracion modificada (anos)','YTM (%)'],['FONDO','ES0000000001','Conservar RF',3,.035]]}))XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(rows),name);
   book.Sheets['Carteras Modelo'].C2.z='0.00%';for(const address of ['D2','E2','F2'])book.Sheets['GDC Estado'][address].z='0.00%';book.Sheets['GDC RF'].E2.z='0.00%';
   const bytes=new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx'}));GdcModel.loadWorkbook(book,'Porcentajes.xlsx');await bindFile('gdc','Porcentajes.xlsx',bytes);GdcModel.setRfMetric('F:ES0000000001','ytm',4.1);await SharedData.saveModel();
   const saved=XLSX.read(memoryFiles.gdc.bytes(),{type:'array',cellNF:true});GdcModel.loadWorkbook(saved,'Porcentajes.xlsx');
   return {weight:saved.Sheets['Carteras Modelo'].C2.v,format:saved.Sheets['Carteras Modelo'].C2.z,ytm:saved.Sheets['GDC RF'].E2.v,note:saved.Sheets['GDC RF'].C2.v,displayYtm:GdcModel.state.rfMetrics['F:ES0000000001'].ytm,modelWeight:GdcModel.state.models[0].rows[0].weight};
  });
  assert.equal(formatted.weight,1);assert.equal(formatted.format,'0.00%');assert.equal(formatted.note,'Conservar RF');assert.equal(formatted.modelWeight,100);assert.ok(Math.abs(formatted.ytm-.041)<1e-12&&Math.abs(formatted.displayYtm-4.1)<1e-10);
  // Appending a keyed row expands Excel table/filter ranges without altering its style.
  const table=await page.evaluate(()=>{
   const zip={...originalCategoryZip},ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rns='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
   const doc=new DOMParser().parseFromString(fflate.strFromU8(zip['xl/worksheets/sheet1.xml']),'application/xml'),data=doc.getElementsByTagNameNS('*','sheetData')[0],filter=doc.createElementNS(ns,'autoFilter');filter.setAttribute('ref','A1:F2');doc.documentElement.insertBefore(filter,data.nextSibling);
   const parts=doc.createElementNS(ns,'tableParts'),part=doc.createElementNS(ns,'tablePart');parts.setAttribute('count','1');part.setAttributeNS(rns,'r:id','rIdTable');parts.append(part);doc.documentElement.append(parts);zip['xl/worksheets/sheet1.xml']=fflate.strToU8(new XMLSerializer().serializeToString(doc));
   zip['xl/worksheets/_rels/sheet1.xml.rels']=fflate.strToU8(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdTable" Type="${rns}/table" Target="../tables/table1.xml"/></Relationships>`);
   zip['xl/tables/table1.xml']=fflate.strToU8(`<table xmlns="${ns}" id="1" name="Classification" displayName="Classification" ref="A1:F2"><autoFilter ref="A1:F2"/><tableColumns count="6">${['ISIN','INSTRUMENTO','Tipo Activo','TIPO ACTIVO +','Campo propio','eur+usd'].map((name,index)=>`<tableColumn id="${index+1}" name="${name}"/>`).join('')}</tableColumns><tableStyleInfo name="TableStyleMedium2" showRowStripes="1"/></table>`);
   const types=new DOMParser().parseFromString(fflate.strFromU8(zip['[Content_Types].xml']),'application/xml'),override=types.createElementNS(types.documentElement.namespaceURI,'Override');override.setAttribute('PartName','/xl/tables/table1.xml');override.setAttribute('ContentType','application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml');types.documentElement.append(override);zip['[Content_Types].xml']=fflate.strToU8(new XMLSerializer().serializeToString(types));
   const bytes=fflate.zipSync(zip),original=XLSX.read(bytes,{type:'array',cellNF:true}),updated=XLSX.utils.book_new(),rows=XLSX.utils.sheet_to_json(original.Sheets['Categorización'],{header:1});rows.push(['ES0000000002','Nuevo','RENTA FIJA','RF EUROPA','',1]);XLSX.utils.book_append_sheet(updated,XLSX.utils.aoa_to_sheet(rows),'Categorización');
   const result=WorkbookSourcePatch.patch(bytes,original,updated,[{name:'Categorización',keys:['ISIN']}]),out=fflate.unzipSync(result.bytes),saved=XLSX.read(result.bytes,{type:'array'}),table=new DOMParser().parseFromString(fflate.strFromU8(out['xl/tables/table1.xml']),'application/xml');
   return {ref:table.documentElement.getAttribute('ref'),filter:saved.Sheets['Categorización']['!autofilter'].ref,style:table.getElementsByTagNameNS('*','tableStyleInfo')[0].getAttribute('name'),newId:saved.Sheets['Categorización'].A3.v};
  });
  assert.deepEqual(table,{ref:'A1:F3',filter:'A1:F3',style:'TableStyleMedium2',newId:'ES0000000002'});
  await page.getByRole('button',{name:'Cargar solo Control DNI',exact:true}).click();assert.deepEqual(await page.evaluate(()=>loadCounts),{categories:0,control:1});
  // Monthly update retains the original history sheets and private material.
  await page.evaluate(async()=>{
   const book=XLSX.utils.book_new();for(const [name,rows] of Object.entries({'Carteras Modelo':[['Categoria','Subcategoria','Cartera estratégica Prudente'],['RF EUR','Bonos',100]],'GDC Estado':[['Modelo','Categoria GDC','ISIN','Peso dentro categoria (%)','Peso categoria cartera (%)','Peso benchmark (%)','Fecha','Nombre fondo'],['Cartera estratégica Prudente','RF EUR','ES0000000001',100,100,100,'2026-01-01','Fondo de prueba']],'prices':[['date','ES0000000001'],['2026-01-01',100],['2026-02-01',101]],'Privado':[['No modificar'],[99]]}))XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(rows),name);
   const bytes=new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx'}));window.modelZip=fflate.unzipSync(bytes);GdcModel.loadWorkbook(book,'GDC.xlsx');await bindFile('gdc','GDC.xlsx',bytes);GdcModel.state.models[0].rows[0].portfolioWeight=100;
   await SharedData.saveModel();
  });
  assert.equal(await page.evaluate(()=>memoryFiles.gdc.writes),1);
  const model=await page.evaluate(()=>{const bytes=memoryFiles.gdc.bytes(),zip=fflate.unzipSync(bytes),book=XLSX.read(bytes,{type:'array'});return {history:fflate.strFromU8(zip['xl/worksheets/sheet3.xml'])===fflate.strFromU8(modelZip['xl/worksheets/sheet3.xml']),private:book.Sheets.Privado.A2.v,summary:book.Sheets.Resumen.B2.v,state:book.SheetNames.includes('Asignacion')};});
  assert.deepEqual(model,{history:true,private:99,summary:await page.evaluate(()=>GdcModel.state.committeeDate),state:true});
  // A second source update must not repeat writes for an identical model.
  await page.evaluate(()=>SharedData.saveModel());assert.equal(await page.evaluate(()=>memoryFiles.gdc.writes),1);
  // GICI updates its own registered file, not the GDC source.
  await page.evaluate(async()=>{
   const book=XLSX.read(memoryFiles.gdc.bytes(),{type:'array',cellNF:true});
   book.Sheets['GICI Estado']=book.Sheets['GDC Estado'];delete book.Sheets['GDC Estado'];book.SheetNames=book.SheetNames.map(name=>name==='GDC Estado'?'GICI Estado':name);book.Sheets['Tipo Modelo'].A2={t:'s',v:'GICI'};
   const bytes=new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx'}));GdcModel.switchMode('GICI');GdcModel.loadPriorWorkbook(book);await bindFile('gici','GICI.xlsx',bytes);GdcModel.state.committeeDate='2026-12-03';await SharedData.saveModel();
  });
  assert.equal(await page.evaluate(()=>memoryFiles.gdc.writes),1);assert.equal(await page.evaluate(()=>memoryFiles.gici.writes),1);
  assert.equal(await page.evaluate(()=>XLSX.read(memoryFiles.gici.bytes(),{type:'array'}).Sheets['Tipo Modelo'].A2.v),'GICI');
  // Reloading just a changed committee preserves active canonical RF parameters
  // and the selected mode without re-importing the unchanged client file.
  await page.evaluate(async()=>{
   GdcModel.setRfMetric('F:ES0000000001','ytm',7.25);
   const book=XLSX.read(memoryFiles.gdc.bytes(),{type:'array',cellNF:true});book.Sheets['GDC RF'].D2={t:'n',v:1.1};
   await SharedData.scan('bbdd',[new File([XLSX.write(book,{type:'array',bookType:'xlsx'})],'GDC.xlsx')]);
  });
  await page.getByRole('button',{name:'Actualizar',exact:true}).click();await page.getByRole('button',{name:'Cargar selección',exact:true}).click();
  await page.waitForFunction(()=>!SharedData.state.busy&&SharedData.state.notice.startsWith('Carga completada'));
  assert.equal(await page.evaluate(()=>GdcModel.state.rfMetrics['F:ES0000000001'].ytm),7.25);
  assert.equal(await page.evaluate(()=>GdcModel.state.mode),'GICI');
  assert.deepEqual(await page.evaluate(()=>loadCounts),{categories:0,control:1});
  // Parent progress maps a child's 90% to its assigned interval, not 90% overall.
  await page.evaluate(async()=>{window.progressSeen={};await PortfolioLoading.run(async()=>{await PortfolioLoading.withRange(40,60,async()=>{await PortfolioLoading.phase(90,'Validando fila de prueba');progressSeen.percent=document.querySelector('dialog[open] progress').value;progressSeen.label=document.querySelector('dialog[open] p').textContent;await new Promise(resolve=>setTimeout(resolve,1100));progressSeen.elapsed=document.querySelector('[data-loading-elapsed]').textContent;});});});
  assert.equal(await page.evaluate(()=>progressSeen.percent),58);assert.equal(await page.evaluate(()=>progressSeen.label),'Validando fila de prueba');assert.match(await page.evaluate(()=>progressSeen.elapsed),/[1-9]\d* s/);
  const units=await page.evaluate(async()=>{
   const results=[];
   for(const [name,values,format] of [['percent',[.8,.2,0],'0.00%'],['fraction',[.8,.2,0],'General'],['points',[80,20,0],'General'],['literal',[80,20,0],'0.00"%"'],['partial',[.008,null,null],'0.00%'],['mixed',[.8,20,0],'General']]){
    const book=XLSX.utils.book_new(),sheet=XLSX.utils.aoa_to_sheet([['ISIN','INSTRUMENTO','Tipo Activo','TIPO ACTIVO +','EUR EXPO','USD EXPO','OTROS EXPO','eur+usd'],['ES0000000001','Prueba','RENTA FIJA','RF EUROPA',...values,values.reduce((sum,value)=>sum+(value||0),0)]]);
    for(const address of ['E2','F2','G2','H2'])if(sheet[address])sheet[address].z=format;XLSX.utils.book_append_sheet(book,sheet,'Categorización');
    if(name==='mixed'){sheet.E2.z='0.00%';sheet.H2.v=1;}
    const bytes=new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx'}));await OverviewPanel.importCategories(new File([bytes],name+'.xlsx'));await bindFile('categories',name+'.xlsx',bytes);OverviewPanel.state.categories.get('ES0000000001').generic='RF GLOBAL';await SharedData.saveCategoryView('mapping');
    const saved=XLSX.read(memoryFiles.categories.bytes(),{type:'array',cellNF:true}).Sheets['Categorización'];results.push({name,original:saved.E2.v,format:saved.E2.z,missing:saved.F2?.v??null});
    if(name!=='partial'){
     Object.assign(OverviewPanel.state.categories.get('ES0000000001'),name==='fraction'?{eurExpo:70,usdExpo:30,otherExpo:0}:{eurExpo:.7,usdExpo:.3,otherExpo:0});await SharedData.saveCategoryView('mapping');
     const parsed=XLSX.read(memoryFiles.categories.bytes(),{type:'array'}).Sheets['Categorización'];results.at(-1).edited=parsed.E2.v;if(name==='mixed')Object.assign(results.at(-1),{usd:parsed.F2.v,sum:parsed.H2.v});
    }
   }return results;
  });
  for(const row of units){assert.ok(Math.abs(row.original-(row.name==='partial'?.008:['percent','fraction','mixed'].includes(row.name)?.8:80))<1e-12);if(row.name!=='partial')assert.ok(Math.abs(row.edited-(['percent','fraction','mixed'].includes(row.name)?.7:70))<1e-12);else assert.equal(row.missing,null);if(row.name==='mixed'){assert.equal(row.usd,30);assert.equal(row.sum,1);}}
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log('Source saves preserve formatting and unrelated OOXML; percent units, conflict rejection, independent DNI, RF priority, GDC/GICI updates and progress verified.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
