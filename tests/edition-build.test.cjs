const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {build}=require('../scripts/edition-builder.cjs');
test('public artifact excludes private sections and implementation, private artifact excludes online transports',()=>{
 const web=build('web'),local=build('local');
 for(const name of ['section-panel','SharedData','OverviewPanel','createWritable','showDirectoryPicker','fundUniverseFileInput','aggregatePositionsFileInput','portfolioExcelInput'])assert.ok(!web.html.includes(name),name);
 assert.ok(web.html.includes('section-individual'));assert.ok(web.html.includes('publicPortfolioRoot'));assert.ok(web.assets.has('assets/public-market-catalog.js'));
 assert.ok(!/type="file"/.test(web.html));
 for(const file of ['assets/overview-panel.js','assets/shared-data.js','assets/workbook-source-patch.js','assets/gdc-model.js','assets/committee-transfer-core.js','assets/aggregate-model-transfer.js'])assert.ok(!web.assets.has(file));
 for(const file of ['assets/market-data.js','assets/market-intelligence.js','assets/world-pe-view.js','assets/individual-valuation.js'])assert.ok(!local.assets.has(file));
 assert.ok(local.assets.has('assets/excel-analysis.js'));assert.ok(!local.assets.has('assets/local-market-data.js'));assert.ok(!local.assets.has('assets/price-exchange-core.js'));assert.ok(local.assets.has('assets/vendor/local/pdfmake.min.js'));assert.ok(local.html.includes("connect-src 'none'"));
 for(const name of ['gpPriceFile','Históricos públicos importados','id="tab-vix"','id="tab-rates"','id="tab-correlation"','id="tab-oil"'])assert.ok(!local.html.includes(name),name);
 for(const id of ['id="section-mercados"','id="section-macro"','id="section-valoraciones"'])assert.ok(!local.html.includes(id));
 for(const artifact of [web,local])for(const script of artifact.html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(script[1]);
});
