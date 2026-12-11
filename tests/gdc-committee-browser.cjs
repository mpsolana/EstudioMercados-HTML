const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const os=require('node:os');
const fs=require('node:fs');

(async()=>{
    const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'});
    try{
        const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
        await page.goto(pathToFileURL(path.resolve(__dirname,'../local.html')).href);
        await page.waitForFunction(()=>document.querySelector('#gdcAllocationSummary')&&typeof GdcModel!=='undefined');
        await page.evaluate(()=>{
            switchSection('cartera');
            const funds=[{isin:'AAA',name:'RF Europa A',category:'EUR Government Bond',score:3.1,ter:.35},{isin:'BBB',name:'RV Global B',category:'Global Equity',score:3.5,ter:.65}];
            fundUniverseState={records:funds,isinIndex:new Map(funds.map(item=>[item.isin,item]))};
            GdcModel.state.models=ModelPortfolioCore.parseGrid([['Categoría','Subcategoría','Prudente','Decidido'],['RF EUR','EUR Government Bond',70,40],['RV Global','Global Equity',30,60]]);
            GdcModel.state.models.forEach(portfolio=>{portfolio.rows[0].proposedPositions=[{isin:'AAA',share:100}];portfolio.rows[1].proposedPositions=[{isin:'BBB',share:100}];});
            GdcModel.state.benchmarkMeta={BA:{name:'Índice RF',assetClass:'RF EUR'},BB:{name:'Índice RV',assetClass:'RV Global'}};
            GdcModel.state.source='Prueba visual';GdcModel.state.views={'rf eur':{view:'UW',comment:'Duración corta'},'rv global':{view:'OW',comment:'Preferencia por RV'}};
            GdcModel.render();PortfolioWorkspace.scope='model';portfolioWorkflowRefresh();
        });
        const summary=page.locator('#gdcAllocationSummary');
        await summary.waitFor({state:'visible'});
        if(await summary.locator('text=Fondos en cartera').count()!==1||await page.locator('.gdc-view-ow').count()<1||await page.locator('.gdc-view-uw').count()<1)throw new Error('Faltan métricas o indicadores de view.');
        await summary.screenshot({path:path.join(os.tmpdir(),'gdc-committee-summary.png')});
        await page.locator('#gdcCommitteeReport').click();
        if(await page.locator('.gdc-sticky').evaluate(node=>getComputedStyle(node).position)!=='static')throw new Error('El encabezado fijo tapa el informe abierto.');
        const frame=page.frameLocator('#gdcReportPreview iframe');
        await frame.locator('text=Resumen de perfiles').first().waitFor({timeout:20000});
        if(await frame.locator('text=Fondos finales').count()!==2)throw new Error('El informe no incluye los dos perfiles.');
        await frame.locator('.report').screenshot({path:path.join(os.tmpdir(),'gdc-committee-report.png')});
        const [download]=await Promise.all([page.waitForEvent('download',{timeout:90000}),page.locator('#gdcCommitteePdf').click()]);
        const pdf=path.join(os.tmpdir(),'gdc-committee-test.pdf');await download.saveAs(pdf);
        if(fs.statSync(pdf).size<1500)throw new Error('El PDF del comité está vacío.');
        for(const mode of ['GDC','GICI']){
            await page.locator(`[data-gdc-mode="${mode}"]`).click();
            await page.evaluate(()=>{
                const row=GdcModel.state.models[0].rows[0];
                GdcModel.state.selected=0;
                row.currentPortfolioWeight=row.portfolioWeight=70;
                GdcModel.state.models[0].rows[1].portfolioWeight=30;
                const records=[
                    {isin:'ES0000000001',name:'Fondo principal',category:'EUR Government Bond',score:3,ter:.3},
                    {isin:'ES0000000002',name:'Fondo a retirar',category:'EUR Government Bond',score:2,ter:.4},
                    {isin:'ES0000000003',name:'Fondo en seguimiento',category:'EUR Government Bond',score:2.5,ter:.5}
                ];
                fundUniverseState={records,isinIndex:new Map(records.map(fund=>[fund.isin,fund]))};
                row.currentPositions=[{isin:records[0].isin,share:60},{isin:records[1].isin,share:40},{isin:records[2].isin,share:0}];
                row.proposedPositions=row.currentPositions.map(item=>({...item}));
                row.keepCurrent=true;
                GdcModel.render();
            });
            await page.locator('[data-gdc-portfolio-weight="0"]').fill('75');
            await page.locator('[data-gdc-portfolio-weight="0"]').dispatchEvent('change');
            await page.waitForFunction(()=>document.querySelector('#gdcCategoryChanges')?.data?.[1]?.x?.[0]===75);
            assert.deepEqual(await page.locator('#gdcCategoryChanges').evaluate(chart=>chart.data.map(series=>series.x[0])),[70,75]);
            assert.deepEqual(await page.locator('#gdcFundChanges').evaluate(chart=>chart.data.map(series=>series.x[0])),[42,45]);
            assert.equal(await page.locator('.gdc-current-position').first().locator('[data-gdc-current-weight="0:0"],[data-gdc-score-class="ES0000000001"]').count(),2);
            assert.equal((await page.locator('[data-gdc-final-weight="0:0"]').innerText()).trim(),'45.00%');
            await page.locator('[data-gdc-remove="0:1"]').click();
            assert.deepEqual(await page.evaluate(()=>GdcModel.state.models[0].rows[0].currentPositions.map(item=>[item.isin,item.share])),[['ES0000000001',100],['ES0000000003',0]]);
            assert.doesNotMatch(await page.locator('[data-gdc-current="0"]').inputValue(),/ES0000000002/);
            assert.equal((await page.locator('[data-gdc-final-weight="0:0"]').innerText()).trim(),'75.00%');
            if(process.env.GDC_SCREENSHOT_DIR&&mode==='GDC'){
                await page.locator('#gdcBody > tr').first().screenshot({path:path.join(process.env.GDC_SCREENSHOT_DIR,'gdc-editor-v23.png')});
                await page.locator('#gdcPositionChanges').screenshot({path:path.join(process.env.GDC_SCREENSHOT_DIR,'gdc-cambios-v23.png')});
                await page.setViewportSize({width:390,height:844});
                await page.waitForFunction(()=>document.querySelector('#gdcFundChanges')._fullLayout?.width<400);
                const dimensions=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth,charts:document.querySelector('#gdcPositionChanges').getBoundingClientRect().width}));
                assert.ok(dimensions.charts<=dimensions.viewport,JSON.stringify(dimensions));
                await page.setViewportSize({width:1440,height:900});
            }
            const rationale=`Aporta diversificación en ${mode}`;
            await page.locator('[data-gdc-rationale="0:0"]').fill(rationale);
            await page.locator('[data-gdc-rationale="0:1"]').fill('Reserva para próxima revisión');
            await page.locator('#gdcReport').click();
            await page.frameLocator('#gdcReportPreview iframe').getByText(rationale,{exact:true}).waitFor();
            const profileText=await page.frameLocator('#gdcReportPreview iframe').locator('body').innerText();
            assert.doesNotMatch(profileText,/ES0000000003|Reserva para próxima revisión/);
            const committeeHtml=await page.evaluate(()=>GdcModel.committeeReportHtml());
            assert.ok(committeeHtml.includes(rationale));
            assert.doesNotMatch(committeeHtml,/ES0000000003|Reserva para próxima revisión/);
            if(mode==='GICI'){
                const [profilePdf]=await Promise.all([page.waitForEvent('download',{timeout:90000}),page.locator('#gdcPdf').click()]);
                assert.equal(await profilePdf.failure(),null);
            }
            const excel=await page.evaluate(async (mode)=>{
                const current=GdcModel.exportExcel({returnWorkbook:true,includeHistory:false});
                const role=mode.toLowerCase(),name=mode+' prueba.xlsx';
                // Simulate an existing workbook whose editor sheets predate the rationale columns.
                const source=XLSX.utils.book_new();
                for(const sheet of ['Carteras Modelo','Asignacion',mode+' Estado',mode+' Edicion','Tipo Modelo']){
                    const rows=XLSX.utils.sheet_to_json(current.Sheets[sheet],{header:1});
                    if([mode+' Estado',mode+' Edicion'].includes(sheet)){const column=rows[0].indexOf('Racional del fondo');rows.forEach(row=>row.splice(column,1));}
                    XLSX.utils.book_append_sheet(source,XLSX.utils.aoa_to_sheet(rows),sheet);
                }
                let bytes=new Uint8Array(XLSX.write(source,{type:'array',bookType:'xlsx'})),writes=0;
                const handle={name,queryPermission:async()=> 'granted',requestPermission:async()=> 'granted',
                    getFile:async()=>new File([bytes],name,{lastModified:1700000000000+writes}),
                    createWritable:async()=>({write:async data=>{bytes=new Uint8Array(data);},close:async()=>{writes++;}})
                };
                await SharedData.register(role,await handle.getFile());
                SharedData.state.loaded[role].handle=handle;
                await SharedData.saveModel();
                const saved=XLSX.read(bytes,{type:'array',cellNF:true});
                const stateRows=XLSX.utils.sheet_to_json(saved.Sheets[mode+' Estado']);
                GdcModel.loadPriorWorkbook(saved);
                const row=GdcModel.state.models[0].rows[0];
                return {writes,stateRows,positions:row.proposedPositions,baseline:row.currentPortfolioWeight,weight:row.portfolioWeight};
            },mode);
            assert.equal(excel.writes,1);
            assert.equal(excel.baseline,70);
            assert.equal(excel.weight,75);
            assert.deepEqual(excel.positions.map(item=>[item.isin,item.share,item.rationale]),[['ES0000000001',100,rationale],['ES0000000003',0,'Reserva para próxima revisión']]);
            assert.ok(excel.stateRows.some(row=>row.ISIN==='ES0000000003'&&row['Peso dentro categoria (%)']===0));
        }
        process.stdout.write(`GDC committee UI and PDF OK: ${pdf}\n`);
    }finally{await browser.close();}
})().catch(error=>{process.stderr.write(`${error.stack}\n`);process.exitCode=1;});
