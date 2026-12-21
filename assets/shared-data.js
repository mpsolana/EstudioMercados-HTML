const SharedData=(()=>{
 'use strict';
 const core=SharedDataCore,state={sources:new Map(),candidates:[],selection:{},explicit:new Set(),loaded:{},busy:false,notice:'Selecciona «SL_SLAM_DPTO_GDC - General» en «Vincular BBDD» para buscar también Control DNI y Traspaso Bloomberg. Luego revisa los archivos y pulsa «Cargar selección».',batch:'',masterEur:false};
 let host, manualSource;
 window.SharedWorkbookCache ||= new WeakMap();
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const stamp=value=>new Date(value).toLocaleString('es-ES');
 const paint=()=>new Promise(resolve=>setTimeout(resolve,0));
 function announce(message){state.notice=message;const status=host?.querySelector('[role=status]');if(status)status.textContent=message;if(PortfolioLoading.active)PortfolioLoading.update(0,message);}
 async function timed(promise,message){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),30000);})]);}finally{clearTimeout(timer);}}
 function readError(error){return ['NotFoundError','NotReadableError','InvalidStateError'].includes(error?.name)?'No disponible para lectura. Comprueba que OneDrive lo tenga descargado en este equipo.':error?.message||'No se pudo leer el Excel.';}
 function scanResult(source){
  const items=state.candidates.filter(item=>item.source===source),recognized=items.filter(item=>item.role).length,failed=items.filter(item=>item.error).length;
  if(!items.length&&source==='bloomberg')return 'Selecciona el archivo Traspaso Bloomberg.xlsx.';
  if(!items.length)return `No se han encontrado Excel .xlsx o .xls directamente en esta carpeta. Selecciona ${source==='control'?'Dia Dia GDC & Gestión Pasiva/Dia Dia':'Comités/BBDD o la carpeta general de GDC'}.`;
  if(!recognized)return `${items.length} Excel encontrados, ninguno reconocido.${failed?` ${failed} no se pudieron leer; consulta el detalle inferior.`:' Consulta los formatos no compatibles en el detalle inferior.'}`;
  return `${items.length} Excel encontrados · ${recognized} ${recognized===1?'reconocido':'reconocidos'}${failed?` · ${failed} no se pudieron leer`:''}. Revisa los desplegables y pulsa «Cargar selección» para incorporarlos al programa.`;
 }
 async function digest(buffer){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))].map(n=>n.toString(16).padStart(2,'0')).join('');}
 function summary(book){return book.SheetNames.map(name=>{
  const sheet=book.Sheets[name];if(!sheet['!ref'])return {name,rows:[]};
  const range=XLSX.utils.decode_range(sheet['!ref']);range.s.r=0;range.s.c=0;range.e.r=Math.min(11,range.e.r);
  return {name,rows:XLSX.utils.sheet_to_json(sheet,{header:1,defval:null,range})};
 });}
 function rfKeys(book){
  const sheet=findSheet(book,['Renta fija','RF']);if(!sheet)return [];
  return sheetRowsFromHeader(book,sheet).map(row=>{const kind=SharedDataCore.key(looseRowValue(row,['Tipo'])),id=String(looseRowValue(row,['Identificador','ISIN','Ticker'])||'').toUpperCase().replace(/[^A-Z0-9]/g,'');return (kind==='indice'||kind==='benchmark'?'B:':'F:')+id;}).filter(value=>/^[BF]:[A-Z0-9]+$/.test(value));
 }
 function validate(book,role){
  const sheet=name=>book.Sheets[findSheet(book,[name])];
  const grid=name=>XLSX.utils.sheet_to_json(sheet(name),{header:1,defval:null,range:0});
  let valid=true;
  if(role==='gdc'||role==='gici')valid=ModelPortfolioCore.parseGrid(grid('Carteras Modelo')).length>0;
  if(role==='categories'){OverviewPanel.readFxSheet(book);valid=sheetRowsFromHeader(book,findSheet(book,['Categorización'])).some(row=>normalizeIsin(looseRowValue(row,['ISIN'])));}
  if(role==='control')valid=grid('Control DNI & TEST').slice(3).some(row=>row[2]||row[60]);
  if(role==='balances')valid=OverviewCore.parseBalanceRows(bestRowsByDetectedHeader(book,OverviewCore.balanceHeaders),parseRankingNumber).length>0;
  if(role==='positions')valid=bestRowsByDetectedHeader(book,OverviewCore.positionHeaders).some(row=>normalizeIsin(OverviewCore.field(row,OverviewCore.positionColumns.isin)));
  if(role==='universe')valid=sheetRowsFromHeader(book,findSheet(book,['Ranking Completo']),8).some(row=>normalizeIsin(fundCol(row,['ISIN']))&&String(fundCol(row,['Name'])||'').trim());
  if(role==='approved')valid=book.SheetNames.some(name=>rowsByDetectedHeader(book.Sheets[name],['isin','nombre']).some(row=>normalizeIsin(looseRowValue(row,['ISIN']))&&String(looseRowValue(row,['Nombre'])||'').trim()));
  if(role==='aggregateMaster')AggregateWorkbook.layout(book);
  if(role==='master')valid=book.SheetNames.some(name=>parseFundPortfolioRows(sheetRows(book,name)).length>0);
  if(role==='bloomberg')BloombergPositions.read(book);
  if(!valid)throw Error(`${core.roles[role]}: el formato se reconoce, pero no hay registros válidos. No se ha iniciado la carga.`);
 }
 function render(){
  if(!host)return;
  if(!window.APP_CONFIDENTIAL){host.innerHTML='<h2>BBDD compartidas</h2><p>La carga de carpetas confidenciales está disponible en la edición local sin conexiones de red. Abre <strong>local.html</strong> desde el paquete completo de la aplicación en tu equipo.</p>';return;}
  const groups=core.group(state.candidates);
  host.setAttribute('aria-busy',String(state.busy));
  host.innerHTML=`<div class="shared-data-heading"><div><h2>BBDD compartidas</h2><p>1. Vincula las carpetas. 2. Revisa los Excel detectados. 3. Pulsa «Cargar selección» para utilizarlos.</p></div><span class="shared-data-badge">Lectura · guardado con permiso</span></div>
   <div class="shared-data-actions"><button data-pick="bbdd">Vincular BBDD</button><button data-pick="control">Vincular Control DNI</button><button data-action="refresh">Actualizar</button><button data-action="files">Elegir archivos</button><button data-action="load" class="shared-data-primary">Cargar selección</button><button data-action="load-control">Cargar solo Control DNI</button></div>
   <p class="shared-data-status" role="status" aria-live="polite">${esc(state.notice)}</p>
   <button type="button" class="shared-data-manual" data-action="manual-folder" ${manualSource?'':'hidden'}>Elegir carpeta de ${manualSource==='control'?'Control DNI':'BBDD'} para lectura</button>
   <div class="shared-data-sources">${[...state.sources].map(([id,source])=>`<span>${id==='control'?'Control DNI':id==='bloomberg'?'Bloomberg':'BBDD'}: <strong>${esc(source.name)}</strong> · ${source.handle?'carpeta vinculada':source.fileHandle?'archivo vinculado':'selección manual'}</span>`).join('')}</div>
   ${state.candidates.length?`<div class="shared-data-table"><table><thead><tr><th>Datos</th><th>Archivo a cargar</th><th>Modificado en este equipo¹</th><th>Estado</th></tr></thead><tbody>${core.order.filter(role=>groups[role].length).map(role=>{
    const options=groups[role],item=options.find(row=>row.id===state.selection[role]),loaded=state.loaded[role];
    const status=item?(core.sameVersion(item,loaded)?'Cargado · '+loaded.sha256.slice(0,10):'Pendiente de cargar'):'Elige un archivo';
    return `<tr><th>${esc(core.roles[role])}</th><td><select aria-label="${esc(core.roles[role])}" data-role="${role}"><option value="">${options.length>1?'Varios candidatos: selecciona uno':'No cargar'}</option>${options.map(row=>`<option value="${esc(row.id)}" ${row.id===state.selection[role]?'selected':''}>${esc(row.file.name)} (${esc(row.path?.join('/')||(row.source==='control'?'Control DNI':row.source==='bloomberg'?'Bloomberg':'BBDD'))})</option>`).join('')}</select></td><td>${item?esc(stamp(item.file.lastModified)):'—'}</td><td>${esc(status)}</td></tr>`;
   }).join('')}</tbody></table></div>`:''}
   <label class="shared-data-confirm"><input type="checkbox" id="sharedMasterEur" ${state.masterEur?'checked':''}> Confirmo que los históricos de los maestros seleccionados están en EUR.</label>
   <div class="shared-data-actions"><button type="button" data-action="sync-aggregate">Sincronizar posicionesGDC con Posis</button>
    <span>«cartera (cliente particular)» para Análisis inicial y Cartera individual · «posicionesGDC» para Posiciones agregadas.</span></div>
   <p>Usa Posis y Categorización ya cargadas. Solo fondos activos, sin ETF. Tras guardar, pega fechas y precios de Bloomberg en prices, pulsa Actualizar y Cargar selección.</p>
   <details><summary>Cómo se reconocen los archivos y cómo actualizar</summary><p>Se revisan hojas y cabeceras: Ranking Completo (ISIN, Name, Score), Fondos de terceros (ISIN, Nombre y categoría), Maestro (pesos y precios), estados GDC/GICI, Categorización, posiciones (cuenta, ISIN y contravalor EUR), saldos (cuenta, divisa y saldo) y Control DNI (cuenta y perfil en sus columnas habituales). El nombre orienta; no sustituye la validación del formato.</p><p>Para detectar las tres fuentes en un paso, vincula <strong>SL_SLAM_DPTO_GDC - General</strong>. Se revisan los Excel de <strong>Comités/BBDD</strong> y se buscan Control DNI en <strong>Dia Dia GDC &amp; Gestión Pasiva/Dia Dia</strong> y Traspaso Bloomberg en <strong>Cuadro de Mando BI</strong>. Puedes seguir vinculando <strong>Comités/BBDD</strong> por separado. Los botones «Guardar cambios» y «Actualizar archivo de origen» escriben únicamente tras obtener permiso de escritura. Los formatos desconocidos se omiten y se indican abajo.</p><p>¹ La fecha de modificación no es la fecha financiera del contenido. Comprueba que OneDrive ha terminado de sincronizar antes de revisar cambios. Si aparece más de un archivo del mismo tipo, elige el válido; no se decide por la fecha del nombre.</p><p>«Actualizar» vuelve a leer las carpetas vinculadas, pero no sustituye el análisis. Pulsa «Cargar selección» para aplicar lo elegido. Si tu navegador usa selección manual, vuelve a seleccionar los archivos para actualizar. El permiso y la selección duran esta sesión. El identificador SHA-256 permite comparar la misma copia entre compañeros; no certifica que SharePoint esté sincronizado.</p><p>Los saldos en otras divisas requieren los tipos de cambio del panel. Los cambios hechos dentro de la aplicación siguen en memoria y se guardan mediante las exportaciones existentes. La publicación compartida de parametrizaciones se incorporará en una fase posterior.</p></details>
   ${state.batch?`<p class="shared-data-version">Última carga completa desde carpetas: ${esc(state.batch)}. Las importaciones manuales posteriores pueden modificar el análisis.</p>`:''}
   ${state.candidates.some(row=>!row.role)?`<details ${state.candidates.some(row=>row.error)?'open':''}><summary>Archivos no reconocidos (${state.candidates.filter(row=>!row.role).length})</summary><p>${state.candidates.filter(row=>!row.role).map(row=>esc(row.file.name)+' · '+esc(row.error?row.reason:'Formato no compatible con las fuentes admitidas.')).join('<br>')}</p></details>`:''}
   <input type="file" id="sharedFiles" accept=".xls,.xlsx" multiple hidden><input type="file" id="sharedFolder" webkitdirectory multiple hidden><input type="file" id="sharedBloomberg" data-source="bloomberg" accept=".xlsx" hidden>`;
  const exportCatalog=document.createElement('button');exportCatalog.type='button';exportCatalog.dataset.action='export-catalog';exportCatalog.textContent='Exportar catálogo de mercados';host.querySelector('.shared-data-actions').append(exportCatalog);
  const bloomberg=document.createElement('button');
  bloomberg.type='button';bloomberg.textContent='Elegir Excel Bloomberg';
  bloomberg.addEventListener('click',pickBloomberg);
  host.querySelector('.shared-data-actions').append(bloomberg);
  host.querySelectorAll('button,select').forEach(el=>el.disabled=state.busy);
 }
 async function scan(source,files){
  if(!window.XLSX)throw Error('No está disponible la biblioteca para leer Excel. Descomprime el paquete completo y conserva la carpeta assets junto a local.html.');
  if(!globalThis.crypto?.subtle)throw Error('Chrome no permite verificar archivos en esta página. Abre local.html desde la carpeta descomprimida de tu equipo.');
  const next=[];
  const eligible=Array.from(files,item=>item.file?item:{file:item,path:[]}).filter(item=>core.eligible(item.file.name));
  for(const [index,{file,path,hint}] of eligible.entries()){
   const id=[source,...path,file.name].join('/');
   announce(`Revisando Excel ${index+1}/${eligible.length}: ${file.name}…`);await paint();
   try{
    if(file.readError)throw file.readError;
    const buffer=await timed(file.arrayBuffer(),'La lectura está tardando demasiado. Comprueba que el Excel esté descargado en OneDrive y vuelve a intentarlo.'),sha256=await digest(buffer),previous=state.candidates.find(item=>item.id===id&&item.sha256===sha256);
    if(previous){next.push({...previous,file,path});continue;}
    const book=XLSX.read(buffer,{type:'array',sheetRows:12}),role=core.classify(summary(book),file.name);
    const expected=hint||(source==='bloomberg'?'bloomberg':null);
    next.push({id,source,file,path,sha256,role:expected&&role!==expected?null:role});
   }catch(error){next.push({id,source,file,path,role:null,error:true,reason:readError(error)});}
  }
  state.candidates=[...state.candidates.filter(row=>row.source!==source),...next];
  const groups=core.group(state.candidates);
  for(const role of core.order){const options=groups[role];if(state.explicit.has(role)&&state.selection[role]==='')continue;if(options.length>1&&!state.explicit.has(role))state.selection[role]='';else if(!options.some(item=>item.id===state.selection[role])){state.explicit.delete(role);state.selection[role]=options.length===1?options[0].id:'';}}
 }
 const corporateRoot='SL_SLAM_DPTO_GDC - General';
 const corporateFolders=[
  {path:['Comités','BBDD']},
  {path:['Dia Dia GDC & Gestión Pasiva','Dia Dia'],role:'control',matches:name=>/\bcontrol\b.*\bdni\b/.test(core.key(name))},
  {path:['Cuadro de Mando BI'],role:'bloomberg',matches:name=>/\btraspasos? bloomberg\b/.test(core.key(name))}
 ];
 async function subdirectory(handle,path){
  for(const name of path)handle=await handle.getDirectoryHandle(name);
  return handle;
 }
 async function directoryFiles(handle,{path=[],role,matches=()=>true,hint=role}={}){
  announce(`Buscando Excel en «${path.join('/')||handle.name}»…`);await paint();
  const files=[];
  for await(const [name,entry] of handle.entries())if(entry.kind==='file'&&core.eligible(name)&&matches(name)){
   announce(`Accediendo a ${name}…`);await paint();
   try{files.push({file:await timed(entry.getFile(),'No se pudo acceder al Excel a tiempo. Comprueba que OneDrive lo tenga descargado.'),path,hint});}
   catch(error){files.push({file:{name,readError:error},path,hint});}
  }
  return files;
 }
 async function linkedFiles(source,handle){
  if(await handle.queryPermission({mode:'read'})!=='granted'&&await handle.requestPermission({mode:'read'})!=='granted')throw Error('Permiso de lectura denegado. Vuelve a vincular la carpeta.');
  if(source!=='bbdd'||typeof handle.getDirectoryHandle!=='function')return directoryFiles(handle);
  const folders=[];
  for(const folder of corporateFolders){
   try{folders.push({folder,directory:await subdirectory(handle,folder.path)});}
   catch(error){if(!['NotFoundError','TypeMismatchError'].includes(error.name))throw error;}
  }
  if(!folders.length&&core.key(handle.name)!==core.key(corporateRoot))return directoryFiles(handle);
  const files=[];
  for(const {folder,directory} of folders)files.push(...await directoryFiles(directory,folder));
  return files;
 }
 function manualFiles(source,files,rootName){
  const paths=files.map(file=>({file,path:file.webkitRelativePath.split('/').slice(1,-1)}));
  const match=path=>corporateFolders.find(folder=>folder.path.length===path.length&&folder.path.every((part,index)=>core.key(part)===core.key(path[index])));
  const useCorporatePaths=source==='bbdd'&&(core.key(rootName)===core.key(corporateRoot)||paths.some(item=>match(item.path)));
  if(!useCorporatePaths)return paths.filter(item=>!item.path.length);
  return paths.flatMap(item=>{
   const folder=match(item.path);
   return folder&&(!folder.matches||folder.matches(item.file.name))?[{...item,hint:folder.role}]:[];
  });
 }
 async function pick(source){
  if(typeof window.showDirectoryPicker!=='function'){pickManual(source);return;}
  let handle;
  try{
   handle=await window.showDirectoryPicker({mode:'read',id:'shared-'+source});
  }catch(error){
   manualSource=source;
   state.notice=error.name==='AbortError'
    ? 'El navegador no ha entregado la carpeta. Puede haberse cancelado la selección o el navegador haber rechazado la ubicación. Usa el botón de selección para lectura. Si usas OneDrive, comprueba que la carpeta esté disponible en este dispositivo.'
    : 'No se ha podido abrir el selector de carpeta vinculada. Usa el botón de selección para lectura o «Elegir archivos».';
   render();
   return;
  }
  await run(async()=>{
   try{await scan(source,await linkedFiles(source,handle));}
   catch(error){manualSource=source;throw Error(readError(error)+' También puedes elegir la carpeta para lectura.');}
   manualSource=null;
   state.sources.set(source,{name:handle.name,handle});state.notice=scanResult(source);
  });
 }
 function pickManual(source){
  const input=host.querySelector('#sharedFolder');
  input.dataset.source=source;input.value='';input.click();
 }
 async function pickBloomberg(){
  if(typeof window.showOpenFilePicker!=='function'){
   host.querySelector('#sharedBloomberg').click();
   return;
  }
  let fileHandle;
  try{
   [fileHandle]=await window.showOpenFilePicker({
    id:'gp-bloomberg',multiple:false,
    types:[{description:'Excel de Bloomberg',accept:{'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['.xlsx']}}]
   });
  }catch(error){
   announce(error.name==='AbortError'?'No se ha seleccionado un Excel de Bloomberg.':'El navegador no permite vincular el Excel. Puedes usar «Elegir archivos» para lectura.');
   return;
  }
  if(!fileHandle)return;
  await run(async()=>{
   const file=await fileHandle.getFile();
   await scan('bloomberg',[file]);
   state.sources.set('bloomberg',{name:file.name,fileHandle});
   state.notice=scanResult('bloomberg');
  });
 }
 async function candidateHandle(item){
  const source=state.sources.get(item.source);
  if(source?.handle){const folder=await subdirectory(source.handle,item.path||[]);return folder.getFileHandle(item.file?.name||item.name);}
  return source?.fileHandle??null;
 }
 async function run(action){if(state.busy)return;state.busy=true;state.notice='Revisando los archivos seleccionados…';render();await paint();try{await action();}catch(error){state.notice=readError(error);}finally{state.busy=false;render();}}
 async function refresh(){await run(async()=>{
  let manual=false;for(const [id,source] of state.sources){
   if(source.handle)await scan(id,await linkedFiles(id,source.handle));
   else if(source.fileHandle)await scan(id,[await source.fileHandle.getFile()]);
   else manual=true;
  }
  state.notice=manual?'Carpetas vinculadas revisadas. Para actualizar las selecciones manuales, vuelve a elegir sus archivos.':'Revisión completada. Los cambios no se aplican hasta pulsar «Cargar selección».';
 });}
 async function load(scope='all'){
  const selected=core.order.filter(role=>scope!=='control'||role==='control').map(role=>state.candidates.find(item=>item.role===role&&item.id===state.selection[role])).filter(Boolean);
  const chosen=selected.filter(item=>!core.sameVersion(item,state.loaded[item.role])),skipped=selected.length-chosen.length;
  // Equal contents can come from a different folder (e.g. Downloads -> corporate OneDrive).
  // Refresh provenance and the handle even when no financial recalculation is needed.
  try{for(const item of selected.filter(item=>core.sameVersion(item,state.loaded[item.role]))){
   const loaded=state.loaded[item.role],source=state.sources.get(item.source),changed=loaded.id!==item.id||loaded.source!==item.source;
   const handle=source?.handle||source?.fileHandle?await candidateHandle(item):changed?null:loaded.handle;
   Object.assign(loaded,{id:item.id,source:item.source,name:item.file.name,path:item.path,handle});if(changed&&state.saveResults)delete state.saveResults[item.role];
  }}catch(error){announce(`No se ha podido actualizar el vínculo del origen: ${readError(error)}`);return;}
  if(selected.length&&!chosen.length){announce('Todos los archivos elegidos ya están cargados con esta misma versión. Vínculos de origen actualizados; no se repite el análisis.');renderScoringDataStatus();if(typeof GdcModel!=='undefined')GdcModel.renderSaveStatus();return;}
  if(!chosen.length){state.notice='Selecciona al menos un archivo reconocido.';render();return;}
  const eur=host.querySelector('#sharedMasterEur').checked;
  if(chosen.some(item=>['master','aggregateMaster'].includes(item.role))&&!eur){state.notice='Confirma la moneda EUR de los históricos del Maestro antes de cargarlo.';host.querySelector('[role=status]').textContent=state.notice;return;}
  const changesModel=chosen.some(item=>item.role==='gdc'||item.role==='gici'),initialMode=GdcModel.state.mode;
  const preservedRf=changesModel&&!chosen.some(item=>item.role==='categories')?(state.loaded.categories?.rfKeys||[]).map(key=>[key,{...GdcModel.state.rfMetrics[key]}]):[];
  await run(()=>PortfolioLoading.run(async()=>{
   // Read and validate all snapshots before changing any active model.
   const staged=[];for(const item of chosen){
    await PortfolioLoading.phase(8+Math.round(30*staged.length/chosen.length),`Validando ${core.roles[item.role]}: ${item.file.name} (${staged.length+1}/${chosen.length})…`);
    const handle=await candidateHandle(item);
    const current=handle?await handle.getFile():item.file;
    const buffer=await current.arrayBuffer();if(await digest(buffer)!==item.sha256)throw Error('Un archivo ha cambiado durante la revisión. Revisa de nuevo la carpeta.');
    const book=XLSX.read(buffer,{type:'array',cellDates:true,cellNF:true});
    if(core.classify(summary(book),item.file.name)!==item.role)throw Error('El formato ha cambiado. Revisa de nuevo los archivos.');
    validate(book,item.role);
    window.SharedWorkbookCache.set(item.file,book);
    staged.push({item,book,handle});
   }
   state.batch='';let completed=0;
   for(const {item,book,handle} of staged){
    announce(`Cargando ${core.roles[item.role]} (${completed+1}/${staged.length})…`);await PortfolioLoading.phase(40+Math.round(45*completed/staged.length),state.notice);
    try{
     await PortfolioLoading.withRange(40+45*completed/staged.length,40+45*(completed+1)/staged.length,async()=>{
     if(item.role==='universe'){await importFundUniverseFile(item.file);if(!fundUniverseState?.records?.length&&!fundUniverseState?.isinIndex?.size)throw Error('Universo sin registros válidos.');}
     if(item.role==='approved'){await importApprovedFundsFile(item.file);if(!approvedFundsState?.records?.length)throw Error('Fondos aprobados sin registros válidos.');}
     if(item.role==='aggregateMaster')AggregateWorkbook.activate(book,item.file.name);
     if(item.role==='master'){document.getElementById('portfolioPricesInBase').checked=true;document.getElementById('portfolioBaseCurrency').value='EUR';await importFundScoringPortfolioFile(item.file);}
     if(item.role==='gdc'){GdcModel.loadWorkbook(book,item.file.name);}
     if(item.role==='gici'){GdcModel.switchMode('GICI');GdcModel.loadPriorWorkbook(book);GdcModel.state.source=item.file.name;}
     if(item.role==='categories')await OverviewPanel.importCategories(item.file);
     if(item.role==='positions')await importAggregatePositionsFile(item.file);
     if(item.role==='balances')await OverviewPanel.importBalances(item.file);
     if(item.role==='control')await OverviewPanel.importControl(item.file);
     if(item.role==='bloomberg'){
      OverviewPanel.state.bloomberg=BloombergPositions.read(book,item.file.name);
      OverviewPanel.state.bloombergStatus='';
      OverviewPanel.render();
     }
     });
     if(state.saveResults)delete state.saveResults[item.role];state.loaded[item.role]={sha256:item.sha256,name:item.file.name,id:item.id,source:item.source,path:item.path,handle,at:Date.now(),...(item.role==='categories'?{rfKeys:rfKeys(book)}:{})};completed++;
    }catch(error){delete state.loaded[item.role];throw Error(`Carga incompleta: ${completed}/${staged.length} archivos aplicados. Falló ${core.roles[item.role]}. ${error.message} Revisa los datos antes de analizar.`);}finally{window.SharedWorkbookCache.delete(item.file);}
   }
   state.batch=`${stamp(Date.now())} · ${completed} archivos actualizados · ${(await digest(new TextEncoder().encode(core.order.filter(role=>state.loaded[role]).map(role=>role+':'+state.loaded[role].sha256).join('\n')))).slice(0,16)}`;
   state.notice=`Carga completada: ${completed} archivos procesados${skipped?` · ${skipped} sin cambios, no se han vuelto a calcular`:''}. Revisa las fechas financieras y los tipos de cambio pendientes en el panel.`;
  },{title:scope==='control'?'Cargando solo Control DNI':'Actualizando fuentes modificadas',done:'Fuentes actualizadas'}));
  chosen.forEach(item=>window.SharedWorkbookCache.delete(item.file));
  if(preservedRf.length)GdcModel.mergeRfMetrics(preservedRf,{replace:true});
  if(changesModel)GdcModel.switchMode(initialMode);
  renderScoringDataStatus();
 }
 async function register(role,file,book){
  if(!file||state.busy)return;if(state.saveResults)delete state.saveResults[role];state.loaded[role]={sha256:await digest(await file.arrayBuffer()),name:file.name,id:'manual/'+file.name,source:'manual',handle:null,at:Date.now(),...(role==='categories'&&book?{rfKeys:rfKeys(book)}:{})};
  renderScoringDataStatus();
 }
 async function save(role,build,specs){
  state.saveResults||={};const before=state.loaded[role]?.sha256;
  state.saveResults[role]={status:'saving',message:'Comprobando permisos y preparando el guardado…',at:Date.now()};
  if(typeof GdcModel!=='undefined')GdcModel.renderSaveStatus();
  try{
   const message=await saveWorkbook(role,build,specs),changed=before!==state.loaded[role]?.sha256;
   state.saveResults[role]={status:changed?'success':'unchanged',message,at:Date.now(),file:state.loaded[role]?.name,verified:changed,...(['gdc','gici'].includes(role)?{signature:GdcModel.sourceSignature()}: {})};return message;
  }catch(error){
   const reasons={NotAllowedError:'El navegador no ha concedido escritura. Revisa el permiso del archivo o carpeta.',NoModificationAllowedError:'El archivo no admite escritura; puede estar abierto o bloqueado en Excel.',NotFoundError:'No se encuentra el origen vinculado. Puede haberse movido o cambiado de nombre.',NotReadableError:'No se puede leer el origen. Comprueba que OneDrive lo tenga descargado y disponible.',AbortError:'Operación cancelada. No se ha confirmado ningún guardado.'};
   const message=reasons[error.name]||error.message;state.saveResults[role]={status:error.name==='AbortError'?'cancelled':'error',message,details:error.details,at:Date.now(),file:state.loaded[role]?.name};
   if(message!==error.message){const mapped=new Error(message);mapped.name=error.name;throw mapped;}throw error;
  }finally{if(typeof GdcModel!=='undefined')GdcModel.renderSaveStatus();}
 }
 async function saveWorkbook(role,build,specs){
  if(!window.APP_CONFIDENTIAL)throw Error('El guardado en origen solo está disponible en local.html.');
  if(state.busy||PortfolioLoading.active)throw Error('Espera a que termine la operación actual.');
  const loaded=state.loaded[role];if(!loaded)throw Error(`Carga primero ${core.roles[role]} desde su Excel de origen.`);
  let handle=loaded.handle;
  // OneDrive may replace the underlying file: resolve the current entry in the linked folder.
  const directory=state.sources.get(loaded.source)?.handle;if(directory)handle=await candidateHandle(loaded);
  if(!handle&&role==='bloomberg')throw Error('Esta copia se cargó solo para lectura. Pulsa «Elegir Excel Bloomberg» en BBDD compartidas y después «Cargar selección» para vincular el archivo. Usa Chrome o Edge si el navegador no ofrece vinculación.');
  // File selection and write permission happen in the user's Save click.
  if(!handle){if(!window.showOpenFilePicker)throw Error('Este navegador no permite sobrescribir el origen. Usa Chrome o Edge con una carpeta vinculada; puedes seguir descargando una copia.');[handle]=await window.showOpenFilePicker({multiple:false,types:[{description:'Excel de origen',accept:{'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['.xlsx']}}]});}
  if(role==='aggregateMaster'&&(handle.name!==loaded.name||!core.aggregateName(handle.name)))throw Error('Selecciona el origen de posicionesGDC cargado: '+loaded.name);
  if(!/\.xlsx$/i.test(handle.name))throw Error('El guardado conserva archivos .xlsx. No se convierte ni sobrescribe un .xls.');
  if(await handle.queryPermission({mode:'readwrite'})!=='granted'&&await handle.requestPermission({mode:'readwrite'})!=='granted')throw Error('Chrome no ha concedido permiso de escritura. El origen no se ha modificado.');
  state.busy=true;render();
  try{return await PortfolioLoading.run(async()=>{
   await PortfolioLoading.phase(12,`Comprobando cambios de compañeros en ${handle.name}…`);
   const file=await handle.getFile(),before=await file.arrayBuffer();if(await digest(before)!==loaded.sha256)throw Error('El Excel de origen ha cambiado desde la carga. No se ha sobrescrito. Actualiza la fuente y concilia los cambios antes de guardar.');
   await PortfolioLoading.phase(30,'Preparando los cambios y conservando hojas y estilos del origen…');
   const original=XLSX.read(before,{type:'array',cellNF:true,cellStyles:true}),updated=await build(original),result=WorkbookSourcePatch.patch(before,original,updated,specs);
   if(!result.changes){Object.assign(loaded,{handle,name:handle.name});announce(`No hay cambios de datos pendientes en ${handle.name}. El archivo no se ha vuelto a escribir.`);return state.notice;}
   await PortfolioLoading.phase(65,`Validando ${result.changes} celdas y la integridad del Excel…`);
   const check=XLSX.read(result.bytes,{type:'array',cellNF:true});if(!specs.every(spec=>!updated.Sheets[spec.name]||check.SheetNames.some(name=>SharedDataCore.key(name)===SharedDataCore.key(spec.name))))throw Error('El Excel preparado no supera la validación. El origen no se ha modificado.');
   if(result.edits.some(edit=>!Object.is(check.Sheets[edit.sheet]?.[edit.address]?.v??null,edit.value)))throw Error('Los valores del Excel preparado no coinciden con los cambios solicitados. El origen no se ha modificado.');
   const current=await handle.getFile();if(await digest(await current.arrayBuffer())!==loaded.sha256)throw Error('El origen acaba de cambiar. Se ha cancelado el guardado para no sobrescribirlo.');
   await PortfolioLoading.phase(80,`Guardando en ${handle.name}…`);
   const writable=await handle.createWritable();try{await writable.write(result.bytes);await writable.close();}catch(error){await writable.abort().catch(()=>{});throw error;}
   const written=await handle.getFile(),sha256=await digest(await written.arrayBuffer());if(sha256!==await digest(result.bytes))throw Error('No se ha podido confirmar la copia escrita. Revisa el archivo antes de continuar.');
   Object.assign(loaded,{handle,name:handle.name,sha256,at:Date.now(),...(role==='categories'?{rfKeys:rfKeys(check)}:{})});const candidate=state.candidates.find(item=>item.id===loaded.id);if(candidate)Object.assign(candidate,{file:written,sha256});
   if(role==='aggregateMaster')AggregateWorkbook.activate(check,written.name);
   if(role==='bloomberg')OverviewPanel.state.bloomberg=BloombergPositions.read(check,written.name);
   const sheets=[...new Set(result.edits.map(edit=>edit.sheet))];
   state.batch='';announce(`Guardado completado en ${handle.name}: ${result.changes} celdas verificadas. Hojas: ${sheets.join(', ')}. OneDrive sincronizará el archivo con SharePoint; comprueba su estado de sincronización.`);return state.notice;
  },{title:'Guardando cambios en la BBDD de origen',done:result=>result});}catch(error){announce(`No se ha completado el guardado: ${error.message}`);throw error;}finally{state.busy=false;render();}
 }
 const categorySpecs={mapping:{name:'Categorización',keys:['ISIN']},yahoo:{name:'Yahoo tickers',keys:['ISIN']},rf:{name:'Renta fija',keys:['Tipo','Identificador'],percentPoints:['YTM (%)']},bands:{name:'Limites RV',keys:['Perfil'],percentPoints:['Banda inferior','Banda superior','Max RV']},house:{name:'Fondos Santalucia',keys:['ISIN'],percentPoints:['TER (%)']},cash:{name:'Correspondencias efectivo',keys:['Cuenta efectivo'],replaceRows:true},fx:{name:'Tipos de cambio',keys:['Fecha','Divisa']}};
 function prepareExposureUnits(original,updated){
  const source=original.Sheets[findSheet(original,['Categorización'])],target=updated.Sheets['Categorización'];if(!source||!target)return;
  const rows=XLSX.utils.sheet_to_json(source,{header:1,defval:null,raw:true,range:0}),display=XLSX.utils.sheet_to_json(source,{header:1,defval:null,raw:false,range:0}),header=rows[0]||[],names=['EUR EXPO','USD EXPO','OTROS EXPO'],columns=names.map(name=>header.findIndex(value=>String(value||'').trim().toUpperCase()===name||(name==='OTROS EXPO'&&['OTROS EXP','OTROS EX'].includes(String(value||'').trim().toUpperCase())))),isinCol=header.findIndex(value=>String(value||'').trim().toUpperCase()==='ISIN'),sourceSum=header.findIndex(value=>String(value||'').trim().toLowerCase()==='eur+usd');
  const targetRows=XLSX.utils.sheet_to_json(target,{header:1,defval:null,raw:true,range:0}),targetHeader=targetRows[0]||[],targetCols=names.map(name=>targetHeader.indexOf(name)),sumCol=targetHeader.indexOf('eur+usd'),targetId=targetHeader.indexOf('ISIN');if(isinCol<0||targetCols.some(index=>index<0))return;
  const valid=values=>OverviewCore.exposureMix({eurExpo:values[0],usdExpo:values[1],otherExpo:values[2]});
  const sourceValues=row=>columns.map(index=>index<0?NaN:typeof row[index]==='number'?row[index]:parseRankingNumber(row[index])),fallback=rows.slice(1).find(row=>valid(sourceValues(row))),byId=new Map(rows.slice(1).map((row,index)=>[normalizeIsin(row[isinCol]),{row,index:index+1}]));
  for(let r=1;r<targetRows.length;r++){
   const row=targetRows[r],values=targetCols.map(column=>row[column]),found=byId.get(normalizeIsin(row[targetId]));
   const previous=columns.map(column=>found&&column>=0?parseRankingNumber(display[found.index]?.[column]):NaN),changed=values.some((value,index)=>Number.isFinite(value)&&(!Number.isFinite(previous[index])||Math.abs(value-previous[index])>1e-10));
   if(!changed){
    targetCols.forEach((column,index)=>{const keep=found&&columns[index]>=0&&(Number.isFinite(values[index])||!Number.isFinite(previous[index])),value=keep?found.row[columns[index]]:null;target[XLSX.utils.encode_cell({r,c:column})]={t:typeof value==='number'?'n':'s',v:value??'',_sourceKeep:Boolean(keep)};});
    if(found&&sourceSum>=0&&sumCol>=0&&!values.some((value,index)=>!Number.isFinite(value)&&Number.isFinite(previous[index])))target[XLSX.utils.encode_cell({r,c:sumCol})]={t:typeof found.row[sourceSum]==='number'?'n':'s',v:found.row[sourceSum]??'',_sourceKeep:true};
    continue;
   }
   if(!valid(values))throw Error(`Las exposiciones EUR/USD/Otros editadas de ${row[targetId]} deben completarse y sumar 1 o 100. No se ha modificado el origen.`);
   const sourceRow=found?.row||fallback,raw=sourceRow?sourceValues(sourceRow):[],basis=values.reduce((sum,value)=>sum+value,0)>1.5?100:1;
   const percentColumn=column=>column>=0&&/(^|[^\\])%/.test(String(source[XLSX.utils.encode_cell({r:found?.index||1,c:column})]?.z||'').replace(/"[^"]*"/g,'')),percent=columns.map(percentColumn);
   const visible=found?previous:columns.map(column=>column>=0?parseRankingNumber(display[rows.indexOf(fallback)]?.[column]):NaN),visibleBasis=valid(visible)?visible.reduce((sum,value)=>sum+value,0)>1.5?100:1:null;
   const generalBasis=percent.some(Boolean)?100:visibleBasis||(valid(raw)?raw.reduce((sum,value)=>sum+value,0)>1.5?100:1:basis);
   const converted=values.map((value,index)=>value/basis*(percent[index]?1:generalBasis));targetCols.forEach((column,index)=>{target[XLSX.utils.encode_cell({r,c:column})]={t:'n',v:converted[index]};});
   if(sumCol>=0){
    let sumBasis=percentColumn(sourceSum)?1:generalBasis;const oldLogical=visibleBasis?(visible[0]+visible[1])/visibleBasis:null,oldSum=sourceSum>=0&&found?parseRankingNumber(found.row[sourceSum]):NaN;
    if(!percentColumn(sourceSum)&&Number.isFinite(oldSum)&&oldLogical>1e-10){const ratio=oldSum/oldLogical;if(Math.abs(ratio-1)<.01)sumBasis=1;else if(Math.abs(ratio-100)<1)sumBasis=100;}
    target[XLSX.utils.encode_cell({r,c:sumCol})]={t:'n',v:(values[0]+values[1])/basis*sumBasis};
   }
  }
 }
 function preserveFxDateCells(original,book){
  const name='Tipos de cambio',source=original.Sheets[findSheet(original,[name])];
  if(!source)return;
  const target=book.Sheets[name];
  const [headers=[],...rows]=XLSX.utils.sheet_to_json(source,{header:1,defval:null,raw:true,range:0});
  const dateColumn=headers.findIndex(header=>core.key(header)==='fecha'),currencyColumn=headers.findIndex(header=>core.key(header)==='divisa');
  if(dateColumn<0||currencyColumn<0)throw Error('Tipos de cambio: no se encuentran Fecha y Divisa en el Excel de origen.');
  const dates=new Map(rows.map(row=>[`${OverviewPanel.fxDateKey(row[dateColumn],Boolean(original.Workbook?.WBProps?.date1904))}|${String(row[currencyColumn]??'').trim().toUpperCase()}`,row[dateColumn]]));
  const grid=XLSX.utils.sheet_to_json(target,{header:1,defval:null,raw:true,range:0});
  for(let index=1;index<grid.length;index++){
   const [day,currency]=grid[index],prior=dates.get(`${day}|${currency}`);
   if(prior!=null)target[XLSX.utils.encode_cell({r:index,c:0})]={t:typeof prior==='number'?'n':'s',v:prior,_sourceKeep:true};
  }
 }
 async function saveCategoryView(view){
  const views=view==='pending'?OverviewPanel.dirtyViews():view?[view]:Object.keys(categorySpecs);
  if(views.some(key=>!categorySpecs[key]))throw Error('Sección de categorización desconocida.');
  if(!views.length){const message='No hay cambios pendientes de guardar. Completa o modifica algún dato antes de guardar.';OverviewPanel.categorySaved(null,message);return message;}
  const specs=views.map(key=>categorySpecs[key]);
  const message=await save('categories',original=>{
   const book=OverviewPanel.exportCategories({returnWorkbook:true});
   if(views.includes('fx'))preserveFxDateCells(original,book);
   if(views.includes('mapping'))prepareExposureUnits(original,book);
   else if(views.some(key=>['yahoo','rf','house'].includes(key))){
    // Append new position identifiers without saving unrelated draft classifications.
    const sheet=original.Sheets[findSheet(original,['Categorización'])],rows=sheet?XLSX.utils.sheet_to_json(sheet,{header:1,range:0}):[];
    const header=rows.findIndex(row=>row.some(value=>core.key(value)==='isin')),idCol=header<0?-1:rows[header].findIndex(value=>core.key(value)==='isin');
    const existing=new Set(rows.slice(header+1).map(row=>normalizeIsin(row[idCol])));
    const grid=XLSX.utils.sheet_to_json(book.Sheets['Categorización'],{header:1}),col=grid[0].indexOf('ISIN');
    book.Sheets['Categorización']=XLSX.utils.aoa_to_sheet([grid[0],...grid.slice(1).filter(row=>!existing.has(String(row[col]).toUpperCase())&&OverviewPanel.state.positions.some(pos=>pos.isin===row[col]))]);
    prepareExposureUnits(original,book);
    specs.push(categorySpecs.mapping);
   }
   return book;
  },specs);for(const key of views)OverviewPanel.categorySaved(key,message);return message;
 }
 async function saveBloomberg(isins){
  const specs=[];
  let additions;
  const message=await save('bloomberg',original=>{
   additions=BloombergPositions.additions(original,isins);
   specs.push({name:additions.name,appendCells:additions.cells});
   return {Sheets:{}};
  },specs);
  if(!additions.cells.length)return message;
  const first=additions.cells[0].address,last=additions.cells.at(-1).address;
  const range=first===last?first:`${first}:${last}`;
  return `${additions.cells.length} ISIN añadidos y verificados en ${state.loaded.bloomberg.name}, ${additions.name}!${range}. Si el libro estaba abierto, ciérralo y vuelve a abrirlo para ver los cambios. Después de volcar los datos en «posis valores», pulsa «Actualizar» y «Cargar selección».`;
 }
 async function saveModel(){
  GdcModel.commitPendingEditor();
  const mode=GdcModel.state.mode,specs=[],book=original=>{
   if(GdcModel.state.mode!==mode)throw Error('El tipo de cartera ha cambiado durante el guardado. Vuelve a pulsar Actualizar.');
   const result=GdcModel.exportExcel({returnWorkbook:true,includeHistory:false});if(!result)throw Error('No hay cartera modelo para guardar.');
   const identities={'Asignacion':['Modelo','Categoria GDC'],[mode+' Estado']:['Modelo','Categoria GDC','ISIN'],[mode+' Edicion']:['Modelo','Categoria GDC','Lado','Orden'],[mode+' Parametros']:['Parametro'],[mode+' Score']:['ISIN contratado'],[mode+' Nombres']:['ISIN'],'GDC RF':['Tipo','Identificador'],'GDC Expected':['Tipo','Ticker'],'GDC Views':['Fecha','Categoria GDC'],'Tipo Modelo':['Tipo']};
   identities[mode+' Transferencias']=['Fecha UTC','Perfil','Categoria','ISIN origen','ISIN destino'];
   for(const name of result.SheetNames){
    const header=XLSX.utils.sheet_to_json(result.Sheets[name],{header:1,range:0})[0]||[],spec={name,replaceRows:true,percentPoints:header.filter(value=>String(value).includes('%')),...(identities[name]?{keys:identities[name]}:{})};
    if(name==='Carteras Modelo'){
     spec.percentPoints=header.slice(2);const sheet=original.Sheets[findSheet(original,[name])],grid=sheet?XLSX.utils.sheet_to_json(sheet,{header:1,defval:null,range:0}):[];
     spec.fractionColumns=header.slice(2).filter((_,index)=>{const total=grid.slice(1).reduce((sum,row)=>sum+(Number.isFinite(row[index+2])&&row[index+2]>0?row[index+2]:0),0);return total>0&&total<=1.5;});
    }
    specs.push(spec);
   }return result;
  };
  return save(mode.toLowerCase(),book,specs);
 }
 async function syncAggregate(){
  try{
   const loaded=state.loaded.aggregateMaster;
   if(!loaded||loaded.id!==state.selection.aggregateMaster)throw Error('Carga primero la plantilla posicionesGDC elegida en BBDD compartidas.');
   for(const role of ['positions','categories','aggregateMaster']){
    const candidate=state.candidates.find(item=>item.id===state.selection[role]);
    if(candidate&&!core.sameVersion(candidate,state.loaded[role]))throw Error('Pulsa «Cargar selección» antes de sincronizar. Pendiente: '+core.roles[role]);
   }
   const specs=[];
   await save('aggregateMaster',book=>AggregateWorkbook.prepare(book,aggregatePositionsState,OverviewPanel.state.categories,specs),specs);
  }catch(error){announce(error.message);}
 }
 function init(){
  const root=document.getElementById('sharedDataMount');if(!root)return;
  host=document.createElement('section');host.id='sharedDataPanel';host.className='shared-data';root.append(host);render();
  host.addEventListener('click',event=>{const button=event.target.closest('button');if(!button||state.busy)return;if(button.dataset.action==='sync-aggregate')syncAggregate();if(button.dataset.pick)pick(button.dataset.pick);if(button.dataset.action==='manual-folder'&&manualSource)pickManual(manualSource);if(button.dataset.action==='refresh')refresh();if(button.dataset.action==='load')load();if(button.dataset.action==='load-control')load('control');if(button.dataset.action==='files')host.querySelector('#sharedFiles').click();if(button.dataset.action==='export-catalog'){try{OverviewPanel.exportMarketCatalog();announce('Catálogo de mercados exportado: solo ISIN, nombres, categorías y tickers.');}catch(error){announce(error.message);}}});
  host.addEventListener('change',event=>{
   if(event.target.id==='sharedMasterEur'){state.masterEur=event.target.checked;return;}
   if(event.target.dataset.role){state.selection[event.target.dataset.role]=event.target.value;state.explicit.add(event.target.dataset.role);render();return;}
   if(!['sharedFiles','sharedFolder','sharedBloomberg'].includes(event.target.id))return;
   const input=event.target,source=input.dataset.source||'bbdd';
   const selected=[...input.files],name=selected[0]?.webkitRelativePath?.split('/')[0]||'Archivos elegidos';
   const files=manualFiles(source,selected,name);
   if(!selected.length){announce('Selección cancelada. Puedes volver a vincular la carpeta.');return;}
   run(async()=>{
    await scan(source,files);
    state.sources.set(source,{name,handle:null});
    for(const loaded of Object.values(state.loaded))if(loaded.source===source)loaded.handle=null;
    state.notice=scanResult(source)+' Esta selección es de lectura. Para actualizarla, vuelve a elegir los archivos.';
   });
  });
 }
 document.addEventListener('DOMContentLoaded',init);
 return {state,scan,refresh,load,register,save,saveCategoryView,saveBloomberg,saveModel};
})();
