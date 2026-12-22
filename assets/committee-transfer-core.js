(function(root){
 const Model=root.ModelPortfolioCore||(typeof module!=='undefined'?require('./model-portfolio-core.js'):null);
 const key=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
 const isin=value=>String(value||'').trim().toUpperCase();
 function plan(scopes,changes,records,selected,applied=[]){
  const wanted=new Set(selected),byOrigin=new Map(),rationales=new Map(),issues=[],patches=[];
  for(const change of changes){const from=isin(change.from),to=isin(change.to);if(!from||!to||from===to||change.referenceOnly)continue;if(!byOrigin.has(from))byOrigin.set(from,new Set());byOrigin.get(from).add(to);if(change.rationale)rationales.set(from,change.rationale);}
  const categories=[...byOrigin].flatMap(([,targets])=>[...targets].map(to=>[to,records.get(to)?.category||'']));
  const signature=JSON.stringify({scopes:scopes.map(scope=>({mode:scope.mode,models:scope.models})),changes,selected:[...wanted].sort(),categories,applied});
  for(const scope of scopes)scope.models.forEach((model,modelIndex)=>{
   if(!wanted.has(`${scope.mode}:${modelIndex}`))return;
   const seen=new Set();
   model.rows.forEach((row,rowIndex)=>{
    const proposed=(row.proposedPositions||[]).filter(item=>item.isin),current=(row.currentPositions||[]).filter(item=>item.isin);
    const base=row.keepCurrent||!proposed.length?current:proposed;
    const transitions=[],replacements=new Map(),context={mode:scope.mode,profile:model.name,category:row.generic};
    for(const item of base){const from=isin(item.isin),targets=byOrigin.get(from);if(!targets||!(item.share>0))continue;seen.add(from);
     let reason='';const to=[...targets][0],target=records.get(to);
     if(targets.size!==1)reason='El origen tiene destinos contradictorios; resuelve la revisión agregada.';
     else if(applied.some(item=>item.mode===scope.mode&&item.profile===model.name&&item.category===row.generic&&isin(item.from)===from&&isin(item.to)===to))reason='Sustitución ya transferida desde este archivo para la fecha de comité actual.';
     else if(!target)reason='El destino no está en el universo cargado.';
     else if(!(row.subcategories||[]).some(category=>key(category)===key(target.category))&&!(['BMA','BMC'].includes(row.benchmarkTicker)&&['RF','RV'].includes(row.assetType)&&Model.assetType(target.category)===row.assetType))reason='El destino no pertenece a las subcategorías de este bloque; revisa el encaje y sus pesos en el modelo.';
     else if(!Number.isFinite(row.portfolioWeight)||row.portfolioWeight<0||row.portfolioWeight>100)reason='El peso de cartera del bloque no es válido; corrígelo en GDC/GICI.';
     else if(!base.every(position=>Number.isFinite(position.share)&&position.share>=0)||Math.abs(base.reduce((sum,p)=>sum+p.share,0)-100)>.01)reason='Los pesos internos del bloque no suman 100 %; corrígelos en GDC/GICI.';
     if(reason){issues.push({...context,from,to,reason});continue;}
     replacements.set(from,to);const previous=transitions.find(t=>t.from===from);if(previous){previous.share+=item.share;previous.portfolioShare+=row.portfolioWeight*item.share/100;}else transitions.push({from,to,share:item.share,portfolioShare:row.portfolioWeight*item.share/100,...(rationales.has(from)?{rationale:rationales.get(from)}:{})});
    }
    if(!transitions.length)return;
    const merged=new Map();
    for(const item of base){
     const original=isin(item.isin),to=replacements.get(original)||original;
     const previous=merged.get(to);
     if(previous){
      previous.share+=item.share;
      if(original===to&&item.rationale)previous.rationale=item.rationale;
     }else{
      const position={...item,isin:to};
      if(original!==to)delete position.rationale;
      merged.set(to,position);
     }
    }
    for(const transition of transitions){
     const target=merged.get(transition.to);
     if(transition.rationale){
      const note='Revisión de '+transition.from+': '+transition.rationale;
      const lines=(target.rationale||'').split('\n').filter(Boolean);
      if(!lines.includes(note))target.rationale=[...lines,note].join('\n');
     }
    }
    patches.push({...context,modelIndex,rowIndex,transitions,positions:[...merged.values()]});
   });
   for(const [from,targets] of byOrigin)if(!seen.has(from))issues.push({mode:scope.mode,profile:model.name,category:'—',from,to:[...targets].join(', '),reason:model.rows.some(row=>(row.currentPositions||[]).some(p=>isin(p.isin)===from))?'La propuesta ya es distinta del origen; se conserva la selección del gestor.':'El ISIN no está en las posiciones del modelo; no se añade automáticamente.'});
  });
  return {signature,patches,issues,selected:[...wanted],changes};
 }
 function apply(scopes,preview,changes,records,selected,applied=[]){
  const fresh=plan(scopes,changes,records,selected,applied);
  if(fresh.signature!==preview.signature)throw Error('Los datos o modelos han cambiado desde la revisión. Cierra y vuelve a preparar la transferencia.');
  if(!fresh.patches.length)throw Error('No hay sustituciones compatibles pendientes en los perfiles seleccionados.');
  for(const patch of fresh.patches){const row=scopes.find(scope=>scope.mode===patch.mode).models[patch.modelIndex].rows[patch.rowIndex];row.proposedPositions=patch.positions.map(p=>({...p}));row.keepCurrent=false;}
  return fresh;
 }
 const api={plan,apply};if(typeof module!=='undefined')module.exports=api;else root.CommitteeTransferCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
