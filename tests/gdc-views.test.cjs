const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const Model=require('../assets/model-portfolio-core.js');
const AnalysisCore=require('../assets/analysis-core.js');
const FinanceCore=require('../assets/finance-core.js');
const QualityCore=require('../assets/quality-core.js');

function loadModel(){
    let exported,plot;
    const xlsx={utils:{sheet_to_json:(sheet,options={})=>{if(options.header!==1||!sheet.length||Array.isArray(sheet[0]))return sheet;const headers=[...new Set(sheet.flatMap(row=>Object.keys(row)))];return [headers,...sheet.map(row=>headers.map(key=>row[key]))];},encode_cell:({r,c})=>{let col='';for(let n=c+1;n;n=Math.floor((n-1)/26))col=String.fromCharCode(65+(n-1)%26)+col;return col+(r+1);},book_new:()=>({sheets:{}}),aoa_to_sheet:grid=>grid,book_append_sheet:(book,sheet,name)=>{book.sheets[name]=sheet;}},writeFile:(book,name)=>{exported={book,name};}};
    const context={ModelPortfolioCore:Model,AnalysisCore,FinanceCore,QualityCore,fundUniverseState:{records:[],isinIndex:new Map()},loadedPortfolio:{benchCategories:{}},
        XLSX:xlsx,window:{XLSX:xlsx,Plotly:{},innerWidth:1200},FinancialVisuals:{newPlot:async(...args)=>{plot=args;}},
        findSheet:(book,names)=>book.SheetNames.find(name=>names.some(candidate=>candidate.toLowerCase()===name.toLowerCase()))||null,
        sheetRows:(book,name)=>{const rows=book.Sheets[name];if(!Array.isArray(rows?.[0]))return rows;const [header,...body]=rows;return body.map(cells=>Object.fromEntries(header.map((key,index)=>[String(key).toLowerCase(),cells[index]])));},
        firstValue:(row,keys)=>keys.map(key=>row[key.toLowerCase()]).find(value=>value!==undefined&&value!==null&&value!=='')??null,
        benchmarkCategorySheetToMap:()=>({}),benchmarkSheetToSeriesMap:()=>({}),
        normalizeIsin:value=>String(value||'').trim().toUpperCase(),parseNumber:value=>Number(value),escapeHtml:value=>String(value)};
    const gdc=vm.runInNewContext(fs.readFileSync(require.resolve('../assets/gdc-model.js'),'utf8')+'\nGdcModel',context);
    gdc.lastExport=()=>exported;gdc.lastPlot=()=>plot;gdc.universe=context.fundUniverseState;return gdc;
}

test('the monthly workbook restores the latest view and still loads position weights',()=>{
    const gdc=loadModel();
    const sheets={
        'Carteras Modelo':[['Categoria','Subcategoria','Prudente','Decidido'],['RF EUR','EUR Government Bond',70,40],['RV Global','Global Equity',30,60]],
        'Asignacion':[{modelo:'Prudente','categoria gdc':'RF EUR','peso cartera (%)':65,'tipo activo':'RF'}],
        'GDC Estado':[{modelo:'Prudente','categoria gdc':'RF EUR',isin:'A','peso dentro categoria (%)':80},{modelo:'Prudente','categoria gdc':'RF EUR',isin:'B','peso dentro categoria (%)':20}],
        'GDC Views':[{fecha:'2026-08-20','categoria gdc':'RV Global',vista:'Neutral',comentario:'Sin cambios'},
            {fecha:'2026-09-20','categoria gdc':'RV Global',vista:' ow ',comentario:'Racional mensual'},
            {fecha:'2026-09-20','categoria gdc':'RF EUR',vista:'UW',comentario:'Duración'}],
        'GDC Expected':[{tipo:'PARAMETRO','tasa libre riesgo (%)':2.5},{tipo:'INDICE',ticker:'BENCH1','retorno esperado (%)':6,'riesgo esperado (%)':9}],
        'GDC RF':[{tipo:'INDICE',identificador:'BENCH1','duracion modificada (anos)':4,'ytm (%)':3.2},{tipo:'FONDO',identificador:'A','duracion modificada (anos)':3.5,'ytm (%)':3.8}]
    };
    const workbook={SheetNames:Object.keys(sheets),Sheets:sheets};
    const result=gdc.loadPriorWorkbook(workbook);
    assert.equal(result.positions,2);
    assert.equal(gdc.state.previousViewDate,'2026-09-20');
    assert.equal(gdc.state.views['rv global'].view,'OW');
    assert.equal(gdc.state.views['rv global'].comment,'Racional mensual');
    assert.equal(gdc.state.viewHistory.length,3);
    assert.equal(gdc.state.models[0].rows[0].portfolioWeight,65);
    assert.equal(gdc.state.riskFreePct,2.5);
    assert.equal(gdc.state.expected.BENCH1.returnPct,6);
    assert.equal(gdc.state.rfMetrics['F:A'].duration,3.5);
    gdc.state.committeeDate='2026-10-20';
    gdc.exportExcel();
    const exported=gdc.lastExport();
    assert.equal(exported.name,'GDC_comite_2026-10-20.xlsx');
    assert.ok(exported.book.sheets['GDC Expected'].some(row=>row[1]==='BENCH1'&&row[2]===6&&row[3]===9));
    assert.ok(exported.book.sheets['GDC RF'].some(row=>row[1]==='A'&&row[2]===3.5&&row[3]===3.8));
    assert.deepEqual(Array.from(gdc.state.models[0].rows[0].currentPositions,item=>item.share),[80,20]);
    const legacy={SheetNames:workbook.SheetNames.filter(name=>!['GDC Views','GDC Expected','GDC RF'].includes(name)),Sheets:sheets};
    gdc.loadPriorWorkbook(legacy);
    assert.equal(gdc.state.previousViewDate,'');
    assert.equal(Object.keys(gdc.state.views).length,0);
    assert.equal(Object.keys(gdc.state.expected).length,0);
    assert.equal(Object.keys(gdc.state.rfMetrics).length,0);
});
test('forecast chart uses annual percent axes and signed Sharpe bubble sizes',async()=>{
    const gdc=loadModel();
    gdc.state.expected={A:{returnPct:8,riskPct:10},B:{returnPct:-2,riskPct:10},C:{returnPct:3,riskPct:0}};
    gdc.state.benchmarkMeta={A:{name:'Indice global',assetClass:'RV Global'},B:{name:'Indice bonos',assetClass:'RF EUR'},C:{name:'Indice monetario',assetClass:'Monetario EUR'}};
    gdc.state.riskFreePct=2;
    assert.equal(await gdc.plotForecast({id:'gdcForecastChart',textContent:''}),true);
    const [,traces,layout]=gdc.lastPlot();
    assert.equal(layout.xaxis.title,'Rentabilidad esperada anual (%)');
    assert.equal(layout.yaxis.title,'Riesgo esperado anual (%)');
    const positive=traces.find(item=>item.name==='Sharpe positivo'),negative=traces.find(item=>item.name==='Sharpe no positivo'),missing=traces.find(item=>item.name==='Sharpe no calculable');
    assert.equal(positive.x[0],8);assert.equal(positive.y[0],10);
    assert.equal(negative.x[0],-2);assert.equal(negative.y[0],10);
    assert.ok(positive.marker.size[0]>negative.marker.size[0]);
    assert.equal(missing.marker.symbol,'circle-open');
    assert.ok(missing.customdata[0][1]==='No calculable');
    assert.equal(positive.text[0],'RV Global');
    assert.equal(negative.text[0],'RF EUR');
    assert.equal(missing.customdata[0][3],'C');
    assert.ok(layout.yaxis.range[0]<0&&layout.yaxis.range[1]>10);
    assert.equal(layout.yaxis.tickvals[0],0);
    assert.ok(layout.yaxis.tickvals.every(value=>value>=0));
    assert.ok(layout.xaxis.range[0]<-2&&layout.xaxis.range[1]>8);
    assert.ok(traces.every(trace=>trace.cliponaxis===false));
    assert.equal(await gdc.plotForecast({id:'reportChart',textContent:''},true),true);
    assert.equal(gdc.lastPlot()[2].yaxis.range[0],layout.yaxis.range[0]);
});
test('the best equivalent class supplies score but never replaces the contracted TER',()=>{
    const gdc=loadModel();
    const funds=[
        {isin:'AAA',name:'Global Equity A EUR',fundId:'family-1',category:'Global Equity',currency:'EUR',manager:'Gestora',aum:500,score:1.2,ter:.8},
        {isin:'BBB',name:'Global Equity I EUR',fundId:'family-1',category:'Global Equity',currency:'EUR',manager:'Gestora',aum:500,score:3.4,ter:.25},
        {isin:'CCC',name:'Global Equity I USD',fundId:'family-1',category:'Global Equity',currency:'USD',manager:'Gestora',aum:500,score:3.8,ter:.2}
    ];
    gdc.universe.records=funds;gdc.universe.isinIndex=new Map(funds.map(item=>[item.isin,item]));
    const automatic=gdc.scoredFund('AAA');
    assert.equal(automatic.score,3.4);assert.equal(automatic.ter,.8);assert.equal(automatic.scoreClassIsin,'BBB');
    gdc.state.scoreClassByIsin.AAA='CCC';
    const manual=gdc.scoredFund('AAA');
    assert.equal(manual.score,3.8);assert.equal(manual.ter,.8);assert.equal(manual.scoreClassMatch,'revisar');
});
test('GICI has separate positions, zero-weight out-of-benchmark categories and its own workbook',()=>{
    const gdc=loadModel(),sheets={'Carteras Modelo':[['Categoria','Subcategoria','Prudente'],['RF EUR','EUR Government Bond',75],['RV Global','Global Equity',25]]};
    gdc.loadPriorWorkbook({SheetNames:Object.keys(sheets),Sheets:sheets});
    gdc.state.models[0].rows[0].currentPositions=[{isin:'AAA',share:100}];
    gdc.switchMode('GICI');
    assert.equal(gdc.state.models[0].rows[0].currentPositions.length,0);
    const out=gdc.state.models[0].rows.filter(row=>row.benchmarkTicker==='BMA'||row.benchmarkTicker==='BMC');
    assert.deepEqual(out.map(row=>row.weight),[0,0]);
    gdc.state.models[0].rows[0].currentPositions=[{isin:'BBB',share:100}];
    gdc.state.models[0].rows[0].keepCurrent=true;
    const funds=[{isin:'BBB',name:'Bond Retail EUR',fundId:'bond',category:'EUR Government Bond',currency:'EUR',manager:'Gestora',score:2,ter:.7},{isin:'REF',name:'Bond Inst EUR',fundId:'bond',category:'EUR Government Bond',currency:'EUR',manager:'Gestora',score:3,ter:.2}];
    gdc.universe.records=funds;gdc.universe.isinIndex=new Map(funds.map(item=>[item.isin,item]));
    gdc.state.scoreClassByIsin.BBB='REF';
    gdc.exportExcel();const exported=gdc.lastExport();
    assert.match(exported.name,/^GICI_comite_/);assert.ok(exported.book.sheets['GICI Estado']);assert.ok(!exported.book.sheets['GDC Estado']);
    assert.ok(exported.book.sheets['GICI Score'].some(row=>row[0]==='BBB'&&row[1]==='REF'&&row[4]===.7));
    gdc.switchMode('GDC');assert.equal(gdc.state.models[0].rows[0].currentPositions[0].isin,'AAA');
    gdc.switchMode('GICI');assert.equal(gdc.state.models[0].rows[0].currentPositions[0].isin,'BBB');
    const copy=loadModel(),book={SheetNames:Object.keys(exported.book.sheets),Sheets:exported.book.sheets};
    copy.switchMode('GICI');copy.loadPriorWorkbook(book);
    assert.equal(copy.state.models[0].rows[0].currentPositions[0].isin,'BBB');
    assert.equal(copy.state.models[0].rows.find(row=>row.generic==='RV OUT BENCH').benchmarkTicker,'BMA');
    assert.equal(copy.state.scoreClassByIsin.BBB,'REF');
});
test('committee report covers every profile and counts distinct funded ISINs',()=>{
    const gdc=loadModel(),sheets={'Carteras Modelo':[['Categoria','Subcategoria','Prudente','Decidido'],['RF EUR','EUR Government Bond',70,40],['RV Global','Global Equity',30,60]]};
    gdc.loadPriorWorkbook({SheetNames:Object.keys(sheets),Sheets:sheets});
    const funds=[{isin:'AAA',name:'Fondo A',score:3,ter:.5,category:'EUR Government Bond'},{isin:'BBB',name:'Fondo B',score:2,ter:.8,category:'Global Equity'}];
    gdc.universe.records=funds;gdc.universe.isinIndex=new Map(funds.map(item=>[item.isin,item]));
    gdc.state.models[0].rows[0].proposedPositions=[{isin:'AAA',share:100}];
    gdc.state.models[0].rows[1].proposedPositions=[{isin:'AAA',share:100}];
    gdc.state.models[1].rows[0].proposedPositions=[{isin:'AAA',share:100}];
    gdc.state.models[1].rows[1].proposedPositions=[{isin:'BBB',share:100}];
    gdc.state.views['rv global']={view:'OW',comment:'Mayor convicción'};
    assert.equal(gdc.fundCount(gdc.state.models[0]),1);
    assert.equal(gdc.fundCount(gdc.state.models[1]),2);
    const html=gdc.committeeReportHtml();
    assert.match(html,/Comité GDC · carteras modelo/);
    assert.match(html,/Prudente/);assert.match(html,/Decidido/);
    assert.match(html,/Mayor convicción/);assert.match(html,/Fondos finales/);
    assert.match(html,/ISIN distintos con peso positivo/);
    assert.match(html,/TER siempre corresponde al ISIN contratado/);
    gdc.switchMode('GICI');
    assert.match(gdc.committeeReportHtml(),/Comité GICI · carteras modelo/);
    assert.match(gdc.committeeReportHtml(),/RV OUT BENCH/);
});
