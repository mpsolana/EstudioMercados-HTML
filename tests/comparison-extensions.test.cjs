const {test}=require('node:test'),assert=require('node:assert/strict'),core=require('../assets/comparison-extensions-core.js');
test('peer ranges exclude selected ISIN, duplicates and missing metrics',()=>{
 const records=Array.from({length:7},(_,i)=>({isin:'ID'+i,ret1:i,ret3:i===6?NaN:i}));records.push({...records[2],ret1:900});
 const ranges=core.ranges(records,['ret1','ret3'],['ID0']);
 assert.equal(ranges[0].count,6);assert.deepEqual(ranges[0].values,[1.25,2.25,3.5,4.75,5.75]);
 assert.equal(ranges[1].count,5);assert.equal(ranges[1].values[2],3);
 assert.equal(core.ranges(records,['ret1'],['ID0','ID1','ID2'])[0].values,null);
});
test('calendar date uses previous close and actual latest observation without mutating source',()=>{
 const points=[{date:new Date(2026,0,9),price:100},{date:new Date(2026,0,12),price:110},{date:new Date(2026,0,14),price:120}];
 const snapshot=JSON.stringify(points),result=core.sinceDate(points,'2026-01-11');
 assert.ok(Math.abs(result.value-.2)<1e-12);assert.equal(result.base,'2026-01-09');assert.equal(result.end,'2026-01-14');
 assert.equal(core.sinceDate(points,'2026-01-14').value,0);
 assert.equal(core.sinceDate(points,'2026-01-08').value,null);assert.equal(core.sinceDate(points,'2026-01-15').value,null);
 assert.equal(core.sinceDate(points,'2026-02-30').value,null);assert.equal(core.sinceDate([],'2026-01-11').value,null);
 assert.equal(JSON.stringify(points),snapshot);
});
test('zero/negative prices and malformed dates cannot become a fabricated return',()=>{
 const result=core.sinceDate([{date:'2026-01-01',price:0},{date:'2026-01-02',price:100},{date:'2026-01-03',price:105}],'2026-01-01');
 assert.equal(result.value,null);assert.equal(core.validDate('2024-02-29'),true);assert.equal(core.validDate('2025-02-29'),false);
});
