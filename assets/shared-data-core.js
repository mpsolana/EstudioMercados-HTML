(function(root,factory){const api=factory(root.OverviewCore||require('./overview-core.js'));if(typeof module==='object'&&module.exports)module.exports=api;else root.SharedDataCore=api;})(typeof globalThis!=='undefined'?globalThis:this,overview=>{
 'use strict';
 const key=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\+/g,' plus ').replace(/%/g,' pct ').replace(/[^a-z0-9]+/g,' ').trim();
 const roles={universe:'Universo de fondos',approved:'Fondos aprobados · Fondos de terceros',master:'Maestro · cartera individual',aggregateMaster:'Maestro · posicionesGDC',gdc:'Cartera modelo GDC',gici:'Cartera modelo GICI',categories:'Categorización',positions:'Posiciones',balances:'Saldos',control:'Clientes · Control DNI',bloomberg:'Traspaso Bloomberg'};
 const order=['universe','approved','master','aggregateMaster','gdc','gici','categories','positions','balances','control','bloomberg'];
 function aggregateName(name){
  const base=key(String(name).replace(/\.xlsx?$/i,''));
  return base.replaceAll(' ','').includes('posicionesgdc')||base==='plantilla backtesting cartera';
 }
 function classify(sheets,fileName=''){
  const named=name=>sheets.find(sheet=>key(sheet.name)===key(name));
  const headers=(sheet,groups)=>sheet?.rows?.some(row=>{const cells=new Set(row.map(key));return groups.every(group=>group.some(header=>cells.has(key(header))));});
  const any=groups=>sheets.some(sheet=>headers(sheet,groups));
  if([named('posis'),named('posis valores')].every(sheet=>key(sheet?.rows?.[2]?.[0])==='isin'))return 'bloomberg';
  // Committees contain prices too: test their dedicated state before a generic master.
  if(named('Carteras Modelo')&&named('GICI Estado'))return 'gici';
  if(named('Carteras Modelo')&&named('GDC Estado'))return 'gdc';
  const control=sheets.find(sheet=>key(sheet.name).includes('control dni'));
  if(control&&key(control.rows?.[2]?.[2]).includes('cuenta')&&key(control.rows?.[2]?.[49]).includes('perfil'))return 'control';
  if(headers(named('Ranking Completo'),[['ISIN'],['Name'],['Score']]))return 'universe';
  if(headers(named('Categorización'),[['ISIN'],['Tipo Activo'],['TIPO ACTIVO +']]))return 'categories';
  if(any(overview.balanceHeaders))return 'balances';
  if(any([...overview.positionHeaders,overview.positionColumns.account,overview.positionColumns.eur]))return 'positions';
  if(aggregateName(fileName)&&headers(named('weights'),[['ticker'],['name'],['asset_class']])&&named('prices'))return 'aggregateMaster';
  if(!aggregateName(fileName)&&['weights','pesos','cartera scoring','cartera individual','cartera'].some(name=>headers(named(name),[['ticker','ISIN'],['weight','peso','pesos']]))&&['prices','precios','posis','historico','historicos','nav'].some(named))return 'master';
  if((key(fileName).startsWith('fondos de terceros')||sheets.some(sheet=>['fondos','aprobados','terceros'].includes(key(sheet.name))))&&any([['ISIN'],['Nombre'],['Categoría SL','Nombre de la Categoría','Grupo Gestora']]))return 'approved';
  return null;
 }
 function eligible(name){return /\.xlsx?$/i.test(name)&&!/^~\$/.test(name);}
 function group(candidates){return Object.fromEntries(order.map(role=>[role,candidates.filter(item=>item.role===role)]));}
 function sameVersion(a,b){return Boolean(a&&b&&a.sha256===b.sha256);}
 return {key,aggregateName,roles,order,classify,eligible,group,sameVersion};
});
