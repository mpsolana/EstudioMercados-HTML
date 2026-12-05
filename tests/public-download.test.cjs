const test=require('node:test'),assert=require('node:assert/strict'),{sample}=require('../assets/public-download-core.js');
test('download sampling uses actual last closes, never calendar labels or average prices',()=>{
 const points=[['2025-12-31',100],['2026-01-02',102],['2026-01-30',105],['2026-02-27',103],['2026-03-30',106],['2026-03-31',107],['2026-04-02',108]].map(([date,price])=>({date:new Date(date),price}));
 const values=f=>sample(points,f).map(p=>[p.date.toISOString().slice(0,10),p.price]);
 assert.deepEqual(values('quarterly'),[['2025-12-31',100],['2026-03-31',107],['2026-04-02',108]]);
 assert.deepEqual(values('annual'),[['2025-12-31',100],['2026-04-02',108]]);
 assert.deepEqual(values('monthly'),[['2025-12-31',100],['2026-01-30',105],['2026-02-27',103],['2026-03-31',107],['2026-04-02',108]]);
 assert.deepEqual(values('weekly'),[['2026-01-02',102],['2026-01-30',105],['2026-02-27',103],['2026-04-02',108]]);
 assert.equal(values('daily').length,7);assert.throws(()=>sample(points,'unknown'),/Frecuencia/);assert.equal(points.length,7);
});
test('download sampling sorts dates, rejects invalid prices and does not invent observations',()=>{
 const data=[{date:'2026-01-02',price:5},{date:'2026-01-01',price:3},{date:'2026-01-02',price:6},{date:'bad',price:7},{date:'2026-01-03',price:0}];
 assert.deepEqual(sample(data,'daily').map(p=>p.price),[3,6]);assert.deepEqual(sample([],'monthly'),[]);
});
