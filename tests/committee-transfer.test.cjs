const test=require('node:test'),assert=require('node:assert/strict'),Transfer=require('../assets/committee-transfer-core.js');
const records=new Map(['A','B','C','D'].map(isin=>[isin,{isin,category:isin==='D'?'RV Global':'RF Europa'}]));
function fixture(){const row={generic:'Bonos',subcategories:['RF Europa'],portfolioWeight:70,weight:75,currentPositions:[{isin:'A',share:60},{isin:'C',share:40}],proposedPositions:[],keepCurrent:true};return [{mode:'GDC',models:[{name:'Prudente',rows:[structuredClone(row)]},{name:'Decidido',rows:[{...structuredClone(row),portfolioWeight:30}]}]},{mode:'GICI',models:[{name:'Prudente',rows:[structuredClone(row)]}]}];}
test('committee transfer changes only selected proposals, preserves allocations and current positions, and combines an existing target',()=>{
 const scopes=fixture(),before=structuredClone(scopes),changes=[{from:'A',to:'C'}],selected=['GDC:0','GICI:0'];
 const plan=Transfer.plan(scopes,changes,records,selected);assert.equal(plan.patches.length,2);assert.deepEqual(scopes,before);
 Transfer.apply(scopes,plan,changes,records,selected);
 for(const [m,i] of [[0,0],[1,0]]){const row=scopes[m].models[i].rows[0];assert.deepEqual(row.proposedPositions,[{isin:'C',share:100}]);assert.deepEqual(row.currentPositions,before[m].models[i].rows[0].currentPositions);assert.equal(row.portfolioWeight,70);assert.equal(row.weight,75);assert.equal(row.keepCurrent,false);}
 assert.deepEqual(scopes[0].models[1],before[0].models[1]);assert.equal(Transfer.plan(scopes,changes,records,selected).patches.length,0);
});
test('committee transfer preserves an existing manager proposal, rejects cross-category, conflicting and reference-only decisions',()=>{
 const scopes=fixture();scopes[0].models[0].rows[0].keepCurrent=false;scopes[0].models[0].rows[0].proposedPositions=[{isin:'B',share:100}];
 const plan=Transfer.plan(scopes,[{from:'A',to:'C'},{from:'C',to:'D'},{from:'B',to:'C',referenceOnly:true}],records,['GDC:0']);assert.equal(plan.patches.length,0);assert.match(plan.issues.map(i=>i.reason).join(' '),/propuesta ya es distinta/);
 const conflict=Transfer.plan(fixture(),[{from:'A',to:'B'},{from:'A',to:'C'}],records,['GDC:0']);assert.equal(conflict.patches.length,0);assert.match(conflict.issues[0].reason,/contradictorios/);
 const cross=Transfer.plan(fixture(),[{from:'A',to:'D'}],records,['GDC:0']);assert.equal(cross.patches.length,0);assert.match(cross.issues[0].reason,/subcategorías/);
});
test('committee transfer applies simultaneous substitutions without cascading and rejects stale previews atomically',()=>{
 const scopes=fixture(),changes=[{from:'A',to:'B'},{from:'C',to:'A'}],selected=['GDC:0'];const plan=Transfer.plan(scopes,changes,records,selected);
 Transfer.apply(scopes,plan,changes,records,selected);assert.deepEqual(scopes[0].models[0].rows[0].proposedPositions,[{isin:'B',share:60},{isin:'A',share:40}]);
 const stale=Transfer.plan(scopes,[{from:'B',to:'C'}],records,selected);scopes[0].models[0].rows[0].portfolioWeight=69;const before=structuredClone(scopes);
 assert.throws(()=>Transfer.apply(scopes,stale,[{from:'B',to:'C'}],records,selected),/han cambiado/);assert.deepEqual(scopes,before);
});
test('committee transfer does not normalize incomplete internal allocations or insert missing holdings',()=>{
 const scopes=fixture();scopes[0].models[0].rows[0].currentPositions[0].share=50;
 const plan=Transfer.plan(scopes,[{from:'A',to:'B'},{from:'Z',to:'B'}],records,['GDC:0']);assert.equal(plan.patches.length,0);assert.match(plan.issues[0].reason,/no suman 100/);assert.match(plan.issues[1].reason,/no está en las posiciones/);
 assert.equal(Transfer.plan([],[],records,[]).patches.length,0);
});
test('persisted committee decisions prevent a chained or circular substitution from being applied twice',()=>{
 const scopes=fixture(),changes=[{from:'A',to:'B'},{from:'C',to:'A'}],selected=['GDC:0'];
 const first=Transfer.plan(scopes,changes,records,selected);Transfer.apply(scopes,first,changes,records,selected);
 const audit=first.patches.flatMap(p=>p.transitions.map(t=>({...t,mode:p.mode,profile:p.profile,category:p.category})));
 const repeat=Transfer.plan(scopes,changes,records,selected,audit);assert.equal(repeat.patches.length,0);assert.match(repeat.issues.map(i=>i.reason).join(' '),/ya transferida/);
});
test('out-of-benchmark GICI blocks accept their own asset type, and repeated origins consolidate the audit weight',()=>{
 const scopes=fixture(),row=scopes[1].models[0].rows[0];row.subcategories=['RF OUT BENCH'];row.assetType='RF';row.benchmarkTicker='BMC';row.currentPositions=[{isin:'A',share:30},{isin:'A',share:30},{isin:'C',share:40}];
 const plan=Transfer.plan(scopes,[{from:'A',to:'B'}],records,['GICI:0']);assert.equal(plan.patches.length,1);assert.equal(plan.patches[0].transitions.length,1);assert.equal(plan.patches[0].transitions[0].share,60);
 assert.equal(Transfer.plan(scopes,[{from:'A',to:'D'}],records,['GICI:0']).patches.length,0);
 row.portfolioWeight=NaN;assert.equal(Transfer.plan(scopes,[{from:'A',to:'B'}],records,['GICI:0']).patches.length,0);
});

test('committee rationale follows the proposed fund and preserves existing destination rationale',()=>{
 const scopes=fixture(),row=scopes[0].models[0].rows[0];
 row.currentPositions[0].rationale='Motivo del origen';
 row.currentPositions[1].rationale='Racional previo del destino';
 const changes=[{from:'A',to:'C',rationale:'Menor coste'}],selected=['GDC:0'];
 const plan=Transfer.plan(scopes,changes,records,selected);
 Transfer.apply(scopes,plan,changes,records,selected);
 assert.equal(row.proposedPositions[0].rationale,'Racional previo del destino\nRevisión de A: Menor coste');
});
