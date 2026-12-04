const test=require('node:test'),assert=require('node:assert/strict'),Finance=require('../assets/finance-core.js'),Horizon=require('../assets/horizon-core.js'),Core=require('../assets/asset-contribution-core.js');
const horizons=[{months:1,label:'1 mes'},{months:3,label:'3 meses'},{months:12,label:'1 año'},{months:36,label:'3 años'},{months:60,label:'5 años'}];
function fixture(settings={rebalance:'quarterly',costBps:15},n=84){
 const dates=Array.from({length:n+1},(_,i)=>new Date(Date.UTC(2018,i,1))),keys=['A','B'],weights={A:.7,B:.3},returns={A:dates.slice(1).map((_,i)=>.012+.075*Math.sin(i*.7)),B:dates.slice(1).map((_,i)=>.003-.025*Math.sin(i*.7)+.008*Math.cos(i*.9))};
 const path=Finance.portfolioPath(keys.map(ticker=>({ticker,weight:weights[ticker]})),dates,returns,settings);let price=100;const series=dates.map((date,i)=>({date,price:i?price*=1+path[i-1]:price}));
 return {dates,keys,weights,returns,settings,series,horizons,frequency:'M'};
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
test('linked rolling contributions reconcile to the displayed means under drift, rebalancing and fees',()=>{
 for(const settings of [{rebalance:'none'},{rebalance:'period'},{rebalance:'quarterly',costBps:25}]){
  const data=fixture(settings),result=Core.analyze(data);
  for(const h of result.horizons){close(result.rows.reduce((sum,row)=>sum+row.horizons.find(item=>item.months===h.months).contribution,0),h.mean);close(h.mean,Horizon.horizon(data.series,h.months,'M').meanAnn);}
  close(result.rows.reduce((sum,row)=>sum+row.riskContribution,0),result.volatility);
  close(result.rows.reduce((sum,row)=>sum+row.riskShare,0),1);
  close(result.rows.reduce((sum,row)=>sum+row.drawdownContribution,0),result.maxDrawdown);
  assert.equal(result.cost,!!settings.costBps);
 }
});
test('individual statistics use the same common history and sample standard deviation',()=>{
 const data=fixture(),result=Core.analyze(data),row=result.rows.find(row=>row.key==='A');
 close(row.volatility,Finance.stdev(data.returns.A)*Math.sqrt(12));
 close(row.maxDrawdown,Core.drawdown(Horizon.fromReturns(data.returns.A)).value);
 for(const h of row.horizons)close(h.mean,Horizon.horizon(Horizon.fromReturns(data.returns.A),h.months,'M').meanAnn);
});
test('Sharpe uses periodic excess returns, an editable annual risk-free rate and the same common history',()=>{
 const data=fixture(),rf=.025,result=Core.analyze({...data,riskFreeAnnual:rf});
 close(result.rows[0].sharpe,Finance.sharpe(data.returns.A,'M',rf));
 const path=data.series.slice(1).map((p,i)=>p.price/data.series[i].price-1);close(result.sharpe,Finance.sharpe(path,'M',rf));
 assert.ok(Core.analyze({...data,riskFreeAnnual:.1}).sharpe<result.sharpe);
 assert.ok(Number.isNaN(result.rows.find(row=>row.key==='__costs__').sharpe));
 assert.throws(()=>Core.analyze({...data,riskFreeAnnual:-1}),/libre de riesgo/);
 assert.ok(Number.isNaN(Finance.sharpe(Array(200).fill(.01),'M',rf)));
});
test('a diversifier may contribute negatively to risk without negative investment weights',()=>{
 const data=fixture({rebalance:'period'});data.returns.B=data.returns.A.map(value=>-value);
 const path=Finance.portfolioPath(data.keys.map(ticker=>({ticker,weight:data.weights[ticker]})),data.dates,data.returns,data.settings);let price=100;data.series=data.dates.map((date,i)=>({date,price:i?price*=1+path[i-1]:price}));
 const result=Core.analyze(data);assert.ok(result.rows.find(row=>row.key==='B').riskShare<0);assert.ok(result.rows.find(row=>row.key==='A').riskShare>1);
});
test('flat portfolio has zero volatility and drawdown, not a fictitious 100% risk split',()=>{
 const data=fixture({rebalance:'period'},72);data.weights={A:.5,B:.5};data.returns.A=data.returns.A.map((_,i)=>i%2?.25:-.25);data.returns.B=data.returns.A.map(value=>-value);data.series=data.dates.map(date=>({date,price:100}));
 const result=Core.analyze(data);assert.equal(result.volatility,0);assert.equal(result.maxDrawdown,0);assert.equal(result.drawdownFrom,null);for(const row of result.rows){assert.equal(row.riskContribution,0);assert.ok(Number.isNaN(row.riskShare));}
 for(const h of result.horizons)close(result.rows.reduce((sum,row)=>sum+row.horizons.find(item=>item.months===h.months).contribution,0),0);
});
test('unavailable horizons remain unavailable and an inconsistent path is rejected',()=>{
 const data=fixture({},6);assert.deepEqual(Core.analyze(data).horizons.map(h=>h.months),[1,3]);
 data.series[3].price*=1.1;assert.throws(()=>Core.analyze(data),/no coincide/);
 assert.throws(()=>Core.analyze({...fixture(),returns:{A:[.1],B:[.2]}}),/histórico común/);
});
test('daily frequency and a single asset reconcile independently of rebalancing choice',()=>{
 const dates=Array.from({length:270},(_,i)=>new Date(Date.UTC(2025,0,i+1))),returns={A:dates.slice(1).map((_,i)=>.001+.01*Math.sin(i))};let price=100;
 const data={keys:['A'],weights:{A:1},dates,returns,series:dates.map((date,i)=>({date,price:i?price*=1+returns.A[i-1]:price})),frequency:'D',horizons,settings:{rebalance:'monthly',costBps:10}};
 const result=Core.analyze(data),row=result.rows[0];close(row.volatility,result.volatility);close(row.maxDrawdown,result.maxDrawdown);for(const h of row.horizons)close(h.mean,h.contribution);
});
