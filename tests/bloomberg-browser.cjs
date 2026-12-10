const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const page=await browser.newPage(),errors=[],outbound=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url()))outbound.push(request.url());});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../local-release/local.html')).href,{waitUntil:'load'});
  const real=process.env.GP_BLOOMBERG_FILE;
  const sample=await page.evaluate(()=>{
   const book=XLSX.utils.book_new();
   const input=XLSX.utils.aoa_to_sheet([[],[],['ISIN'],['ES0000000001'],['ES0000000003']]);
   input.B4={t:'s',v:'cached',f:'"cached"'};input.A12={t:'s',v:'Notas'};input['!ref']='A1:B12';
   XLSX.utils.book_append_sheet(book,input,'posis');
   XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([[],[],['ISIN','BBG Ticker','%1W','%1M','%3M','%YTD','2025 (%)','%RDAD 12M',null,null,null,null,null,null,'Precio'],['ES0000000001','',.012,-.02,0,.03,.04,.05,null,null,null,null,null,null,123.45]]),'posis valores');
   return [...new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx'}))];
  });
  const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Elegir Excel Bloomberg'}).click();
  await (await chooser).setFiles(real||{name:'Bloomberg de prueba.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(sample)});
  await page.waitForFunction(()=>!SharedData.state.busy&&SharedData.state.selection.bloomberg);
  await page.getByRole('button',{name:'Cargar selección'}).click();
  await page.waitForFunction(()=>!SharedData.state.busy&&OverviewPanel.state.bloomberg);
  const setup=await page.evaluate(async useReal=>{
   const source=OverviewPanel.state.bloomberg;
   const known=[...source.metrics].find(([,metrics])=>BloombergPositions.fields.every(([key])=>Number.isFinite(metrics[key])))?.[0];
   const missing='ZZ0000000009';
   const position=(ISIN,INSTRUMENT)=>({ISIN,INSTRUMENT,ACCOUNT:'BLOOMBERG-TEST','DIV INSTITUTION COUNTER VALUE':1000});
   OverviewPanel.capturePositions([position(known,'Activo con métricas'),position(missing,'Activo pendiente'),...(useReal?[]:[position('ES0000000003','Activo en cola')])],'Posiciones de prueba.xlsx');
   const item=SharedData.state.candidates.find(item=>item.role==='bloomberg');
   const original=new Uint8Array(await item.file.arrayBuffer());let bytes=original;
   const book=XLSX.read(original,{type:'array'});
   const expected=BloombergPositions.additions(book,[missing]).cells[0].address;
   window.testBloomberg={original,expected,missing,writes:0,bytes:()=>bytes};
   SharedData.state.loaded.bloomberg.handle={name:item.file.name,
    queryPermission:async()=> 'granted',getFile:async()=>new File([bytes],item.file.name),
    createWritable:async()=>({write:async data=>{bytes=new Uint8Array(data);},close:async()=>{testBloomberg.writes++;}})};
   OverviewPanel.render();
   return {known,year:source.priorYear,metricCount:source.metrics.size};
  },!!real);
  assert.ok(setup.known);
  await page.getByRole('button',{name:'Clientes',exact:true}).click();
  assert.equal(await page.locator('[data-bloomberg-table] thead th').count(),13);
  assert.match(await page.locator('[data-bloomberg-table] thead').innerText(),/Precio BBG/);
  if(!real)assert.match(await page.locator('[data-bloomberg-table] tr').filter({hasText:setup.known}).innerText(),/1\.20%.*-2\.00%.*0\.00%.*123,45/s);
  await page.getByRole('button',{name:'Fondos y AUM',exact:true}).click();
  assert.equal(await page.locator('[data-bloomberg-table] thead th').count(),14);
  await page.getByRole('button',{name:'Categorización',exact:true}).click();
  assert.match(await page.locator('[data-bloomberg-status]').locator('..').innerText(),/1 por añadir/);
  await page.getByRole('button',{name:'Parametrización',exact:true}).click();
  await page.getByRole('button',{name:'Añadir ISIN seleccionados al Excel Bloomberg'}).click();
  await page.waitForFunction(()=>document.querySelector('[data-bloomberg-status]')?.textContent.includes('1 ISIN añadidos'));
  const saved=await page.evaluate(()=>{
   const {original,expected,missing,writes,bytes}=testBloomberg;
   const before=fflate.unzipSync(original),after=fflate.unzipSync(bytes());
   const changed=Object.keys(before).filter(key=>before[key].length!==after[key]?.length||before[key].some((byte,index)=>byte!==after[key]?.[index]));
   const book=XLSX.read(bytes(),{type:'array'});
   return {changed,expected,writes,value:book.Sheets.posis[expected].v,missing,queued:OverviewPanel.state.bloomberg.queued.has(missing),repeat:BloombergPositions.additions(book,[missing]).cells.length};
  });
  assert.equal(saved.writes,1);assert.equal(saved.value,saved.missing);assert.equal(saved.queued,true);assert.equal(saved.repeat,0);
  assert.equal(saved.changed.length,1);assert.match(saved.changed[0],/^xl\/worksheets\/sheet\d+\.xml$/);
  if(!real)assert.equal(saved.expected,'A6');
  assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
  console.log(`Bloomberg ${real?'workbook real':'fixture'}: ${setup.metricCount} ISIN, año ${setup.year}, escritura solo en posis!${saved.expected}, sin red.`);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
