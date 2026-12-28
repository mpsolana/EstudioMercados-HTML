const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),vendor=path.join(root,'assets/vendor/local');
const manifest=JSON.parse(fs.readFileSync(path.join(vendor,'manifest.json'),'utf8'));
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    try{
        const page=await browser.newPage({viewport:{width:1500,height:950}});
        const errors=[];page.on('pageerror',error=>errors.push(error.message));
        await page.route('https://**/*',route=>{
            const url=route.request().url();
            const file=url==='https://cdn.tailwindcss.com'?'tailwind.js':manifest.find(entry=>entry.url===url)?.file;
            return file?route.fulfill({path:path.join(vendor,file)}):route.abort();
        });
        await page.goto(pathToFileURL(path.join(root,'dist/web/index.html')).href);
        const january=await page.evaluate(()=>{
            const monthly=[
                [0,11,100],[1,0,110],[1,11,110],[2,0,99],[2,11,99],[3,0,99]
            ].map(([offset,month,price])=>({date:new Date(2020+offset,month,26),price}));
            return calculateSeasonality(monthly,'M').months[0];
        });
        assert.equal(january.positive,1);
        assert.equal(january.count,3);
        assert.equal(january.rate,1/3);
        assert.ok(Math.abs(january.dispersion-.1)<1e-10);
        assert.ok(Math.abs(january.min+.1)<1e-10&&Math.abs(january.max-.1)<1e-10&&Math.abs(january.mean)<1e-10);

        const initial=await page.evaluate(async()=>{
            switchSection('individual');document.getElementById('resultsArea').classList.remove('hidden');switchTab('seasonality');
            const history=Array.from({length:1100},(_,i)=>({date:new Date(2020,0,i+1),price:100+i/20+Math.sin(i/15)*8}));
            await renderSeasonalityCharts(calculateSeasonality(history,'D'));
            return ['weeklyChart','monthlyChart','quarterlyChart'].map(id=>document.getElementById(id).data[0].y);
        });
        await page.locator('#seasonalityRangeToggle').check();
        await page.waitForFunction(()=>['weeklyChart','monthlyChart','quarterlyChart'].every(id=>document.getElementById(id).data?.[2]?.yaxis==='y2'));
        const details=await page.evaluate(()=>['weeklyChart','monthlyChart','quarterlyChart'].map(id=>{
            const chart=document.getElementById(id);
            return {mean:chart.data[0].y,range:chart.data[0].error_y.visible,dispersions:chart.data[1].y,
                success:chart.data[2].y,counts:chart.data[2].customdata,annotations:chart.layout.annotations.length,
                dispersionBetween:chart.layout.yaxis3.domain[0]>chart.layout.yaxis2.domain[1]&&chart.layout.yaxis3.domain[1]<chart.layout.yaxis.domain[0]};
        }));
        details.forEach((chart,i)=>{
            assert.equal(chart.range,true);
            assert.ok(chart.annotations>0&&chart.dispersionBetween);
            chart.dispersions.forEach((value,j)=>{if(chart.counts[j]?.[3]<2)assert.equal(value,null);});
            assert.deepEqual(chart.mean,initial[i]);
            chart.success.forEach((value,j)=>{if(value!==null)assert.equal(value,chart.counts[j][2]/chart.counts[j][3]);});
        });
        if(process.env.GP_SEASONALITY_SCREENSHOT){
            const monthly=page.locator('#monthlyChart');
            await monthly.evaluate(async el=>{el.style.width='510px';await Plotly.Plots.resize(el);});
            await monthly.screenshot({path:process.env.GP_SEASONALITY_SCREENSHOT,timeout:5000});
        }
        await page.locator('#seasonalityRangeToggle').uncheck();
        await page.waitForFunction(()=>['weeklyChart','monthlyChart','quarterlyChart'].every(id=>document.getElementById(id).data?.length===1));
        assert.deepEqual(await page.evaluate(()=>['weeklyChart','monthlyChart','quarterlyChart'].map(id=>document.getElementById(id).data[0].y)),initial);
        assert.deepEqual(errors,[]);
        console.log('Seasonality range, positive sample share and mean-only toggle verified in the Mercados web build.');
    }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
