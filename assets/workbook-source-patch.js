// Edit worksheet cells inside the original OOXML package. Other sheets, styles,
// drawings, validations and workbook extensions are retained, not re-exported.
const WorkbookSourcePatch=(()=>{
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rns='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const key=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\+/g,' plus ').replace(/%/g,' pct ').replace(/[^a-z0-9]+/g,' ').trim();
 const headerKey=value=>{const name=key(value);return ['otros exp','otros ex'].includes(name)?'otros expo':name;};
 const nodes=(doc,name)=>[...doc.getElementsByTagNameNS('*',name)];
 const xml=text=>{if(/<!DOCTYPE/i.test(text))throw Error('El Excel contiene una definición XML no admitida.');const doc=new DOMParser().parseFromString(text,'application/xml');if(nodes(doc,'parsererror').length)throw Error('El XML del Excel no es válido.');return doc;};
 const serial=doc=>new XMLSerializer().serializeToString(doc);
 const path=target=>{const parts=(target.startsWith('/')?target.slice(1):'xl/'+target).split('/'),out=[];for(const part of parts){if(part==='..')out.pop();else if(part&&part!=='.')out.push(part);}return out.join('/');};
 function patch(bytes,original,updated,specs){
  const zip=fflate.unzipSync(new Uint8Array(bytes));if(Object.keys(zip).some(name=>name.startsWith('_xmlsignatures/')))throw Error('El Excel tiene firma digital. No se modifica para no invalidarla.');
  const text=name=>{if(!zip[name])throw Error('No es un Excel XLSX compatible.');return fflate.strFromU8(zip[name]);},put=(name,doc)=>zip[name]=fflate.strToU8(serial(doc));
  const book=xml(text('xl/workbook.xml')),rels=xml(text('xl/_rels/workbook.xml.rels')),types=xml(text('[Content_Types].xml'));
  const sheets=nodes(book,'sheet'),relList=nodes(rels,'Relationship'),edits=[];let changes=0;
  for(const spec of specs){
   const generated=updated.Sheets[spec.name];if(!generated&&!spec.appendCells)continue;
   const grid=spec.appendCells?[]:XLSX.utils.sheet_to_json(generated,{header:1,defval:null,raw:true,range:0});
   const sheet=sheets.find(item=>key(item.getAttribute('name'))===key(spec.name));let doc,filename,sourceSheet;
   if(sheet){const relation=relList.find(item=>item.getAttribute('Id')===sheet.getAttributeNS(rns,'id'));if(!relation)throw Error('Relación de hoja no válida.');filename=path(relation.getAttribute('Target'));doc=xml(text(filename));sourceSheet=original.Sheets[sheet.getAttribute('name')];}
   else{
    if(spec.appendCells)throw Error('No se encuentra la hoja de Bloomberg que debe recibir los ISIN.');
    let number=1;while(zip[`xl/worksheets/sheet${number}.xml`])number++;filename=`xl/worksheets/sheet${number}.xml`;
    doc=xml(`<worksheet xmlns="${ns}"><dimension ref="A1"/><sheetData/></worksheet>`);
    const newSheet=book.createElementNS(ns,'sheet'),id='rIdLocal'+number;newSheet.setAttribute('name',spec.name);newSheet.setAttribute('sheetId',String(Math.max(0,...sheets.map(item=>Number(item.getAttribute('sheetId'))))+1));newSheet.setAttributeNS(rns,'r:id',id);nodes(book,'sheets')[0].append(newSheet);sheets.push(newSheet);
    const rel=rels.createElementNS(rels.documentElement.namespaceURI,'Relationship');rel.setAttribute('Id',id);rel.setAttribute('Type',rns+'/worksheet');rel.setAttribute('Target','worksheets/sheet'+number+'.xml');rels.documentElement.append(rel);relList.push(rel);
    const type=types.createElementNS(types.documentElement.namespaceURI,'Override');type.setAttribute('PartName','/'+filename);type.setAttribute('ContentType','application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml');types.documentElement.append(type);
   }
   const data=nodes(doc,'sheetData')[0];if(!data)throw Error('La hoja no contiene celdas editables.');
   const cells=new Map(nodes(data,'c').map(cell=>[cell.getAttribute('r'),cell])),rows=new Map(nodes(data,'row').map(row=>[Number(row.getAttribute('r')),row]));
   const originalGrid=sourceSheet?XLSX.utils.sheet_to_json(sourceSheet,{header:1,defval:null,raw:true,range:0}):[];
   const columnFormats=new Map(),columnStyles=new Map();
   for(const [address,cell] of Object.entries(sourceSheet||{})){if(!/^[A-Z]+[0-9]+$/.test(address))continue;const at=XLSX.utils.decode_cell(address);if(at.r>0&&cell.z)columnFormats.set(at.c,cell.z);}
   for(const cell of cells.values()){const at=XLSX.utils.decode_cell(cell.getAttribute('r'));if(at.r>0&&cell.hasAttribute('s'))columnStyles.set(at.c,cell.getAttribute('s'));}
   const headers=spec.keys?grid[0]||[]:Array.from({length:Math.max(0,...grid.map(row=>row.length))},(_,i)=>grid[0]?.[i]??''),existingHeaders=originalGrid[0]||[],columns=headers.map((header,i)=>{
    if(!spec.keys||!sourceSheet)return i;const matches=existingHeaders.map((value,index)=>headerKey(value)===headerKey(header)?index:-1).filter(index=>index>=0);if(matches.length>1)throw Error(`La cabecera ${header} es ambigua en ${spec.name}. No se ha modificado el origen.`);return matches[0]??-1;
   });
   // New fields append after the existing columns; existing columns never move.
   let nextColumn=existingHeaders.length;columns.forEach((column,i)=>{if(column<0)columns[i]=nextColumn++;});
   const rowKey=(row,cols)=>cols.map(i=>key(row[i])).join('|');
   const sourceKeys=(spec.keys||[]).map(name=>existingHeaders.findIndex(value=>key(value)===key(name))),targetKeys=(spec.keys||[]).map(name=>headers.findIndex(value=>key(value)===key(name)));
   if(spec.keys&&sourceSheet&&(sourceKeys.some(i=>i<0)||targetKeys.some(i=>i<0)))throw Error(`La estructura de ${spec.name} ha cambiado: no se encuentra su identificador de fila.`);
   const rowLookup=new Map();if(spec.keys&&sourceSheet)originalGrid.slice(1).forEach((row,i)=>{const id=rowKey(row,sourceKeys);if(rowLookup.has(id)&&id.replaceAll('|',''))throw Error(`Hay identificadores duplicados en ${spec.name}. Revisa la BBDD antes de guardar.`);rowLookup.set(id,i+1);});
   const write=(r,c,value,header,keep=false,sourceRow=null)=>{
    if(keep||spec.keepCell?.(r,c))return;
    const address=XLSX.utils.encode_cell({r,c}),old=cells.get(address),prior=sourceSheet?.[address];
    if(typeof value==='number'&&!Number.isFinite(value)){
     const targetColumn=columns.indexOf(c),context=sourceRow||grid[r]||[],section=grid.slice(0,Math.min(r+1,grid.length)).reverse().find(row=>row.some(value=>/^(Categoria GDC|ISIN|Modelo|Perfil|Tipo|Parametro)$/i.test(String(value||'')))&&typeof row[targetColumn]==='string'&&row[targetColumn]);
     const field=String(header||section?.[targetColumn]||context[0]||`Columna ${XLSX.utils.encode_cell({r:0,c}).replace(/\d/g,'')}`),category=String(context[headers.findIndex(value=>key(value)==='categoria gdc')]||context[0]||''),profile=String(context[headers.findIndex(value=>key(value)==='modelo')]||spec.name);
     const action=spec.name==='Carteras Modelo'||/peso benchmark|^benchmark \(%\)/i.test(field)?`Es un peso del benchmark importado: corrige el número en el Excel de origen, hoja «Carteras Modelo», fila «${category}», y recarga ese comité. No hace falta modificar YTM ni duración.`:/peso|cartera \(%\)|desviacion/i.test(field)?`Selecciona el perfil «${profile}» y revisa el peso de «${category}» en GDC/GICI. Introduce un número entre 0 y 100; los pesos dentro de una categoría deben sumar 100.`:/TER|score|calidad/i.test(field)?'Completa o corrige el indicador del ISIN en Categorización (TER en Fondos Santalucia; calidad en Universo). Un indicador no disponible debe quedar vacío, nunca como NaN o infinito.':`Revisa «${field}» de «${category}». Introduce un número válido o deja vacío solo si el campo admite datos desconocidos.`;
     const error=new Error(`No se puede guardar la hoja «${spec.name}», celda ${address}, campo «${field}»${category?`, fila «${category}»`:''}: el valor es ${Number.isNaN(value)?'no disponible (NaN)':'infinito'}. ${action}`);
     error.code='INVALID_WORKBOOK_NUMBER';error.details={sheet:spec.name,cell:address,field,category,profile,action};throw error;
    }
    const format=String(prior?.z||columnFormats.get(c)||'').replace(/"[^"]*"/g,'');
    if(typeof value==='number'&&((spec.percentPoints||[]).some(name=>key(name)===key(header))&&/(^|[^\\])%/.test(format)||(spec.fractionColumns||[]).some(name=>key(name)===key(header))))value/=100;
    if(old&&nodes(old,'f').length&&key(header)===key('eur+usd'))return;
    const blank=value===null||value===undefined||value==='';
    // Cleared OOXML cells retain styles but no value; they are already semantically blank.
    // Rewriting them again caused false changes on every subsequent committee save.
    if(blank&&(!old||!nodes(old,'f').length&&(prior?(prior.v===null||prior.v===undefined||prior.v===''):![...nodes(old,'v'),...nodes(old,'is')].some(node=>node.textContent!==''))))return;
    if(prior&&!prior.f&&Object.is(prior.v,value))return;
    let row=rows.get(r+1);if(!row){row=doc.createElementNS(ns,'row');row.setAttribute('r',String(r+1));const after=[...data.children].find(item=>Number(item.getAttribute('r'))>r+1);data.insertBefore(row,after||null);rows.set(r+1,row);}
    const cell=old||doc.createElementNS(ns,'c');cell.setAttribute('r',address);
    if(!old){const previous=cells.get(XLSX.utils.encode_cell({r:Math.max(1,r-1),c})),style=previous?.getAttribute('s')||columnStyles.get(c);if(style!==undefined&&style!==null)cell.setAttribute('s',style);}
    [...cell.children].filter(child=>['v','f','is'].includes(child.localName)).forEach(child=>child.remove());cell.removeAttribute('t');
    if(value!==null&&value!==undefined&&value!==''){
     if(typeof value==='number'&&Number.isFinite(value)){const v=doc.createElementNS(ns,'v');v.textContent=String(value);cell.append(v);}
     else{cell.setAttribute('t','inlineStr');const is=doc.createElementNS(ns,'is'),t=doc.createElementNS(ns,'t');t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');t.textContent=String(value);is.append(t);cell.append(is);}
    }
    if(!old){const after=[...row.children].filter(item=>item.localName==='c').find(item=>XLSX.utils.decode_cell(item.getAttribute('r')).c>c);row.insertBefore(cell,after||null);cells.set(address,cell);}changes++;edits.push({sheet:sheet?.getAttribute('name')||spec.name,address,value:value===null||value===undefined||value===''?null:typeof value==='number'?value:String(value)});
   };
   if(spec.appendCells){
    for(const {address,value} of spec.appendCells){
     const {r,c}=XLSX.utils.decode_cell(address);
     if(c!==0||r<3)throw Error('Los ISIN solo se añaden a la columna A bajo la cabecera.');
     if(nodes(cells.get(address)||data.ownerDocument.createElementNS(ns,'c'),'f').length)throw Error(`La celda ${address} contiene una fórmula.`);
     write(r,c,value,'ISIN');
     const dimension=nodes(doc,'dimension')[0];
     if(dimension){const range=XLSX.utils.decode_range(dimension.getAttribute('ref'));if(r>range.e.r){range.e.r=r;dimension.setAttribute('ref',XLSX.utils.encode_range(range));}}
    }
    if(spec.appendCells.length)put(filename,doc);
    continue;
   }
   let lastRow=Math.max(0,originalGrid.length-1);const visited=new Set();
   grid.forEach((row,index)=>{const dest=index===0?0:spec.keys&&sourceSheet?(rowLookup.get(rowKey(row,targetKeys))??++lastRow):index;visited.add(dest);headers.forEach((header,col)=>{if(index===0&&spec.keys&&sourceSheet&&columns[col]<existingHeaders.length)return;write(dest,columns[col],row[col]??null,header,generated[XLSX.utils.encode_cell({r:index,c:col})]?._sourceKeep,row);});});
   if(spec.replaceRows)for(let row=1;row<originalGrid.length;row++)if(!visited.has(row))headers.forEach((header,col)=>write(row,columns[col],null,header));
   const dimension=nodes(doc,'dimension')[0];if(dimension){const addresses=[...cells.keys()].map(address=>XLSX.utils.decode_cell(address));dimension.setAttribute('ref',`A1:${XLSX.utils.encode_cell({r:Math.max(0,...addresses.map(cell=>cell.r)),c:Math.max(0,...addresses.map(cell=>cell.c))})}`);}
   const endRow=Math.max(1,...rows.keys())-1;
   const expand=element=>{const ref=element?.getAttribute('ref');if(!ref)return;const range=XLSX.utils.decode_range(ref);range.e.r=Math.max(range.e.r,endRow);element.setAttribute('ref',XLSX.utils.encode_range(range));};
   nodes(doc,'autoFilter').forEach(expand);
   const relFile=filename.slice(0,filename.lastIndexOf('/')+1)+'_rels/'+filename.split('/').at(-1)+'.rels';
   if(zip[relFile])for(const rel of nodes(xml(text(relFile)),'Relationship').filter(item=>/\/table$/.test(item.getAttribute('Type')))){
    const target=rel.getAttribute('Target'),resolved=path(target.startsWith('/')?target:'/'+filename.slice(0,filename.lastIndexOf('/')+1)+target);
    if(zip[resolved]){const table=xml(text(resolved));expand(table.documentElement);nodes(table,'autoFilter').forEach(expand);put(resolved,table);}
   }
   put(filename,doc);
  }
  if(specs.every(spec=>spec.appendCells))return {bytes:changes?fflate.zipSync(zip,{level:6}):new Uint8Array(bytes),changes,edits};
  // Excel rebuilds formula caches; do not retain references to overwritten formulas.
  if(zip['xl/calcChain.xml']){delete zip['xl/calcChain.xml'];nodes(rels,'Relationship').filter(item=>/\/calcChain$/.test(item.getAttribute('Type'))).forEach(item=>item.remove());nodes(types,'Override').filter(item=>item.getAttribute('PartName')==='/xl/calcChain.xml').forEach(item=>item.remove());}
  let calc=nodes(book,'calcPr')[0];if(!calc){calc=book.createElementNS(ns,'calcPr');book.documentElement.append(calc);}calc.setAttribute('fullCalcOnLoad','1');calc.setAttribute('forceFullCalc','1');
  put('xl/workbook.xml',book);put('xl/_rels/workbook.xml.rels',rels);put('[Content_Types].xml',types);
  return {bytes:fflate.zipSync(zip,{level:6}),changes,edits};
 }
 return {patch};
})();
