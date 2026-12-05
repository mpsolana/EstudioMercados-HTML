// Explicit opt-in: exercises the deployed public artifact with the real Yahoo adapter.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
(async()=>{
 if(process.env.RUN_LIVE_MARKETS!=='1'){console.log('Set RUN_LIVE_MARKETS=1 and LIVE_CATEGORY_FILE to run live visual checks.');return;}
 const root=path.resolve(__dirname,'..'),file=process.env.LIVE_CATEGORY_FILE;if(!file||!fs.existsSync(file))throw Error('Provide the existing category workbook in LIVE_CATEGORY_FILE.');
 const handler=(await import(pathToFileURL(path.join(root,'api/yahoo.js')).href)).default;
 const calls=[],server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/yahoo'){
   calls.push(url.searchParams.get('ticker'));req.query=Object.fromEntries(url.searchParams);res.status=code=>{res.statusCode=code;return res;};res.json=body=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(body));return res;};
   try{await handler(req,res);}catch(error){res.status(500).json({error:error.message});}return;
  }
  const asset=path.resolve(root,'dist/web','.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
  if(!asset.startsWith(path.join(root,'dist/web')+path.sep)||!fs.existsSync(asset)){res.statusCode=404;res.end();return;}
  res.setHeader('Content-Type',asset.endsWith('.js')?'application/javascript':asset.endsWith('.css')?'text/css':asset.endsWith('.png')?'image/png':asset.endsWith('.ico')?'image/x-icon':'text/html');res.end(fs.readFileSync(asset));
 });await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1100}}),errors=[];page.on('pageerror',error=>errors.push(error.message));
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/vendor/local/manifest.json')));
  await page.route('https://**/*',route=>{const url=route.request().url(),entry=manifest.find(item=>item.url===url||url.startsWith('https://cdn.tailwindcss.com/')&&item.file==='tailwind.js');return entry?route.fulfill({path:path.join(root,'assets/vendor/local',entry.file)}):route.continue();});
  await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'load'});
  await page.locator('button[onclick="loadMarketsData()"]').click();
  await page.waitForFunction(()=>/^(Datos de mercados cargados\.|Error cargando)/.test(document.getElementById('marketLoadingStatus').textContent),{},{timeout:240000});
  const classes=await page.evaluate(()=>({expected:assetClasses.map(item=>item.s),available:getMarketItems('assets',globalAssetsData).map(item=>item.s),status:document.getElementById('assetClassesLoadStatus').textContent}));
  assert.ok(classes.available.includes('IWDA.L'),classes.status);assert.ok(classes.available.includes('XEON.DE'),classes.status);
  assert.equal(await page.locator('#assetsTableBody tr').count(),classes.available.length);assert.equal(await page.locator('#assetsHeatmapBody tr').count(),classes.available.length);
  assert.equal(await page.locator('#assetsBase10Chart').evaluate(node=>node.data.filter(trace=>trace.mode==='lines').length),classes.available.length);
  await page.evaluate(()=>FinancialVisuals.settled());
  const screenshotStyle='body > .sticky {position:static!important}';fs.mkdirSync(path.join(root,'test-results'),{recursive:true});
  await page.locator('#assetClassesLoadStatus').locator('..').screenshot({path:path.join(root,'test-results/markets-live-classes.png'),style:screenshotStyle});
  console.log(JSON.stringify({stage:'live asset classes',available:classes.available.length,total:classes.expected.length,status:classes.status}));
  const chooser=page.waitForEvent('filechooser');await page.locator('label[for="publicCatalogFile"]').click();await(await chooser).setFiles(file);
  await page.waitForFunction(()=>PublicMarketCatalog.state.file&&!document.querySelector('[data-catalog-reload]').disabled&&!PublicMarketCatalog.state.loading,{},{timeout:300000});
  const catalog=await page.evaluate(()=>({mapped:PublicMarketCatalog.state.items.length,available:PublicMarketCatalog.available().length,failed:PublicMarketCatalog.state.failed.length,issues:PublicMarketCatalog.state.issues.length,status:document.getElementById('marketsPortfolioAssetsStatus').textContent}));
  assert.ok(catalog.available>0,catalog.status);assert.equal(await page.locator('#marketsPortfolioAssetsTableBody tr').count(),catalog.available);
  assert.equal(await page.locator('#assetsTableBody tr').count(),classes.available.length,'import must preserve asset classes');
  const category=await page.evaluate(()=>{const counts=new Map();for(const item of PublicMarketCatalog.available())counts.set(item.category,(counts.get(item.category)||0)+1);return [...counts].sort((a,b)=>Math.abs(a[1]-4)-Math.abs(b[1]-4))[0][0];});
  await page.locator('[data-catalog-filter=category]').selectOption(category);await page.evaluate(()=>FinancialVisuals.settled());
  assert.ok(await page.locator('#marketsPortfolioAssetsChart').evaluate(node=>node.data.some(trace=>trace.x.length>1)));
  await page.locator('#publicMarketCatalog').screenshot({path:path.join(root,'test-results/markets-live-catalog.png'),style:screenshotStyle});
  assert.equal(await page.locator('input[type=file]').count(),1);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({stage:'real workbook and real quotes',...catalog,category,publicQuoteRequests:calls.length,errors}));
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
