const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'gp-bloomberg-'));
 const real=process.env.GP_BLOOMBERG_FILE;
 const file=path.join(directory,real?path.basename(real):'Bloomberg de prueba.xlsx');
 try{
  const page=await browser.newPage(),errors=[],outbound=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url()))outbound.push(request.url());});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../local-release/local.html')).href,{waitUntil:'load'});
  const sample=await page.evaluate(()=>{
   const book=XLSX.utils.book_new();
   const input=XLSX.utils.aoa_to_sheet([[],[],['ISIN'],['ES0000000001'],['ES0000000003']]);
   input.B4={t:'s',v:'cached',f:'"cached"'};input.A12={t:'s',v:'Notas'};input['!ref']='A1:B12';
   XLSX.utils.book_append_sheet(book,input,'posis');
   XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([[],[],['ISIN','BBG Ticker','%1W','%1M','%3M','%YTD','2025 (%)','%RDAD 12M',null,null,null,null,null,null,'Precio'],['ES0000000001','',.012,-.02,0,.03,.04,.05,null,null,null,null,null,null,123.45]]),'posis valores');
   return [...new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx'}))];
  });
  if(real)await fs.copyFile(real,file);else await fs.writeFile(file,Buffer.from(sample));
  await page.exposeFunction('readBloombergCopy',async()=>fs.readFile(file,'base64'));
  await page.exposeFunction('writeBloombergCopy',async data=>fs.writeFile(file,Buffer.from(data,'base64')));
  await page.evaluate(name=>{
   window.bloombergPickerCount=0;window.bloombergWrites=0;window.bloombergPermissions=0;
   const handle={name,queryPermission:async()=>window.bloombergPermissions?'granted':'prompt',
    requestPermission:async()=>{window.bloombergPermissions++;return 'granted';},
    getFile:async()=>new File([Uint8Array.fromBase64(await readBloombergCopy())],name),
    createWritable:async()=>{let staged;return {write:async data=>{staged=data.toBase64();},close:async()=>{await writeBloombergCopy(staged);window.bloombergWrites++;}};}
   };
   window.showOpenFilePicker=async()=>{window.bloombergPickerCount++;return [handle];};
   const sample=(name,sheet,rows)=>{
    const book=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(rows),sheet);
    return {kind:'file',getFile:async()=>new File([XLSX.write(book,{type:'array',bookType:'xlsx'})],name)};
   };
   const header=Array(65).fill(null),row=Array(65).fill(null);
   header[2]='CUENTA (Inversis)';header[49]='PERFIL GESTION ID';row[1]='Cliente de prueba';row[2]='BLOOMBERG-TEST';row[49]='PRUDENTE';
   const control=sample('Control GDC DNI.xlsx','Control DNI & TEST',[[],[],header,row]);
   const balance=sample('Saldos.xlsx','Sheet1',[['TRANSACTIONAL ACCOUNT','ACCOUNT','BALANCE','CURRENCY'],['CASH1','SUB1',20,'EUR']]);
   const ignored={kind:'file',getFile:async()=>{window.unrelatedReads++;throw Error('Archivo ajeno');}};
   const folder=(name,entries)=>({kind:'directory',name,queryPermission:async()=> 'granted',
    getDirectoryHandle:async key=>{const entry=entries[key];if(entry?.kind==='directory')return entry;throw new DOMException('No existe','NotFoundError');},
    getFileHandle:async key=>{const entry=entries[key];if(entry?.kind==='file')return entry;throw new DOMException('No existe','NotFoundError');},
    async *entries(){yield* Object.entries(entries);}
   });
   window.unrelatedReads=0;window.bbddPickerCount=0;
   window.showDirectoryPicker=async options=>{
    if(options.mode!=='read')throw Error('La vinculación debe solicitar lectura');
    window.bbddPickerCount++;
    return folder('SL_SLAM_DPTO_GDC - General',{
     'Comités':folder('Comités',{'BBDD':folder('BBDD',{'Saldos.xlsx':balance})}),
     'Dia Dia GDC & Gestión Pasiva':folder('Dia Dia GDC & Gestión Pasiva',{'Dia Dia':folder('Dia Dia',{'Control GDC DNI.xlsx':control,'Otro archivo.xlsx':ignored})}),
     'Cuadro de Mando BI':folder('Cuadro de Mando BI',{[name]:{...handle,kind:'file'},'Otro archivo.xlsx':ignored}),
     'Otros':folder('Otros',{'Control DNI histórico.xlsx':ignored})
    });
   };
  },process.env.GP_UNIFIED_BBDD?'Traspaso Bloomberg.xlsx':path.basename(file));
  await page.locator('#section-btn-carga').click();
  if(process.env.GP_UNIFIED_BBDD)await page.getByRole('button',{name:'Vincular BBDD',exact:true}).click();
  else await page.getByRole('button',{name:'Elegir Excel Bloomberg'}).click();
  await page.waitForFunction(()=>!SharedData.state.busy&&SharedData.state.selection.bloomberg);
  await page.getByRole('button',{name:'Cargar selección'}).click();
  await page.waitForFunction(()=>!SharedData.state.busy&&OverviewPanel.state.bloomberg);
  if(process.env.GP_UNIFIED_BBDD){
   assert.deepEqual(await page.evaluate(()=>[SharedData.state.loaded.bloomberg.path,SharedData.state.loaded.control.path,OverviewPanel.state.clients.length,OverviewPanel.state.balances.length,unrelatedReads,bbddPickerCount]),[['Cuadro de Mando BI'],['Dia Dia GDC & Gestión Pasiva','Dia Dia'],1,1,0,1]);
   await page.getByRole('button',{name:'Actualizar',exact:true}).click();
   await page.waitForFunction(()=>!SharedData.state.busy&&SharedData.state.notice.startsWith('Revisión completada'));
   assert.equal(await page.evaluate(()=>unrelatedReads),0);
  }
  const setup=await page.evaluate(async useReal=>{
   const source=OverviewPanel.state.bloomberg;
   const known=[...source.metrics].find(([,metrics])=>BloombergPositions.fields.every(([key])=>Number.isFinite(metrics[key])))?.[0];
   const missing=['ZZ0000000009','ZZ0000000008'];
   const position=(ISIN,INSTRUMENT)=>({ISIN,INSTRUMENT,ACCOUNT:'BLOOMBERG-TEST','DIV INSTITUTION COUNTER VALUE':1000});
   OverviewPanel.capturePositions([position(known,'Activo con métricas'),...missing.map(isin=>position(isin,'Activo pendiente')),...(useReal?[]:[position('ES0000000003','Activo en cola')])],'Posiciones de prueba.xlsx');
   const item=SharedData.state.candidates.find(item=>item.role==='bloomberg');
   const original=new Uint8Array(await item.file.arrayBuffer());
   const book=XLSX.read(original,{type:'array'});
   const expected=BloombergPositions.additions(book,missing).cells.map(cell=>cell.address);
   window.testBloomberg={original,expected,missing};
   OverviewPanel.render();
   return {known,year:source.priorYear,metricCount:source.metrics.size};
  },!!real);
  assert.ok(setup.known);
  await page.locator('#section-btn-panel').click();
  await page.getByRole('button',{name:'Clientes',exact:true}).click();
  assert.equal(await page.locator('[data-bloomberg-table] thead th').count(),13);
  assert.match(await page.locator('[data-bloomberg-table] thead').innerText(),/Precio BBG/);
  if(!real)assert.match(await page.locator('[data-bloomberg-table] tr').filter({hasText:setup.known}).innerText(),/1\.20%.*-2\.00%.*0\.00%.*123,45/s);
  await page.getByRole('button',{name:'Fondos y AUM',exact:true}).click();
  assert.equal(await page.locator('[data-bloomberg-table] thead th').count(),14);
  if(!real)assert.deepEqual(await page.locator('[data-bloomberg-table] tfoot td').allTextContents(),['100.00%1/1','0.00%0/1','0.00%0/1','100.00%1/1','100.00%1/1','100.00%1/1','—']);
  await page.getByRole('button',{name:'Categorización',exact:true}).click();
  assert.match(await page.locator('[data-bloomberg-status]').locator('..').innerText(),/2 por añadir/);
  await page.getByRole('button',{name:'Parametrización',exact:true}).click();
  await page.getByRole('button',{name:'Añadir ISIN seleccionados al Excel Bloomberg'}).click();
  await page.waitForFunction(()=>document.querySelector('[data-bloomberg-status]')?.textContent.includes('2 ISIN añadidos'));
  const saved=await page.evaluate(async()=>{
   const {original,expected,missing}=testBloomberg;
   const bytes=Uint8Array.fromBase64(await readBloombergCopy());
   const before=fflate.unzipSync(original),after=fflate.unzipSync(bytes);
   const changed=Object.keys(before).filter(key=>before[key].length!==after[key]?.length||before[key].some((byte,index)=>byte!==after[key]?.[index]));
   const book=XLSX.read(bytes,{type:'array'});
   return {changed,expected,writes:bloombergWrites,pickers:bloombergPickerCount,permissions:bloombergPermissions,values:expected.map(address=>book.Sheets.posis[address].v),missing,queued:missing.every(isin=>OverviewPanel.state.bloomberg.queued.has(isin)),repeat:BloombergPositions.additions(book,missing).cells.length};
  });
  assert.equal(saved.pickers,process.env.GP_UNIFIED_BBDD?0:1);assert.equal(saved.permissions,1);
  assert.match(await page.locator('[data-bloomberg-status]').innerText(),new RegExp('posis!'+saved.expected.join(':')));
  assert.equal(saved.writes,1);assert.deepEqual(saved.values.sort(),saved.missing.sort());assert.equal(saved.queued,true);assert.equal(saved.repeat,0);
  assert.equal(saved.changed.length,1);assert.match(saved.changed[0],/^xl\/worksheets\/sheet\d+\.xml$/);
  if(!real)assert.deepEqual(saved.expected,['A6','A7']);
  assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
  console.log(`Bloomberg ${real?'workbook real':'fixture'}: ${setup.metricCount} ISIN, año ${setup.year}, escritura solo en posis!${saved.expected.join(':')}, sin red.`);
 }finally{await browser.close();await fs.rm(file,{force:true});await fs.rmdir(directory);}
})().catch(error=>{console.error(error);process.exitCode=1;});
