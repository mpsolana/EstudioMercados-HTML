const AggregateModelTransfer=(()=>{
 let dialog,preview,sourceFile,reviewedChanges;
 const esc=value=>escapeHtml(String(value??''));
 function changes(){return aggregateScoringResults.filter(row=>row.included!==false&&row.reviewDecision==='replace'&&aggregateHasAppliedChange(row)).map(row=>({from:row.position?.isin||aggregateStaticRecord(row)?.isin,to:aggregateEffectiveRecord(row)?.isin,rationale:row.reviewNote||''})).filter(row=>row.from&&row.to&&row.from!==row.to);}
 function selected(){return [...dialog.querySelectorAll('[data-transfer-profile]:checked')].map(input=>input.value);}
 function review(){
  try{
   reviewedChanges=changes();sourceFile=aggregatePositionsState.fileName||'Posiciones agregadas';
   preview=GdcModel.previewAggregateTransfer(reviewedChanges,selected());
   const patches=preview.patches,issues=preview.issues,count=patches.reduce((sum,p)=>sum+p.transitions.length,0);
   dialog.querySelector('[data-transfer-summary]').textContent=`Comité ${GdcModel.state.committeeDate} · ${reviewedChanges.length} sustituciones revisadas · ${count} aplicaciones compatibles · ${patches.length} bloques afectados. Las referencias de datos, fondos excluidos y decisiones de mantener no se transfieren. El registro evita repetir decisiones del mismo archivo y fecha de comité.`;
   dialog.querySelector('[data-transfer-preview]').innerHTML=`<table><thead><tr><th>Destino</th><th>Perfil</th><th>Bloque</th><th>Sustitución</th><th>Peso en cartera</th></tr></thead><tbody>${patches.flatMap(p=>p.transitions.map(t=>`<tr><td>${esc(p.mode)}</td><td>${esc(p.profile)}</td><td>${esc(p.category)}</td><td>${esc(t.from)} → <b>${esc(t.to)}</b><br><small>${esc(fundUniverseState?.isinIndex.get(t.to)?.name||'')}</small>${t.rationale?'<br><small>'+esc(t.rationale)+'</small>':''}</td><td>${Number(t.portfolioShare).toLocaleString('es-ES',{maximumFractionDigits:4})} %</td></tr>`)).join('')||'<tr><td colspan="5">No hay sustituciones compatibles pendientes en la selección.</td></tr>'}</tbody></table>`;
   dialog.querySelector('[data-transfer-issues]').innerHTML=issues.map(item=>`<li><b>${esc(item.mode)} · ${esc(item.profile)}</b> · ${esc(item.from)} → ${esc(item.to)}: ${esc(item.reason)}</li>`).join('');
   dialog.querySelector('[data-transfer-apply]').disabled=!count;
   dialog.querySelector('[data-transfer-error]').textContent='';
  }catch(error){preview=null;dialog.querySelector('[data-transfer-error]').textContent=error.message;dialog.querySelector('[data-transfer-apply]').disabled=true;}
 }
 function open(){
  GdcModel.commitPendingEditor();
  dialog?.close();dialog=document.createElement('dialog');dialog.id='aggregateModelTransferDialog';dialog.className='committee-transfer-dialog';
  const scopes=GdcModel.aggregateTransferScopes();
  dialog.innerHTML=`<header><h3>Transferir cambios a GDC/GICI</h3><button type="button" data-transfer-close aria-label="Cerrar">×</button></header><p>Selecciona los perfiles de destino y revisa las sustituciones antes de aplicarlas. Se actualiza la propuesta del modelo cuando contiene el ISIN de origen. Se conservan las posiciones actuales, pesos de categoría, repartos internos y bandas. Si un destino ya está presente, sus pesos se agrupan.</p><fieldset><legend>Perfiles de destino</legend>${scopes.map(scope=>`<section><b>${esc(scope.mode)}</b>${scope.models.map((model,index)=>`<label><input type="checkbox" data-transfer-profile value="${scope.mode}:${index}" checked> ${esc(model.name)}</label>`).join('')}</section>`).join('')||'<p>Carga primero los Excel GDC/GICI en Carga de datos. No hay modelos disponibles para recibir cambios.</p>'}</fieldset><p role="status" data-transfer-summary></p><div class="committee-transfer-table" data-transfer-preview></div><details><summary>No aplicados y motivos</summary><ul data-transfer-issues></ul></details><p>Se traspasan decisiones de sustitución, no los pesos del agregado ni sus métricas proxy. En cada destino se utilizan las métricas del universo cargado. Tras aplicar, pulsa «Actualizar archivo de origen» en cada tipo de modelo afectado para guardar la propuesta y su registro en Excel.</p><p role="alert" data-transfer-error></p><footer><button type="button" data-transfer-refresh>Revisar de nuevo</button><button type="button" data-transfer-close>Cancelar</button><button type="button" data-transfer-apply>Aplicar a las propuestas</button></footer>`;
  document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.querySelectorAll('[data-transfer-close]').forEach(button=>button.addEventListener('click',()=>dialog.close()));
  dialog.querySelectorAll('[data-transfer-profile]').forEach(input=>input.addEventListener('change',review));
  dialog.querySelector('[data-transfer-refresh]').addEventListener('click',review);
  dialog.querySelector('[data-transfer-apply]').addEventListener('click',apply);
  review();dialog.showModal();
 }
 function apply(){
  try{
   if(!preview)throw Error('Prepara la revisión de la transferencia.');
   const now=changes();if(JSON.stringify(now)!==JSON.stringify(reviewedChanges)||(aggregatePositionsState.fileName||'Posiciones agregadas')!==sourceFile)throw Error('La revisión de fondos ha cambiado. Pulsa «Revisar de nuevo» antes de aplicar.');
   const result=GdcModel.applyAggregateTransfer(preview,now,selected(),sourceFile),first=result.patches[0];
   invalidatePortfolioReports();dialog.close();
   GdcModel.switchMode(first.mode);GdcModel.state.selected=first.modelIndex;GdcModel.render();
   PortfolioWorkspace.scope='model';portfolioWorkflowRefresh();
   const count=result.patches.reduce((sum,p)=>sum+p.transitions.length,0),modes=[...new Set(result.patches.map(p=>p.mode))].join(' y ');
   document.getElementById('aggregateModelTransferStatus').textContent=`Transferencia aplicada: ${count} sustituciones en ${modes}. Actualiza el archivo de origen de cada tipo afectado para guardar los cambios.`;
   document.getElementById('gdcTransferStatus')?.scrollIntoView({block:'center',behavior:'smooth'});
  }catch(error){dialog.querySelector('[data-transfer-error]').textContent=error.message;}
 }
 function init(){
  const host=document.getElementById('workspaceManagerReports');if(!host)return;
  host.insertAdjacentHTML('afterbegin','<section class="committee-transfer-entry"><h3>Decisiones del comité → carteras modelo</h3><p>Al terminar la revisión de Posiciones agregadas, transfiere las sustituciones confirmadas a las propuestas GDC/GICI. Revisa los perfiles y el encaje por categoría antes de aplicar.</p><button type="button" id="aggregateModelTransferButton">Transferir cambios a GDC/GICI</button><p id="aggregateModelTransferStatus" role="status" aria-live="polite"></p></section>');
  document.getElementById('aggregateModelTransferButton').addEventListener('click',()=>{try{open();}catch(error){document.getElementById('aggregateModelTransferStatus').textContent=error.message;}});
 }
 // PortfolioWorkspace builds the report panel during DOMContentLoaded; initialize afterwards.
 window.addEventListener('load',init);return {changes,open};
})();
