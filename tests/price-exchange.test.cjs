const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const core=require('../assets/price-exchange-core.js');
const payload=()=>({format:'gp-public-prices',version:1,series:[{ticker:'ABC',name:'Activo público',currency:'USD',priceType:'adjusted-close',points:[['2025-01-01',100],['2025-02-01',105]]}]});
test('public price boundary rejects malformed data and preserves currency and adjusted-price semantics',()=>{
 const series=core.validate(payload());assert.equal(series.get('ABC').metadata.currency,'USD');assert.equal(series.get('ABC').metadata.priceType,'adjusted-close');
 const pence=payload();pence.series[0].currency='GBp';assert.equal(core.validate(pence).get('ABC').metadata.currency,'GBp');
 for(const change of [p=>p.version=2,p=>p.series[0].currency='',p=>p.series[0].ticker='https://example.com',p=>p.series[0].points[1][0]='2025-02-30',p=>p.series[0].points[1][0]='2024-12-01',p=>p.series[0].points[1][1]=NaN,p=>p.series.push(p.series[0])]){const p=payload();change(p);assert.throws(()=>core.validate(p));}
});
test('private provider has no network fallback and imports are atomic',async()=>{
 const context=vm.createContext({PriceExchangeCore:core,Date,Map,Error,Number,String,globalAssetsData:{},fetch:()=>{throw Error('Network must never be reached');}});
 vm.runInContext(fs.readFileSync(require.resolve('../assets/local-market-data.js'),'utf8')+';globalThis.provider=MarketData;',context);
 const file=value=>({size:100,text:async()=>JSON.stringify(value)});
 await context.provider.importFile(file(payload()));
 assert.equal((await context.provider.prices('ABC','2025-01-01','2025-02-01')).length,2);
 const broken=payload();broken.series[0].currency='';await assert.rejects(()=>context.provider.importFile(file(broken)));
 assert.equal((await context.provider.prices('ABC','2025-01-01','2025-02-01')).length,2);
 await assert.rejects(()=>context.provider.prices('UNKNOWN','2025-01-01','2025-02-01'),/No hay precios importados/);
 await assert.rejects(()=>context.provider.prices('ABC','2025-01-30','2025-02-01'),/dos precios/);
});
