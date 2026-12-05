const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.dismiss());
  await page.goto(pathToFileURL(path.resolve(__dirname,'../local-release/local.html')).href);
  assert.equal(await page.locator('#workspaceTools [data-workspace-tool="scoring"]').count(),0);
  assert.match(await page.locator('#workspaceAggregate').textContent(),/posiciones agregadas y los históricos/);
  const result=await page.evaluate(()=>{
   switchSection('cartera');
   const original={isin:'ES0000000001',name:'Clase real EUR',category:'RF Europa',score:2,ter:1.5,ret1:4,ret3:5,ret5:6,risk3:5,risk5:6,dd3:-8,dd5:-10};
   const proxy={...original,isin:'ES0000000002',name:'Clase alternativa EUR',score:3,ter:.7};
   const target={...original,isin:'ES0000000003',name:'Sustitucion real',score:4,ter:.4};
   fundUniverseState={records:[original,proxy,target],isinIndex:new Map([original,proxy,target].map(r=>[r.isin,r])),quartiles:buildFundQuartiles([original,proxy,target])};
   const position={isin:original.isin,name:original.name,weight:75,amount:75000,amountCount:1,rows:1,accounts:new Set(['Cuenta']),clientCount:1};
   aggregatePositionsState={aggregated:[position],rows:[],hasAmounts:true,totalAmount:75000};
   aggregateScoringResults=[createAggregateResultState(position,{record:original},{})];
   PortfolioWorkspace.scope='aggregate';PortfolioWorkspace.step='diagnosis';PortfolioWorkspace.tool='aggregate';portfolioWorkflowRefresh();
   applyAggregateRecord(0,proxy.isin);
   const applied=aggregateHasAppliedChange(aggregateScoringResults[0]);
   useAggregateChangeAsOrigin(0);
   const row=aggregateScoringResults[0],origin=aggregateStaticRecord(row),effective=aggregateEffectiveRecord(row);
   const reference={changed:aggregateHasAppliedChange(row),origin:origin.isin,effective:effective.isin,source:origin.originSource,ter:effective.ter,amount:row.position.amount,weight:row.position.weight,note:aggregateOriginNote(row),report:reportAggregateChangeHtml(row),summary:aggregateScoringSummary().changed};
   ProposalPortfolio.add(target.isin);ProposalPortfolio.mode('independent');
   useAggregateChangesInIndividualScoring();
   const transferred=fundProposalState.rows[0];
   ProposalPortfolio.mode('independent');const staleTargets=ProposalPortfolio.targetRows().length;ProposalPortfolio.mode('paired');
   const transfer={scope:PortfolioWorkspace.scope,step:PortfolioWorkspace.step,isin:transferred.isin,source:transferred.current.originSource,ter:transferred.current.ter,weight:transferred.weight,proposed:transferred.proposed.isin,independent:ProposalPortfolio.independent,staleTargets};
   applyAggregateRecord(0,target.isin);
   const real={changed:aggregateHasAppliedChange(row),report:reportAggregateChangeHtml(row)};
   resetAggregateRecord(0);const reset=aggregateEffectiveRecord(row).isin;
   clearAggregateOrigin(0);const restored=aggregateEffectiveRecord(row).ter;
   setAggregateOrigin(0,proxy.isin);
   const direct={isin:aggregateEffectiveRecord(row).isin,changed:aggregateHasAppliedChange(row),proxy:aggregateStaticRecord(row).originSource.proxyIsin};
   // Preserve manual metrics and unresolved holdings without silently normalizing weights.
   row.manualTer=.9;aggregateScoringResults.push(createAggregateResultState({isin:'ES0000000099',name:'Sin datos',weight:20,amount:20000,rows:1,accounts:new Set()}, {}, {}));
   useAggregateChangesInIndividualScoring();
   const unresolved=fundProposalState.rows.map(r=>({isin:r.isin,weight:r.weight,ter:r.current?.ter,missing:r.missing}));
   PortfolioWorkspace.scope='individual';PortfolioWorkspace.step='diagnosis';PortfolioWorkspace.tool='scoring';portfolioWorkflowRefresh();
   return {applied,reference,transfer,real,reset,restored,direct,unresolved,fallback:PortfolioWorkspace.tool};
  });
  assert.equal(result.applied,true);
  assert.equal(result.reference.changed,false);assert.equal(result.reference.summary.length,0);
  assert.equal(result.reference.origin,'ES0000000001');assert.equal(result.reference.effective,'ES0000000001');assert.equal(result.reference.ter,.7);
  assert.equal(result.reference.source.proxyIsin,'ES0000000002');assert.equal(result.reference.amount,75000);assert.equal(result.reference.weight,75);
  assert.match(result.reference.note,/Referencia de datos/);assert.match(result.reference.report,/Sin cambio/);assert.doesNotMatch(result.reference.report,/Cambio aplicado/);
  assert.deepEqual([result.transfer.scope,result.transfer.step],['initial','proposal']);assert.equal(result.transfer.isin,'ES0000000001');assert.equal(result.transfer.proposed,result.transfer.isin);assert.equal(result.transfer.weight,75);assert.equal(result.transfer.source.proxyIsin,'ES0000000002');assert.equal(result.transfer.independent,false);assert.equal(result.transfer.staleTargets,0);
  assert.equal(result.real.changed,true);assert.match(result.real.report,/ES0000000001.*→.*ES0000000003/s);
  assert.equal(result.reset,'ES0000000001');assert.equal(result.restored,1.5);
  assert.deepEqual(result.direct,{isin:'ES0000000001',changed:false,proxy:'ES0000000002'});
  assert.equal(result.unresolved[0].ter,.9);assert.equal(result.unresolved[1].missing,true);assert.equal(result.unresolved.reduce((s,r)=>s+r.weight,0),95);assert.equal(result.fallback,'main');
  const report=await page.evaluate(async()=>{
   PortfolioWorkspace.scope='initial';PortfolioWorkspace.step='proposal';portfolioWorkflowRefresh();
   InitialAnalysis.normalize();
   document.getElementById('reportCompareProposal').checked=false;document.getElementById('reportCompareProposal').dispatchEvent(new Event('change'));
   document.getElementById('reportIncludeCharts').checked=false;document.getElementById('reportIncludeDetails').checked=false;
   await generateFundProposalReport();return fundProposalState.reportHtml;
  });
  assert.match(report,/ES0000000001/);assert.match(report,/metricas estimadas con el proxy ES0000000002/);
  assert.match(report,/No son datos observados del fondo original/);
  assert.deepEqual(errors,[]);console.log('Private aggregate reference, report, transfer and navigation checks passed.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
