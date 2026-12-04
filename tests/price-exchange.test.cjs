const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const core=require('../assets/price-exchange-core.js');
const payload=()=>({format:'gp-public-prices',version:1,series:[{ticker:'ABC',name:'Activo público',currency:'USD',priceType:'adjusted-close',points:[['2025-01-01',100],['2025-02-01',105]]}]});
test('public price boundary rejects malformed data and preserves currency and adjusted-price semantics',()=>{
 const series=core.validate(payload());assert.equal(series.get('ABC').metadata.currency,'USD');assert.equal(series.get('ABC').metadata.priceType,'adjusted-close');
 const pence=payload();pence.series[0].currency='GBp';assert.equal(core.validate(pence).get('ABC').metadata.currency,'GBp');
 for(const change of [p=>p.version=2,p=>p.series[0].currency='',p=>p.series[0].ticker='https://example.com',p=>p.series[0].points[1][0]='2025-02-30',p=>p.series[0].points[1][0]='2024-12-01',p=>p.series[0].points[1][1]=NaN,p=>p.series.push(p.series[0])]){const p=payload();change(p);assert.throws(()=>core.validate(p));}
});
test('Excel analysis uses the latest loaded workbook, respects dates and has no price-provider fallback',()=>{
 const points=[{date:new Date('2025-01-01'),price:100},{date:new Date('2025-02-01'),price:105},{date:new Date('2025-03-01'),price:110}];
 const context=vm.createContext({window:{masterPriceSeries:{ABC:{data:points.map(p=>({...p,price:1}))}}},loadedPortfolio:{priceSeries:{ABC:{data:points}}},FinanceCore:require('../assets/finance-core.js'),document:{addEventListener(){}},Date,fetch:()=>{throw Error('Network must never be reached');}});
 vm.runInContext(fs.readFileSync(require.resolve('../assets/excel-analysis.js'),'utf8')+';globalThis.analysis=ExcelAnalysis;',context);
 assert.equal(context.analysis.series('ABC','2025-01-01','2025-02-01').length,2);
 assert.equal(context.analysis.series('ABC','2025-01-01','2025-02-01')[0].price,100);
 assert.throws(()=>context.analysis.series('UNKNOWN','2025-01-01','2025-02-01'),/Maestro Excel/);
 assert.throws(()=>context.analysis.series('ABC','2025-01-30','2025-02-01'));
});
