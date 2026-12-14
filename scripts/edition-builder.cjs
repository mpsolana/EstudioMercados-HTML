const fs=require('node:fs'),path=require('node:path'),parse5=require('parse5'),acorn=require('acorn');
const root=path.resolve(__dirname,'..');
const attr=(node,name)=>node.attrs?.find(a=>a.name===name)?.value;
function walk(node,fn){fn(node);for(const child of [...(node.childNodes||[])])walk(child,fn);}
function remove(node){if(node.parentNode)node.parentNode.childNodes=node.parentNode.childNodes.filter(c=>c!==node);}
function append(node,html){const fragment=parse5.parseFragment(html);for(const child of fragment.childNodes){child.parentNode=node;node.childNodes.push(child);}}
function find(doc,id){let result;walk(doc,n=>{if(attr(n,'id')===id)result=n;});return result;}
function identifiers(ast){const names=new Set();function visit(node){if(!node||typeof node!=='object')return;if(node.type==='Identifier')names.add(node.name);for(const value of Object.values(node)){if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==='object')visit(value);}}visit(ast);return names;}
const publicAssets=new Set(['finance-core.js','horizon-core.js','rolling-core.js','quality-core.js','analysis-core.js','financial-visuals.js','portfolio-loading.js','market-data.js','market-drawdown.js','market-intelligence-core.js','world-pe-core.js','market-intelligence.js','world-pe-view.js','comparison-extensions-core.js','market-matrix-date.js','professional-theme.css','comparison-extensions.css','overview-panel.css','gp-app.ico','santalucia-gestion-patrimonial.png']);
const onlineAssets=new Set(['market-data.js','market-intelligence-core.js','world-pe-core.js','company-fundamentals-core.js','market-intelligence.js','world-pe-view.js','individual-valuation.js','company-fundamentals-view.js','market-matrix-date.js']);
const networkFunctions=new Set(['loadMarketsData','loadMarketsExtras','loadValoracionesData','loadMacroData','fetchOpenFigiIsin','fetchOpenFigiJson']);
function build(edition){
 const local=edition==='local',source=fs.readFileSync(path.join(root,'index.html'),'utf8'),doc=parse5.parse(source),scripts=[];
 const body=(()=>{let b;walk(doc,n=>{if(n.tagName==='body')b=n;});return b;})(),head=(()=>{let h;walk(doc,n=>{if(n.tagName==='head')h=n;});return h;})();
 walk(head,n=>{if(n.tagName==='link'&&attr(n,'rel')==='icon'){n.attrs=n.attrs.filter(a=>!['href','type'].includes(a.name));n.attrs.push({name:'href',value:'assets/gp-app-rounded.ico'},{name:'type',value:'image/x-icon'});}});
 publicAssets.add('gp-app-rounded.ico');
 walk(doc,node=>{if(node.tagName==='script'&&!attr(node,'src')){const text=node.childNodes[0]?.value||'';scripts.push({text,ast:acorn.parse(text,{ecmaVersion:'latest'})});remove(node);}});
 if(!local){
  publicAssets.add('rate-sensitivity.js');
  for(const name of ['company-fundamentals-core.js','individual-valuation.js','company-fundamentals-view.js','simulation-engine.js','multi-asset-compare.js','portfolio-compare-core.js','portfolio-workspace.css','public-catalog-core.js','public-market-catalog.js','public-portfolio-core.js','public-portfolios.js','public-markets.css'])publicAssets.add(name);
  const portfolio=find(doc,'section-cartera');portfolio.childNodes=[];append(portfolio,'<div class="container mx-auto p-4 lg:p-6" id="publicPortfolioRoot"></div>');
  append(head,'<script>window.APP_PUBLIC_MARKETS=true;</script>');
  const anchor=find(doc,'marketsContent').childNodes.find(n=>n.tagName==='div');append(anchor,'<p id="marketLoadingStatus" role="status" aria-live="polite"></p>');
 }
 const allowed=local?['carga','panel','individual','cartera','ayuda']:['mercados','valoraciones','macro','individual','cartera'];
 for(const name of ['carga','panel','individual','cartera','ayuda','mercados','valoraciones','macro'])if(!allowed.includes(name)){remove(find(doc,'section-'+name));remove(find(doc,'section-btn-'+name));}
 // No hidden private sections or dormant private import inputs in the web artifact.
 if(!local)walk(doc,n=>{if(n.tagName==='input'&&attr(n,'type')==='file')remove(n);});
 else {
  for(const name of ['valuation','correlation','vix','oil','rates']){remove(find(doc,'tab-'+name));remove(find(doc,'content-'+name));}
  remove(find(doc,'individualDrawdownCompare')?.parentNode);
  walk(doc,n=>{if(n.tagName==='button'&&attr(n,'onclick')?.includes('loadAssetAllocationFromMarkets('))remove(n);});
  const ticker=find(doc,'tickerInput'),group=ticker.parentNode.parentNode;group.childNodes=[];
  append(group,'<label class="block text-xs font-bold text-gray-500 uppercase mb-1" for="gpExcelAsset">Activo del Maestro Excel</label><input id="gpExcelSearch" type="search" class="w-full p-2 border rounded text-sm mb-2" placeholder="Filtrar por nombre o ISIN"><select id="gpExcelAsset" class="w-full p-2 border rounded text-sm"><option value="">Carga el Maestro Excel en Carga Datos</option></select><input id="tickerInput" type="hidden" value="">');
  const dictionary=find(doc,'tickerSearch')?.parentNode?.parentNode;if(dictionary)remove(dictionary);
  const help=find(doc,'section-ayuda'),education=find(doc,'financialEducation');if(education)remove(education);
  if(help){help.childNodes=[];append(help,'<div class="container mx-auto p-6"><section class="bg-white p-6"><h2 class="text-xl font-bold">GP APP · guía de uso</h2><ol class="list-decimal pl-5 space-y-3 mt-4"><li>En Carga Datos, vincula la carpeta general de GDC para detectar BBDD, Control DNI y Traspaso Bloomberg. Revisa los archivos y carga la selección.</li><li>Carga el Maestro Excel con pesos e históricos. En Análisis Individual, selecciona el activo del Maestro y el periodo.</li><li>Configura y calcula el análisis de cartera, optimizador o sensibilidad con los datos del Excel. Completa los tipos de cambio necesarios en Carga Datos.</li><li>Guarda las ediciones con los botones de cada sección y comprueba la confirmación. OneDrive sincroniza después el archivo corporativo.</li></ol><p class="mt-4">Después de cargar un Excel actualizado, vuelve a calcular los resultados afectados.</p></section></div>');if(education){help.childNodes.push(education);education.parentNode=help;}}
 }
 walk(doc,node=>{
  const url=attr(node,'src')||attr(node,'href');if(!url?.startsWith('assets/'))return;const file=url.slice(7);
  if(local?onlineAssets.has(file):!publicAssets.has(file)&&!file.startsWith('vendor/'))remove(node);
 });
 const entryAssets=local?['excel-data-context.js','excel-analysis.js']:['price-exchange-core.js','edition-web.js'];
 if(!local){for(const file of ['public-catalog-core.js','public-market-catalog.js','public-portfolio-core.js','public-portfolios.js'])append(head,`<script defer src="assets/${file}"></script>`);append(head,'<link rel="stylesheet" href="assets/public-markets.css">');}
 for(const file of entryAssets)append(head,`<script ${file.startsWith('edition-')||file==='excel-analysis.js'?'defer':''} src="assets/${file}"></script>`);
 const nav=find(doc,'section-btn-'+(local?'panel':'mercados'))?.parentNode;
 if(!local){append(body,`<div id="gpExchange" style="background:white;border-top:1px solid #cbd5e1;padding:20px;max-width:1400px;margin:20px auto;color:#173b63">
 <h2 style="font-size:20px;font-weight:700">${local?'Históricos públicos importados':'Descargar históricos para GP APP Local'}</h2>
 ${local?'<p>Importa únicamente el archivo de precios descargado en GP APP Mercados. Los Excel de clientes se cargan en Carga Datos. Esta edición no realiza consultas online.</p><label>Archivo de precios (.json) <input id="gpPriceFile" type="file" accept=".json,application/json"></label><p id="gpPriceStatus" role="status" aria-live="polite">Sin archivo de precios importado.</p><details><summary>Históricos disponibles, fechas y divisas</summary><ul id="gpPriceList"></ul></details>':'<p>Consulta solo datos públicos. No introduzcas nombres de clientes, cuentas, posiciones ni importes. La fecha final es exclusiva según Yahoo; el archivo indica las fechas efectivamente disponibles.</p><label>Tickers públicos (separados por espacios)<textarea id="gpPublicTickers" rows="2" style="display:block;border:1px solid #94a3b8;width:100%;padding:8px">^GSPC ^STOXX50E ^VIX CL=F ^IRX EURUSD=X</textarea></label><div style="display:flex;gap:16px;flex-wrap:wrap;margin:12px 0"><label>Desde <input id="gpPublicStart" type="date"></label><label>Hasta <input id="gpPublicEnd" type="date"></label><button id="gpDownloadPrices" style="background:#204f78;color:white;padding:8px 16px">Descargar precios</button></div><p id="gpDownloadStatus" role="status" aria-live="polite">Este archivo contiene únicamente históricos públicos.</p>'}</div>`);
 // Put the exchange controls before the content so imports/downloads have an obvious entry point.
 const exchange=find(doc,'gpExchange');remove(exchange);exchange.tagName='section';exchange.nodeName='section';const marketContent=find(doc,'marketsContent');marketContent.childNodes.unshift(exchange);exchange.parentNode=marketContent;}
 if(nav&&!local)append(nav,'<span style="padding:16px;color:#526b83;font-size:12px;white-space:nowrap">GP APP · Mercados</span>');
 let nodes=[];scripts.forEach((script,index)=>{for(const node of script.ast.body){if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration')nodes.push({node,text:script.text.slice(node.start,node.end),index});else if(!local&&index===3)nodes.push({node,text:script.text.slice(node.start,node.end),index});}});
 const overrides={
  switchSection:`function switchSection(name){if(!${JSON.stringify(allowed)}.includes(name))return;document.querySelectorAll('.app-section').forEach(n=>n.classList.toggle('active',n.id==='section-'+name));document.querySelectorAll('.top-nav-btn').forEach(n=>n.classList.toggle('active',n.id==='section-btn-'+name));${local?"if(name==='panel')OverviewPanel.render();":"if(name==='macro'&&!Object.keys(macroRawData).length&&!document.getElementById('macroLoadBtn')?.disabled)loadMacroData();"}setTimeout(()=>window.dispatchEvent(new Event('resize')),120);}`,
  updateStatus:`function updateStatus(message){const node=document.getElementById('statusText')||document.getElementById('gpDownloadStatus');if(node)node.textContent=message;}`,
  updateVersionTimestamp:`function updateVersionTimestamp(){document.title='${local?'GP APP v'+require('./local-version.json').version:'GP APP · Mercados'}';const node=document.getElementById('versionLabel');if(node)node.textContent=document.title;}`
 };
 if(!local){
  const original=nodes.find(item=>item.node.id?.name==='runAnalysis');
  overrides.runAnalysis=original.text.replace("if(useLoaded&&ticker==='CARTERA')preparePortfolioReportAllocationState();",'');
  overrides.ensureAssetClassesData="async function ensureAssetClassesData(start,end){const today=end||new Date().toISOString().slice(0,10),past=new Date();past.setFullYear(past.getFullYear()-10);await PublicMarketCatalog.loadPrices(start||past.toISOString().slice(0,10),today);}";
  overrides.updateStatus="function updateStatus(message){const node=document.querySelector('#section-individual.active #statusText')||document.getElementById('marketLoadingStatus');if(node)node.textContent=message;}";
 }
 if(local){
  nodes=nodes.filter(item=>item.index<2);
  overrides.runAnalysis='async function runAnalysis(useLoaded=false){return ExcelAnalysis.run(useLoaded);}';
  overrides.fetchYahooData="async function fetchYahooData(){throw Error('Utiliza los históricos del Maestro Excel.');}";
  overrides.fetchOpenFigiIsin='async function fetchOpenFigiIsin(){return null;}';
  overrides.fetchOpenFigiJson='async function fetchOpenFigiJson(){return null;}';
  overrides.loadAssetAllocationFromMarkets="async function loadAssetAllocationFromMarkets(){throw Error('Utiliza los históricos del Maestro Excel.');}";
  nodes=nodes.filter(item=>!networkFunctions.has(item.node.id?.name)||overrides[item.node.id?.name]);
 }
 for(const item of nodes)if(overrides[item.node.id?.name]){item.text=overrides[item.node.id.name];item.node=acorn.parse(item.text,{ecmaVersion:'latest'}).body[0];}
 if(!local){
  // Keep only declarations reachable from public controls and public modules. Private implementations never ship.
  const declarations=new Map();for(const item of nodes){const names=item.node.id?[item.node.id.name]:(item.node.declarations||[]).flatMap(d=>[...identifiers(d.id)]);for(const name of names)declarations.set(name,item);}
  let seeds='switchSection updateVersionTimestamp renderTickerDictionary';walk(doc,n=>{for(const a of n.attrs||[])if(a.name.startsWith('on'))seeds+=' '+a.value;});
  for(const file of publicAssets)if(file.endsWith('.js'))seeds+=' '+fs.readFileSync(path.join(root,'assets',file),'utf8');
  const needed=new Set(seeds.match(/\b[A-Za-z_$][\w$]*\b/g)||[]),selected=new Set();let changed=true;
  while(changed){changed=false;for(const name of needed){const item=declarations.get(name);if(item&&!selected.has(item)){selected.add(item);for(const dep of identifiers(item.node))needed.add(dep);changed=true;}}}
  nodes=nodes.filter(item=>selected.has(item)||!['FunctionDeclaration','VariableDeclaration'].includes(item.node.type));
  const forbidden=['OverviewPanel','SharedData','GdcModel','importAggregatePositionsFile','importFundUniverseFile','loadPortfolioSeries','showDirectoryPicker','showOpenFilePicker','createWritable','Control DNI'];
  const js=nodes.map(n=>n.text).join('\n');for(const name of forbidden)if(js.includes(name))throw Error('Private dependency reached public build: '+name);
 }
 const startup=`window.addEventListener('load',()=>{updateVersionTimestamp();document.getElementById('endDate').value=new Date().toISOString().slice(0,10);${local?'':'renderTickerDictionary();'}switchSection('${local?'panel':'mercados'}');});`;
 append(body,'<script>'+nodes.map(n=>n.text).join('\n')+'\n'+startup+'</script>');
 let html=parse5.serialize(doc);
 if(!local)html=html.replaceAll('Descargar históricos para GP APP Local','Descargar históricos públicos');
 if(local){
  html=html.replaceAll('Conectando a Yahoo Finance para','Leyendo histórico importado de').replaceAll('Descargando datos de precios...','Leyendo precios importados...');
  html=html.replaceAll('Ticker (Yahoo)','Ticker del histórico importado').replaceAll('Prueba: ^STOXX50E, BTC-USD, AAPL','Introduce un ticker presente en el archivo público importado.');
  html=html.replaceAll('Usar activos</button>','Usar históricos importados</button>').replaceAll('Usar índices</button>','Usar históricos importados</button>');
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/vendor/local/manifest.json')));
  for(const entry of manifest)html=html.replaceAll(entry.url,'assets/vendor/local/'+entry.file);
  html=html.replaceAll('https://cdn.tailwindcss.com','assets/vendor/local/tailwind.js');
  if(/<(?:script|link)\b[^>]*(?:src|href)=["']https?:/i.test(html))throw Error('External startup dependency remains');
  const csp="default-src 'none'; script-src 'self' file: 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' file: 'unsafe-inline'; img-src 'self' file: data: blob:; font-src 'self' file: data:; connect-src 'none'; worker-src 'self' blob:; frame-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
  // A file:// document cannot load a Worker from a separate file in Chromium.
  const planningCore=fs.readFileSync(path.join(root,'assets/financial-planning-core.js'),'utf8');
  const planningWorker=fs.readFileSync(path.join(root,'assets/financial-planning-worker.js'),'utf8').replace(/^importScripts\([^\r\n]*\);/,'');
  const workerSource=JSON.stringify(planningCore+'\n'+planningWorker).replace(/</g,'\\u003c');
  html=html.replace('</head>',`<script>window.FinancialPlanningWorkerSource=${workerSource};</script></head>`);
  html=html.replace('<head>',`<head><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><script src="assets/offline-runtime.js"></script>`);
 }
 const assets=new Set();const finalDoc=parse5.parse(html);walk(finalDoc,n=>{const url=attr(n,'src')||attr(n,'href');if(url?.startsWith('assets/'))assets.add(url);});
 if(local){const manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/vendor/local/manifest.json')));for(const entry of manifest)assets.add('assets/vendor/local/'+entry.file);assets.add('assets/vendor/local/manifest.json');}
 return {html,assets};
}
function copyAssets(output,assets){
 // Only explicit build dependencies, including font files and workers used by the private runtime.
 const files=new Set(assets);for(const file of assets){if(!/\.(css|js)$/.test(file))continue;const text=fs.readFileSync(path.join(root,file),'utf8');for(const match of text.matchAll(/(?:url\(['"]?|['"])([^'"()\s]+\.(?:woff2?|ttf|svg|png|js))['"]?\)?/g)){const ref=match[1];if(/^(https?:|data:|blob:)/.test(ref))continue;const target=ref.startsWith('assets/')?ref:path.posix.join(path.posix.dirname(file),ref);if(fs.existsSync(path.join(root,target)))files.add(target);}}
 for(const file of files){if(!file.startsWith('assets/')||file.includes('..'))throw Error('Unsafe artifact path');const dest=path.join(output,file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(root,file),dest);}
}
module.exports={build,copyAssets,root};
