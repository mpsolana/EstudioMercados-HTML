const test=require('node:test'),assert=require('node:assert/strict'),catalog=require('../assets/public-catalog-core.js'),portfolio=require('../assets/public-portfolio-core.js');
test('public catalog joins names, types and categories to Yahoo tickers by ISIN and never by row order',()=>{
 const categories=[[],['ISIN','Instrumento','Tipo Activo','TIPO ACTIVO +'],['ES0000000001','Nombre correcto','RV','RV GLOBAL'],['ES0000000002','Bonos','RF','RF EUROPA']];
 const result=catalog.parse(categories,[['ISIN','Ticker Yahoo'],['ES0000000002','BBB'],['ES0000000001','aaa'],['ES0000000003','CCC']]);
 assert.deepEqual(result.items.map(item=>[item.s,item.n,item.category]),[['BBB','Bonos','RF EUROPA'],['AAA','Nombre correcto','RV GLOBAL']]);assert.equal(result.issues.length,1);
 assert.throws(()=>catalog.sheets(['Categorización','Yahoo tickers','Control DNI & TEST']),/otras hojas/);
 assert.equal(catalog.sheets(['Categorización','Yahoo tickers']).categories,'Categorización');
 assert.equal(catalog.sheets(['Categorización','Yahoo finance','Renta fija','Limites RV','Fondos Santalucia','Criterios de clasificación']).yahoo,'Yahoo finance');
 const date=new Date();assert.equal(catalog.hasPrices([{date,price:1},{date,price:NaN}]),false);
});
test('public catalog reports contradictory proxies and collapses shared tickers without double counting',()=>{
 const categories=[['ISIN','Nombre','Categoría'],['ES0000000001','Clase A','RF'],['ES0000000002','Clase B','RV']],mapping=[['ISIN','Ticker Yahoo'],['ES0000000001','AAA'],['ES0000000002','AAA']];
 const result=catalog.parse(categories,mapping);assert.equal(result.items.length,1);assert.equal(result.items[0].category,'Categorías múltiples');assert.equal(result.items[0].isins.length,2);
 assert.throws(()=>catalog.parse(categories,[...mapping,['ES0000000001','BBB']]),/más de un ticker/);
});
test('ad hoc portfolio weights must total 100 and currency conversion preserves minor units and uses only prior FX',()=>{
 assert.throws(()=>portfolio.entries([{ticker:'AAA',weight:60},{ticker:'BBB',weight:20}]),/80.00/);
 assert.throws(()=>portfolio.entries([{ticker:'AAA',weight:50},{ticker:'AAA',weight:50}]),/repetidos/);
 assert.equal(portfolio.entries([{ticker:'AAA',weight:100}])[0].weight,1);
 const series=[{date:new Date('2026-01-05'),price:10000}],fx=[{date:new Date('2026-01-02'),price:1.2},{date:new Date('2026-01-06'),price:8}];
 assert.equal(portfolio.convert(series,'GBp','EUR',fx)[0].price,120);
 assert.throws(()=>portfolio.convert(series,'USD','EUR',[{date:new Date('2026-01-06'),price:1}]),/Falta cambio/);
 assert.throws(()=>portfolio.convert(series,'USD','EUR',[{date:new Date('2025-01-02'),price:1}]),/Falta cambio/);
});
