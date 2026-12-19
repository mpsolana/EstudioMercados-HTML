const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),outbound=[],errors=[];
  page.on('request',req=>{if(/^https?:/.test(req.url()))outbound.push(req.url());});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(pathToFileURL(path.resolve(__dirname,'../local.html')).href,{waitUntil:'load'});
  await page.waitForFunction(()=>window.APP_CONFIDENTIAL&&typeof SharedData!=='undefined'&&typeof OverviewPanel!=='undefined'&&window.XLSX&&window.Plotly);
  assert.equal(await page.locator('.top-nav-btn').first().getAttribute('id'),'section-btn-carga');
  assert.equal(await page.locator('#sharedDataPanel').isVisible(),false);
  assert.equal(await page.locator('#section-panel .overview-sources, #section-panel [data-valuation-date]').count(),0);
  await page.locator('#section-btn-carga').click();
  assert.ok(await page.locator('#section-carga.active #overviewData').isVisible());
  assert.equal(await page.locator('#overviewData .overview-sources > div').count(),4);
  const positionsChooser=page.waitForEvent('filechooser');
  await page.locator('#overviewData [data-open-positions]').click();
  assert.equal(await (await positionsChooser).element().getAttribute('id'),'aggregatePositionsFileInput');
  assert.ok(await page.locator('#section-carga.active #sharedDataPanel').isVisible());
  assert.ok(await page.locator('#section-carga.active #workspaceData').isVisible());
  assert.equal(await page.locator('#section-cartera [data-workspace-scope="data"]').count(),0);
  assert.equal(await page.locator('#section-carga #fundUniverseFileInput').count(),1);
  assert.equal(await page.locator('#section-carga #portfolioExcelInput').count(),1);
  await page.evaluate(async()=>{
   const file=(name,sheets)=>{const book=XLSX.utils.book_new();for(const [sheet,rows] of Object.entries(sheets))XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(rows),sheet);return new File([XLSX.write(book,{type:'array',bookType:'xlsx'})],name,{lastModified:1700000000000});};
   const header=Array(65).fill(null);header[2]='CUENTA (Inversis)';header[49]='PERFIL GESTION ID';
   const row=Array(65).fill(null);row[1]='Cliente sintético';row[2]='ACCT1';row[49]='EQUILIBRADO';row[55]='GDC';row[60]='TEST';
   await SharedData.scan('control',[file('Control.xlsx',{'Control DNI & TEST':[[],[],header,row]})]);
   await SharedData.scan('bbdd',[
    file('Posis.xlsx',{Sheet1:[['Código ISIN','Nombre del instrumento','Número de cuenta Inversis','Contravalor en EUR','Tipo de saldo','Tipo de producto'],['ES0000000001','Fondo sintético','ACCT1',1000,'CONTADO','Fondos de inversión'],['ES0000000002','Fondo bloqueado','ACCT1',500,'BLOCKED','Fondos de inversión'],['ES0000000003','Fondo inmovilizado','ACCT1',900,'Bloqueado','Fondos de inversión']]}),
    file('Saldos.xlsx',{Sheet1:[['Cuenta transaccional','Subcuenta','Saldo','Divisa'],['CASH1','SUB1','200,00','EUR']]})
   ]);
  });
  // Refresh re-renders candidates without replacing active financial data.
  await page.getByRole('button',{name:'Actualizar'}).click();
  await page.getByRole('button',{name:'Cargar selección'}).click();
  await page.waitForFunction(()=>SharedData.state.notice.startsWith('Carga completada'));
  assert.equal(await page.evaluate(()=>OverviewPanel.state.clients.length),1);
  assert.equal(await page.evaluate(()=>OverviewPanel.state.positions.length),1);
  assert.equal(await page.evaluate(()=>aggregatePositionsState.rows.length),1);
  assert.match(await page.locator('#aggregatePositionsStatus').textContent(),/2 filas bloqueadas/);
  assert.equal(await page.evaluate(()=>OverviewPanel.state.balances.length),1);
  assert.equal(await page.evaluate(()=>Object.keys(SharedData.state.loaded).length),3);
  assert.ok(await page.evaluate(()=>SharedData.state.batch.length>10));
  assert.match(await page.locator('#overviewData').innerText(),/Control\.xlsx/);
  const equalDates=await page.evaluate(()=>[OverviewPanel.state.positionsDate,OverviewPanel.state.balanceDate,new Date()].map(value=>value.toDateString()));
  assert.deepEqual(equalDates,[equalDates[2],equalDates[2],equalDates[2]]);
  const valuationDate=page.locator('#overviewData [data-valuation-date="positions"]');
  await valuationDate.fill('2026-11-30');
  await valuationDate.dispatchEvent('change');
  assert.equal(await page.evaluate(()=>OverviewPanel.state.positionsDateSource),'Introducida por el gestor');
  assert.equal(await page.evaluate(async()=>{try{await fetch('https://example.com/private');return false;}catch{return true;}}),true);
  assert.equal(await page.evaluate(()=>{try{new XMLHttpRequest().open('POST','https://example.com');return false;}catch{return true;}}),true);
  // Exercise actual manual file input, used when directory handles are unavailable.
  await page.evaluate(()=>{window.showDirectoryPicker=undefined;});
  const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Vincular BBDD',exact:true}).click();
  const input=await chooser;assert.equal(input.isMultiple(),true);
  const fs=require('node:fs'),folder=path.resolve(__dirname,'../test-results/shared-fallback');fs.mkdirSync(folder,{recursive:true});
  const bytes=await page.evaluate(()=>{const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['TRANSACTIONAL ACCOUNT','ACCOUNT','BALANCE','CURRENCY'],['CASH2','SUB2',100,'EUR']]),'Sheet1');return [...new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx'}))];});
  fs.writeFileSync(path.join(folder,'Balance.xlsx'),Buffer.from(bytes));
  fs.mkdirSync(path.join(folder,'nested'),{recursive:true});fs.writeFileSync(path.join(folder,'nested','ignored.xlsx'),'ignored');
  await input.setFiles(folder);
  await page.waitForFunction(()=>!SharedData.state.busy);
  assert.equal(await page.evaluate(()=>SharedData.state.candidates.filter(row=>row.source==='bbdd').length),1);
  // Directory API contract: read-only, no recursion, and reject a changed source
  // before applying any of the selected imports.
  await page.evaluate(()=>{
   let file=SharedData.state.candidates.find(row=>row.source==='bbdd').file;
   const original=file;window.sharedPickerOptions=null;
   window.showDirectoryPicker=async options=>{window.sharedPickerOptions=options;return {name:'BBDD de prueba',queryPermission:async()=> 'granted',async *entries(){yield [file.name,{kind:'file',getFile:async()=>file}];yield ['nested',{kind:'directory'}];},getFileHandle:async()=>({getFile:async()=>file})};};
   window.changeSharedSource=()=>{file=new File(['changed'],original.name);};
  });
  await page.getByRole('button',{name:'Vincular BBDD',exact:true}).click();
  await page.waitForFunction(()=>!SharedData.state.busy&&SharedData.state.sources.get('bbdd')?.handle);
  assert.equal(await page.evaluate(()=>window.sharedPickerOptions.mode),'read');
  await page.evaluate(()=>window.changeSharedSource());
  await page.getByRole('button',{name:'Cargar selección'}).click();
  await page.waitForFunction(()=>!SharedData.state.busy);
  assert.match(await page.evaluate(()=>SharedData.state.notice),/cambiado durante la revisión/);
  assert.equal(await page.evaluate(()=>OverviewPanel.state.balances[0].amount),200);
  // A parent/empty folder must not look like a successful discovery.
  await page.evaluate(()=>{window.showDirectoryPicker=async()=>({name:'Comités',queryPermission:async()=> 'granted',async *entries(){yield ['BBDD',{kind:'directory'}];}});});
  await page.getByRole('button',{name:'Vincular BBDD',exact:true}).click();
  await page.waitForFunction(()=>!SharedData.state.busy&&SharedData.state.sources.get('bbdd')?.name==='Comités');
  assert.match(await page.locator('#sharedDataPanel [role=status]').innerText(),/No se han encontrado Excel.*Comités\/BBDD/);
  // One unavailable OneDrive entry must not prevent discovering the readable files.
  await page.evaluate(()=>{
   const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['TRANSACTIONAL ACCOUNT','ACCOUNT','BALANCE','CURRENCY'],['CASH2','SUB2',100,'EUR']]),'Sheet1');
   const file=new File([XLSX.write(book,{type:'array',bookType:'xlsx'})],'Disponible.xlsx');
   window.showDirectoryPicker=async()=>({name:'BBDD',queryPermission:async()=> 'granted',async *entries(){
    yield ['No descargado.xlsx',{kind:'file',getFile:async()=>{throw new DOMException('File unavailable','NotReadableError');}}];
    yield [file.name,{kind:'file',getFile:async()=>{await new Promise(resolve=>setTimeout(resolve,150));return file;}}];
   }});
  });
  await page.getByRole('button',{name:'Vincular BBDD',exact:true}).click();
  await page.waitForFunction(()=>SharedData.state.busy);
  assert.match(await page.locator('#sharedDataPanel [role=status]').innerText(),/Buscando Excel|Accediendo|Revisando/);
  await page.waitForFunction(()=>!SharedData.state.busy);
  assert.match(await page.locator('#sharedDataPanel [role=status]').innerText(),/2 Excel encontrados · 1 reconocido · 1 no se pudieron leer/);
  assert.match(await page.locator('#sharedDataPanel details[open]').innerText(),/OneDrive/);
  assert.equal(await page.evaluate(()=>SharedData.state.candidates.filter(row=>row.role==='balances').length),1);
  assert.equal(await page.evaluate(()=>OverviewPanel.state.balances[0].amount),200);
  // Chromium uses AbortError for a cancelled picker or a disallowed directory.
  await page.evaluate(()=>{window.showDirectoryPicker=async()=>{throw new DOMException('Directory rejected','AbortError');};});
  await page.getByRole('button',{name:'Vincular BBDD',exact:true}).click();
  await page.waitForFunction(()=>SharedData.state.notice.includes('rechazado la ubicación'));
  const manualChooser=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Elegir carpeta de BBDD para lectura'}).click();
  await (await manualChooser).setFiles(folder);
  await page.waitForFunction(()=>!SharedData.state.busy&&SharedData.state.sources.get('bbdd')?.handle===null);
  await page.getByRole('button',{name:'Cargar selección'}).click();
  await page.waitForFunction(()=>!SharedData.state.busy&&OverviewPanel.state.balances[0]?.amount===100);
  await page.locator('#section-btn-panel').click();
  // Exercise the real calculation from file:// and the fallback if Workers are disabled.
  await page.getByRole('button',{name:'Planificación financiera',exact:true}).click();
  await page.locator('[data-plan-action="new-prospect"]').click();
  await page.evaluate(()=>{
   Object.assign([...FinancialPlanning.state.plans.values()].at(-1),{clientName:'Prospecto de prueba',age:50,investableAssets:400000,netLaborIncome:43000,netOtherIncome:0,netPension:20000,annualSpending:30000,returnPct:4,riskPct:9,retirementReturnPct:3,retirementRiskPct:6,assumptionMode:'manual'});
   const NativeWorker=window.Worker;
   window.Worker=class extends NativeWorker{
    constructor(url){super(url);window.planningWorkerUrl=url;this.addEventListener('message',event=>{window.planningWorkerPaths=event.data.result?.paths;});}
   };
   OverviewPanel.render();
  });
  await page.locator('[data-plan-action="calculate"]').click();
  await page.waitForFunction(()=>document.querySelector('#planningStatus')?.textContent.includes('Simulación completada'));
  assert.match(await page.evaluate(()=>window.planningWorkerUrl),/^blob:/);
  assert.equal(await page.evaluate(()=>window.planningWorkerPaths),10000);
  await page.waitForFunction(()=>document.querySelector('#planningChart')?.data?.length===3);
  const workerMedian=await page.locator('#planningChart').evaluate(node=>node.data[1].y);
  await page.evaluate(()=>{window.Worker=class{constructor(){throw new DOMException('Workers disabled','SecurityError');}};});
  await page.locator('[data-plan-action="calculate"]').click();
  await page.waitForFunction(()=>document.querySelector('#planningStatus')?.textContent.includes('Simulación completada')&&document.querySelector('#planningChart')?.data?.length===3);
  assert.deepEqual(await page.locator('#planningChart').evaluate(node=>node.data[1].y),workerMedian);
  // Same populated planning report in preview and PDF.
  await page.evaluate(()=>{
   const plan=[...FinancialPlanning.state.plans.values()].at(-1);
   Object.assign(plan,{
    age:60,retirementAge:65,horizonAge:70,asOf:'2026-12-11',
    investableAssets:100000,netLaborIncome:0,netPension:0,annualSpending:0,
    returnPct:0,riskPct:0,retirementReturnPct:0,retirementRiskPct:0,inflationPct:0,
    withdrawalTaxPct:20,taxBasis:50000,balanceNotes:'Nota patrimonial de prueba',
    goals:[
     {name:'Primer objetivo',type:'withdrawal',amount:45000,startYear:1,endYear:1,frequency:'once',indexed:false},
     {name:'Segundo objetivo',type:'withdrawal',amount:50000,startYear:1,endYear:1,frequency:'once',indexed:false}
    ]
   });
   const series=Array.from({length:37},(_,i)=>({date:new Date(Date.UTC(2022,i,28)),price:100+i}));
   loadedPortfolio={sourceLabel:'Maestro: cartera de prueba.xlsx',priceSource:'excel',entries:[{ticker:'ES0000000001',name:'Fondo de prueba',weight:1,assetClass:'RV'}],priceSeries:{ES0000000001:series},calculationSettings:{currency:'EUR',pricesInBase:true}};
   fundUniverseState={records:[
    {isin:'ES0000000001',name:'Fondo de prueba',category:'Categoría de prueba',ter:.4,score:4},
    {isin:'ES0000000002',name:'Peer 2',category:'Categoría de prueba',ter:.7,score:2.5},
    {isin:'ES0000000003',name:'Peer 3',category:'Categoría de prueba',ter:.8,score:3}
   ]};
   OverviewPanel.render();
  });
  assert.equal(await page.locator('[data-goal-field="endYear"]').count(),0);
  assert.equal(await page.locator('[data-plan-field="age"]').getAttribute('required'),'');
  assert.equal(await page.locator('[data-plan-field="liabilities"]').getAttribute('required'),null);
  await page.locator('[data-plan-source]').selectOption('maestro');
  assert.match(await page.locator('.planning-portfolio-source').innerText(),/cartera de prueba\.xlsx/);
  await page.evaluate(()=>{
   Object.assign([...FinancialPlanning.state.plans.values()].at(-1),{returnPct:0,riskPct:0,retirementReturnPct:0,retirementRiskPct:0,assumptionMode:'manual'});
   OverviewPanel.render();
  });
  await page.locator('[data-plan-action="calculate"]').click();
  await page.waitForFunction(()=>document.querySelector('#planningStatus')?.textContent.includes('Simulación completada'));
  await page.locator('[data-plan-action="preview"]').click();
  const report=page.frameLocator('#planningPreview iframe');
  await report.getByText('Primer agotamiento del patrimonio en el escenario central').waitFor();
  assert.match(await report.locator('body').innerText(),/2027 · año 1 del plan/);
  assert.match(await report.locator('body').innerText(),/No se cubre íntegramente/);
  assert.match(await report.locator('body').innerText(),/Nota patrimonial de prueba/);
  assert.doesNotMatch(await report.locator('body').innerText(),/Score técnico/);
  assert.equal(await report.locator('.planning-total td').first().evaluate(cell=>getComputedStyle(cell).backgroundColor),'rgb(27, 54, 93)');
  assert.ok(await report.locator('body').evaluate(body=>body.scrollWidth<=body.ownerDocument.documentElement.clientWidth));
  assert.ok(await report.getByAltText('Patrimonio invertible · distribución simulada').isVisible());
  assert.ok(await report.getByAltText('Calidad frente a TER de Fondo de prueba').isVisible());
  if(process.env.PLANNING_SCREENSHOT)await report.locator('body').screenshot({path:process.env.PLANNING_SCREENSHOT});
  const planningDownload=page.waitForEvent('download');
  await page.locator('[data-plan-action="pdf"]').click();
  const planningPdf=await planningDownload;
  assert.match(planningPdf.suggestedFilename(),/^Plan_financiero_.*\.pdf$/);
  assert.equal(await planningPdf.failure(),null);
  const download=page.waitForEvent('download');
  await page.evaluate(()=>ReportDesign.downloadPdf('<html><body><h1>Informe sintético</h1><table><tr><td>Prueba</td><td>100 EUR</td></tr></table></body></html>','prueba-local.pdf'));
  const pdf=await download;assert.match(pdf.suggestedFilename(),/\.pdf$/);
  await page.locator('#section-btn-carga').click();
  const dollarWorkbook=await page.evaluate(()=>{
   const book=XLSX.utils.book_new();
   XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['TRANSACTIONAL ACCOUNT','ACCOUNT','BALANCE','CURRENCY'],['CASH2','SUB2',120,'USD']]),'Sheet1');
   return [...new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx'}))];
  });
  await page.locator('#overviewData [data-import-balances]').setInputFiles({name:'Saldos USD.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(dollarWorkbook)});
  const fx=page.locator('#overviewData [data-fx="USD"]');
  await fx.fill('1.2');
  await fx.dispatchEvent('change');
  await page.locator('#overviewData [data-fx-source="USD"]').fill('Custodio');
  await page.locator('#overviewData [data-fx-source="USD"]').dispatchEvent('change');
  assert.equal(await page.evaluate(()=>OverviewPanel.state.fxRates.USD),1.2);
  const originalDay=await page.locator('[data-valuation-date="balances"]').inputValue();
  const valuation=page.locator('[data-valuation-date="balances"]');
  await valuation.fill('2025-01-14');await valuation.dispatchEvent('change');
  assert.equal(await page.locator('#overviewData [data-fx="USD"]').inputValue(),'');
  await valuation.fill(originalDay);await valuation.dispatchEvent('change');
  assert.equal(await page.locator('#overviewData [data-fx="USD"]').inputValue(),'1.2');
  await page.evaluate(async()=>{
   const book=XLSX.utils.book_new();
   XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['ISIN','Tipo Activo','TIPO ACTIVO +'],['ES0000000001','RENTA FIJA','RF']]),'Categorización');
   const name='Categorizacion de prueba.xlsx';
   let bytes=XLSX.write(book,{type:'array',bookType:'xlsx'});
   window.fxTestWrites=0;
   const handle={name,queryPermission:async()=> 'granted',getFile:async()=>new File([bytes],name),
     createWritable:async()=>{let staged;return {write:async data=>{staged=data;},close:async()=>{bytes=staged;fxTestWrites++;}};}};
   window.fxTestBook=()=>XLSX.read(bytes,{type:'array',cellNF:true});
   window.fxTestReplace=async replacement=>{
    bytes=XLSX.write(replacement,{type:'array',bookType:'xlsx'});
    await SharedData.register('categories',await handle.getFile(),replacement);
    SharedData.state.loaded.categories.handle=handle;
    OverviewPanel.loadCategoriesWorkbook(replacement,name);
   };
   await SharedData.register('categories',await handle.getFile(),book);
   SharedData.state.loaded.categories.handle=handle;
  });
  await page.getByRole('button',{name:'Guardar tipos de cambio',exact:true}).click();
  await page.waitForFunction(()=>window.fxTestWrites===1&&!SharedData.state.busy);
  const savedFx=await page.evaluate(()=>XLSX.utils.sheet_to_json(fxTestBook().Sheets['Tipos de cambio'],{header:1}));
  assert.deepEqual(savedFx,[['Fecha','Divisa','Unidades por EUR','Fuente'],[originalDay,'USD',1.2,'Custodio']]);
  await page.evaluate(()=>OverviewPanel.loadCategoriesWorkbook(fxTestBook(),'Categorizacion de prueba.xlsx'));
  assert.equal(await page.locator('#overviewData [data-fx="USD"]').inputValue(),'1.2');
  const serial=await page.evaluate(async day=>{
   const book=fxTestBook(),originalDate=Math.round((Date.parse(day)-Date.UTC(1899,11,30))/86400000);
   const sheet=XLSX.utils.aoa_to_sheet([['Fecha','Divisa','Unidades por EUR','Fuente'],[originalDate,'USD',1.2,'Custodio'],['2000-01-01','USD',1.1,'Histórico']]);
   sheet.A2.z='dd/mm/yyyy';book.Sheets['Tipos de cambio']=sheet;
   await fxTestReplace(book);
   return originalDate;
  },originalDay);
  await page.locator('#overviewData [data-fx="USD"]').fill('1.3');
  await page.locator('#overviewData [data-fx="USD"]').dispatchEvent('change');
  await page.getByRole('button',{name:'Guardar tipos de cambio',exact:true}).click();
  await page.waitForFunction(()=>window.fxTestWrites===2&&!SharedData.state.busy);
  const updatedFx=await page.evaluate(()=>XLSX.utils.sheet_to_json(fxTestBook().Sheets['Tipos de cambio'],{header:1}));
  assert.deepEqual(updatedFx.slice(1),[[serial,'USD',1.3,'Custodio'],['2000-01-01','USD',1.1,'Histórico']]);
  await page.getByRole('button',{name:'Retirar control de clientes'}).click();
  assert.equal(await page.evaluate(()=>OverviewPanel.state.clients.length),0);
  await page.evaluate(()=>{
   const position=(ISIN,amount,product)=>({ISIN,ACCOUNT:'Cuenta-25',INSTRUMENT:ISIN,'PRODUCT TYPE':product,'DIV INSTITUTION COUNTER VALUE':amount});
   OverviewPanel.capturePositions([position('ES0000000001',400,'Acción individual'),position('ES0000000002',500,'Bono directo'),position('ES0000000003',100,'Fondo de inversión')],'Posiciones 13122026.xlsx');
   OverviewPanel.state.categories=new Map([['ES0000000001',{isin:'ES0000000001',type:'RV',generic:'RV'}],['ES0000000002',{isin:'ES0000000002',type:'RF',generic:'RF'}]]);
   OverviewPanel.state.clients=[{account:'CUENTA25',name:'Cuenta de prueba',profile:'EQUILIBRADO'}];
   OverviewPanel.state.tab='summary';OverviewPanel.render();
  });
  assert.equal(await page.locator('#overviewData [data-valuation-date="positions"]').inputValue(),'2026-12-13');
  await page.locator('#section-btn-panel').click();
  await page.getByRole('button',{name:'Clasificar activos',exact:true}).click();
  assert.equal(await page.locator('[data-parameter-focus]').getAttribute('data-pending-asset'),'ES0000000003');
  assert.equal(await page.locator('[data-parameter-focus] [name="duration"],[data-parameter-focus] [name="ter"]').count(),0);
  await page.getByRole('button',{name:'Ver todas las parametrizaciones'}).click();
  assert.equal(await page.locator('[data-pending-asset="ES0000000001"] [name="duration"],[data-pending-asset="ES0000000002"] [name="ter"]').count(),0);
  await page.locator('[data-tab="clients"]').click();
  await page.getByRole('button',{name:'Clasificar ES0000000003',exact:true}).click();
  assert.equal(await page.locator('[data-parameter-focus]').getAttribute('data-pending-asset'),'ES0000000003');
  await page.locator('[data-tab="clients"]').click();
  await page.getByRole('button',{name:'Corregir efectivo',exact:true}).click();
  assert.match(await page.locator('[data-parameter-focus]').innerText(),/Cuenta de prueba/);
  await page.evaluate(()=>{OverviewPanel.state.categories.set('ES0000000003',{isin:'ES0000000003',type:'Otros',generic:'Otros'});});
  await page.locator('[data-tab="clients"]').click();
  assert.equal(await page.locator('.overview-band-labels span').count(),4);
  await page.locator('[data-rv-target]').fill('60');
  assert.match(await page.locator('[data-rv-result]').innerText(),/De RF a RV · 200,00/);
  await page.locator('[data-rv-target]').fill('95');
  assert.match(await page.locator('[data-rv-result]').innerText(),/RF insuficiente/);
  await page.locator('[data-rv-target]').fill('30');
  assert.match(await page.locator('[data-rv-result]').innerText(),/De RV a RF · 100,00/);
  await page.evaluate(()=>{
   const position=(ISIN,account,instrument,amount)=>({ISIN,ACCOUNT:account,INSTRUMENT:instrument,'DIV INSTITUTION COUNTER VALUE':amount,'TYPE OF ASSET':'DOMESTIC FUNDS','PRODUCT TYPE':'INVESTMENT FUNDS'});
   OverviewPanel.capturePositions([position('ES0000000001','GDC01','Fondo Santalucía prueba',8000),position('ES0000000002','GICI01','Fondo GICI prueba',5000)],'Posiciones informe.xlsx');
   const soon=new Date();soon.setDate(soon.getDate()+10);
   OverviewPanel.state.categories=new Map([['ES0000000001',{isin:'ES0000000001',type:'RV',generic:'RV global',eurExpo:1,usdExpo:0,otherExpo:0}],['ES0000000002',{isin:'ES0000000002',type:'RF',generic:'RF global'}]]);
   OverviewPanel.state.clients=[
    {account:'GDC01',name:'Cliente Sintético Uno',organization:'GDC',profile:'PRUDENTE',commission:0.0075,kycExpiry:new Date(2000,0,1),suitabilityExpiry:soon,documents:[{role:'Titular',present:true,expiry:new Date(2000,0,1)}]},
    {account:'GICI01',name:'Cliente Exclusivo GICI',organization:'GICI',profile:'PRUDENTE',documents:[]}
   ];
   OverviewPanel.state.balances=[];
   OverviewPanel.state.cashOverrides.set('GDC01',0);
   OverviewPanel.render();
  });
  await page.locator('[data-tab="summary"]').click();
  assert.equal(await page.locator('.overview-report-controls select').count(),0);
  const summaryDownload=page.waitForEvent('download',{timeout:90000});
  await page.locator('[data-overview-report]').click();
  const summaryPdf=await summaryDownload;
  assert.match(summaryPdf.suggestedFilename(),/^Informe_panel_\d{4}-\d{2}-\d{2}\.pdf$/);
  assert.equal(await summaryPdf.failure(),null);
  if(process.env.GP_OVERVIEW_PDF)await summaryPdf.saveAs(process.env.GP_OVERVIEW_PDF);
  await page.waitForFunction(()=>document.querySelector('#overview-report-status')?.textContent.includes('PDF descargado'));
  await page.locator('[data-tab="funds"]').click();
  await page.evaluate(()=>{
   const records=Array.from({length:406},(_,i)=>({ISIN:'ES'+String(i+1).padStart(10,'0'),INSTRUMENT:(i===405?'Excluido':'Seleccionado')+' '+i,ACCOUNT:'DEMO','DIV INSTITUTION COUNTER VALUE':1000+i,'PRODUCT TYPE':'Fondo'}));
   OverviewPanel.capturePositions(records,'Posiciones exportación.xlsx');
   OverviewPanel.state.categories=new Map(records.map(row=>[row.ISIN,{isin:row.ISIN,type:'RV',generic:'RV global',productType:'Fondo'}]));
   OverviewPanel.state.bloomberg={metrics:new Map([[records[0].ISIN,{price:22,week:0.03}]])};
   OverviewPanel.render();
  });
  assert.ok(await page.locator('#overviewPanel [data-bloomberg-table] th').count()>7);
  await page.locator('#overviewPanel [data-fund-type]').selectOption('RV');
  await page.locator('#overviewPanel [data-fund-product]').selectOption('Fondo');
  await page.locator('#overviewPanel [data-fund-category]').selectOption('RV global');
  await page.locator('#overviewPanel [data-search]').fill('Seleccionado');
  const fundDownload=page.waitForEvent('download');
  await page.getByRole('button',{name:'Descargar posiciones en Excel'}).click();
  const fundExcel=await fundDownload;
  assert.match(fundExcel.suggestedFilename(),/^Posiciones-fondos-.*\.xlsx$/);
  const fundBytes=require('node:fs').readFileSync(await fundExcel.path()).toString('base64');
  const fundGrid=await page.evaluate(base64=>{const wb=XLSX.read(base64,{type:'base64'});return XLSX.utils.sheet_to_json(wb.Sheets['Fondos y AUM'],{header:1});},fundBytes);
  assert.equal(fundGrid.length,407);
  assert.deepEqual(fundGrid[0],['ISIN','Fondo / activo','Categoría','Tipo','Producto','AUM en posiciones','Cuentas']);
  assert.equal(fundGrid[1][5],1404);
  assert.equal(fundGrid[405][5],1000);
  assert.equal(fundGrid.at(-1)[6],1);
  assert.deepEqual(outbound,[]);
  const blockedRequest=page.waitForEvent('requestfailed',{predicate:request=>request.url()==='https://example.com/csp-probe.png'});
  const violation=await page.evaluate(()=>new Promise(resolve=>{
   const image=document.createElement('img');
   document.addEventListener('securitypolicyviolation',event=>{image.remove();resolve(event.effectiveDirective);},{once:true});
   image.src='https://example.com/csp-probe.png';document.body.append(image);
  }));
  assert.equal(violation,'img-src');
  assert.match((await blockedRequest).failure().errorText,/^(?:csp|net::ERR_BLOCKED_BY_CSP)$/i);
  assert.deepEqual(outbound,['https://example.com/csp-probe.png']);
  assert.deepEqual(errors,[]);
  if(process.env.SHARED_SCREENSHOT)await page.screenshot({path:process.env.SHARED_SCREENSHOT});
  console.log('Local edition: imports, fallback picker, provenance and no outbound HTTP requests verified.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
