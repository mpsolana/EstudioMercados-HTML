const GdcModel=(()=>{
    const core=ModelPortfolioCore;
    const state={models:[],selected:0,source:'',benchmarks:{},benchmarkMeta:{},prices:{},fundNames:{},reportHtml:'',committeeReportHtml:'',history:[],historyHtml:'',committeeDate:new Date().toISOString().slice(0,10),viewHistory:[],previousViewDate:'',previousViews:{},views:{},expected:{},riskFreePct:0,rfMetrics:{},mode:'GDC',scoreClassByIsin:{},scopes:{}};
    let panel,peerIndex,peerSource,rankingCache=new Map(),universeCache=new Map(),rankSource,renderedPositionChanges='',renderedAllocation='',renderedBenchmarkDrawdowns='',rollingYears=1,renderedRolling='';
    const indexStatsCache=new Map();
    const sharedCurrent=new Set(),sharedProposal=new Set();
    const classCache=new Map();let classSource;
    state.transferHistory={GDC:[],GICI:[]};
    function modePrefix(){return state.mode==='GICI'?'GICI':'GDC';}
    function sourceSignature(){return JSON.stringify({models:state.models,selected:state.selected,date:state.committeeDate,names:state.fundNames,views:state.views,expected:state.expected,rf:state.rfMetrics,score:state.scoreClassByIsin,transfers:state.transferHistory[state.mode]});}
    function aggregateTransferScopes(){snapshotMode();return ['GDC','GICI'].filter(mode=>state.scopes[mode]?.models?.length).map(mode=>({mode,models:state.scopes[mode].models}));}
    function activeTransferAudit(source){return Object.entries(state.transferHistory).flatMap(([mode,items])=>items.filter(item=>item.source===source&&item.committeeDate===state.committeeDate).map(item=>({...item,mode})));}
    function previewAggregateTransfer(changes,selected){const source=aggregatePositionsState.fileName||'Posiciones agregadas';return CommitteeTransferCore.plan(aggregateTransferScopes(),changes,fundUniverseState?.isinIndex||new Map(),selected,activeTransferAudit(source));}
    function applyAggregateTransfer(preview,changes,selected,source){
        commitPendingEditor();
        const result=CommitteeTransferCore.apply(aggregateTransferScopes(),preview,changes,fundUniverseState?.isinIndex||new Map(),selected,activeTransferAudit(source)),at=new Date().toISOString();
        for(const patch of result.patches)for(const transition of patch.transitions)state.transferHistory[patch.mode].push({at,committeeDate:state.committeeDate,source,profile:patch.profile,category:patch.category,...transition});
        invalidateReport();render();return result;
    }
    function renderSaveStatus(){
        const box=panel?.querySelector('#gdcSourceSaveStatus');if(!box||typeof SharedData==='undefined')return;
        const role=state.mode.toLowerCase(),loaded=SharedData.state.loaded[role],saved=SharedData.state.saveResults?.[role],folder=SharedData.state.sources.get(loaded?.source)?.name;
        const title={saving:'Guardando…',success:'Guardado con éxito · lectura de comprobación correcta',unchanged:'Sin cambios · archivo no reescrito',cancelled:'Guardado cancelado',error:'No se ha podido guardar'}[saved?.status]||'Archivo de origen';
        box.setAttribute('role',saved?.status==='error'?'alert':'status');box.dataset.saveState=saved?.status||'ready';
        box.style.cssText=`padding:12px 14px;margin:12px 0;border:1px solid ${saved?.status==='error'?'#ad7373':'#b8cbdc'};background:${saved?.status==='error'?'#fff8f8':'#f5f8fb'};color:#173b63;font-size:13px;line-height:1.6;overflow-wrap:anywhere`;
        const dirty=saved?.signature&&saved.signature!==sourceSignature();
        box.innerHTML=`<strong>${esc(title)}</strong><div>${esc(state.mode)} → ${esc(loaded?.name||'Carga el comité desde la carga unificada')}${folder?` · Carpeta vinculada: ${esc(folder)}`:''}</div>${saved?`<div>${esc(new Date(saved.at).toLocaleString('es-ES'))} · ${esc(saved.message)}</div>`:''}${saved?.details?`<div><b>Dónde:</b> ${esc(saved.details.profile||state.mode)} · ${esc(saved.details.category||'')} · ${esc(saved.details.field)}${saved.details.cell?` · Excel: ${esc(saved.details.sheet)}!${esc(saved.details.cell)}`:''}</div><div><b>Cómo resolverlo:</b> ${esc(saved.details.action)}</div>${saved.details.selector?'<button type="button" data-gdc-review-error>Ir al campo que debes corregir</button>':''}`:''}${dirty?'<strong>Hay cambios posteriores pendientes de actualizar.</strong>':''}<small>La confirmación verifica el archivo de la carpeta vinculada. Comprueba en OneDrive la sincronización con SharePoint.</small>`;
        const review=box.querySelector('[data-gdc-review-error]');if(review){review.style.cssText='margin-top:8px;padding:6px 10px;border:1px solid #ad7373;background:#fff;border-radius:3px';review.addEventListener('click',()=>{const index=state.models.findIndex(item=>item.name===saved.details.profile);if(index>=0&&index!==state.selected){state.selected=index;invalidateReport();render();}const field=panel.querySelector(saved.details.selector);if(field){field.scrollIntoView({block:'center',behavior:'smooth'});field.focus();field.reportValidity();}});}
        const saving=Object.values(SharedData.state.saveResults||{}).some(item=>item.status==='saving');
        for(const id of ['gdcUpdateSource','gdcSaveRfSource']){const button=panel.querySelector('#'+id);if(button)button.disabled=saving||SharedData.state.busy;}
    }
    function commitPendingEditor(){
        if(!panel)return;
        const invalid=panel.querySelector('input:invalid,textarea:invalid,select:invalid');if(invalid){
            const label=invalid.getAttribute('aria-label')||invalid.closest('label')?.textContent.trim()||invalid.id||'Valor numérico',attribute=[...invalid.attributes].find(item=>item.name.startsWith('data-gdc-')&&item.name!=='data-gdc-dirty');
            const selector=invalid.id?'#'+invalid.id:attribute?`[${attribute.name}="${attribute.value}"]`:null;
            const action=`${invalid.validationMessage} Introduce un número válido${invalid.min?` mayor o igual que ${invalid.min}`:''}${invalid.max?` y menor o igual que ${invalid.max}`:''}${invalid.validity.stepMismatch&&invalid.step?`, en incrementos de ${invalid.step}`:''}. Los porcentajes se escriben en puntos: 25 significa 25 %. Vuelve a pulsar Actualizar archivo de origen después de corregirlo.`;
            const error=new Error(`Perfil «${model()?.name||state.mode}»: revisa «${label}». ${action}`);error.details={profile:model()?.name,field:label,selector,action};invalid.reportValidity();throw error;
        }
        for(const field of panel.querySelectorAll('[data-gdc-dirty]'))if(field.isConnected){field.dispatchEvent(new Event('change',{bubbles:true}));}
    }
    function snapshotMode(){state.scopes[state.mode]={models:state.models,selected:state.selected,source:state.source,scoreClassByIsin:state.scoreClassByIsin,current:[...sharedCurrent],proposal:[...sharedProposal]};}
    function giciModels(){return state.scopes.GDC?.models?.map(portfolio=>{
        const copy={...portfolio,rows:portfolio.rows.map(row=>({...row,currentPortfolioWeight:row.portfolioWeight,currentPositions:[],proposedPositions:[],keepCurrent:false}))};
        const next=Math.max(-1,...copy.rows.map(row=>row.id))+1;
        [['RV OUT BENCH','RV','BMA'],['RF OUT BENCH','RF','BMC']].forEach(([generic,assetType,ticker],index)=>{
            if(!copy.rows.some(row=>core.key(row.generic)===core.key(generic)))copy.rows.push({id:next+index,generic,subcategories:[generic],assetType,weight:0,portfolioWeight:0,currentPositions:[],proposedPositions:[],keepCurrent:false,benchmarkTicker:ticker});
        });return copy;
    })||[];}
    function syncGiciBenchmark(models){
        for(const portfolio of models){const base=state.scopes.GDC?.models?.find(item=>core.key(item.name)===core.key(portfolio.name));if(!base)continue;
            for(const source of base.rows){let row=portfolio.rows.find(item=>core.key(item.generic)===core.key(source.generic));
                if(!row){row={...source,currentPositions:[],proposedPositions:[],keepCurrent:false,portfolioWeight:0,currentPortfolioWeight:0};portfolio.rows.push(row);}
                row.weight=source.weight;row.subcategories=[...source.subcategories];row.assetType=source.assetType;
            }
        }
    }
    function switchMode(next){
        if(!['GDC','GICI'].includes(next)||next===state.mode)return;
        snapshotMode();const target=state.scopes[next]||{models:next==='GICI'?giciModels():[],selected:0,source:next==='GICI'?'Benchmark compartido de GDC':'',scoreClassByIsin:{},current:[],proposal:[]};
        if(next==='GICI')syncGiciBenchmark(target.models);
        state.mode=next;state.models=target.models;state.selected=target.selected;state.source=target.source;state.scoreClassByIsin=target.scoreClassByIsin;
        sharedCurrent.clear();sharedProposal.clear();target.current.forEach(id=>sharedCurrent.add(id));target.proposal.forEach(id=>sharedProposal.add(id));
        renderedAllocation='';renderedBenchmarkDrawdowns='';renderedRolling='';invalidateReport();render();
    }
    const esc=value=>escapeHtml(String(value??''));
    const fmt=value=>Number.isFinite(value)?value.toFixed(2):'-';
    const profileLabel=name=>({'muy_conservador':'Muy cons.','prudente':'Prudente','equilibrado':'Equilibr.','decidido':'Decidido','muy_arriesgado':'Muy arr.'})[core.profile(name)]||String(name).replace(/^Cartera estrat[eé]gica\s*/i,'').slice(0,14);
    const metricPct=value=>Number.isFinite(value)?`${fmt(value)}%`:'-';
    const pct=value=>Number.isFinite(value)?`${(value*100).toFixed(2)}%`:'Pendiente';
    function invalidateReport(){state.reportHtml='';state.committeeReportHtml='';state.history=[];state.historyHtml='';panel?.classList.remove('gdc-report-open');const preview=panel?.querySelector('#gdcReportPreview');if(preview)preview.textContent='Datos modificados. Genera un nuevo informe.';}
    function model(){return state.models[state.selected];}
    function committeeCategories(){const seen=new Set();return (state.models[0]?.rows||[]).filter(row=>{const id=core.key(row.generic);if(row.benchmarkTicker==='BMA'||row.benchmarkTicker==='BMC'||seen.has(id))return false;seen.add(id);return true;});}
    function expectedTickers(){return [...new Set([...(state.models[0]?.rows||[]).flatMap(benchmarkTickers),...Object.keys(state.expected)].map(ticker=>ticker.toUpperCase()))];}
    function benchmarkSeries(ticker){const item=Object.entries(state.benchmarks).find(([key])=>key.toUpperCase()===ticker.toUpperCase())?.[1]||Object.entries(loadedPortfolio?.benchmarks||{}).find(([key])=>key.toUpperCase()===ticker.toUpperCase())?.[1];return item?.data||item||[];}
    function benchmarkPortfolioSeries(portfolio){
        const active=portfolio.rows.filter(row=>row.weight>0).map(row=>({ticker:String(benchmarkTickers(row)[0]||'').toUpperCase(),weight:row.weight}));
        if(!active.length||active.some(row=>!row.ticker))return null;
        const series=active.map(row=>({...row,prices:EfficientFrontierCore.monthlyPrices(benchmarkSeries(row.ticker))}));
        if(series.some(row=>row.prices.size<13))return null;
        const all=[...series[0].prices.keys()].filter(month=>series.every(row=>row.prices.has(month))).sort((a,b)=>a-b);
        let longest=[],run=[];for(const month of all){if(run.length&&month!==run.at(-1)+1)run=[];run.push(month);if(run.length>longest.length)longest=[...run];}
        if(longest.length<13)return null;
        const dates=longest.map(month=>new Date(Date.UTC(Math.floor(month/12),month%12,1)));
        const returns=Object.fromEntries(series.map(row=>[row.ticker,longest.slice(1).map((month,i)=>row.prices.get(month)/row.prices.get(longest[i])-1)]));
        const path=FinanceCore.portfolioPath(active,dates,returns,{rebalance:'monthly',costBps:0});
        let price=100;return dates.map((date,i)=>{if(i)price*=1+path[i-1];return {date,price};});
    }
    function renderBenchmarkDrawdowns(){
        if(!window.Plotly||!panel?.querySelector('#gdcBenchmarkRecoveryChart'))return;
        const signature=JSON.stringify({mode:state.mode,profiles:state.models.map(item=>item.rows.map(row=>[row.weight,benchmarkTickers(row)[0]])),series:expectedTickers().map(ticker=>[ticker,benchmarkSeries(ticker).length,benchmarkSeries(ticker).at(-1)?.date])});
        if(signature===renderedBenchmarkDrawdowns)return;
        renderedBenchmarkDrawdowns=signature;
        const rows=state.models.map(item=>({name:item.name,data:benchmarkPortfolioSeries(item)})).filter(item=>item.data).map(item=>({...item,summary:MarketDrawdown.analyze(item.data)})).filter(item=>item.summary?.depth<0);
        const note=panel.querySelector('#gdcBenchmarkDrawdownNote');
        note.textContent=rows.length?`${rows.length}/${state.models.length} benchmarks con al menos 12 retornos mensuales consecutivos. Cada perfil usa sus pesos benchmark fijos y rebalanceo mensual sin costes. Los periodos pueden diferir. En episodios abiertos, los días son transcurridos, no una recuperación prevista.`:'Faltan índices o al menos 12 retornos mensuales consecutivos comunes por perfil para estimar drawdowns benchmark.';
        if(!rows.length){for(const id of ['gdcBenchmarkRecoveryChart','gdcBenchmarkDrawdownChart']){const chart=panel.querySelector('#'+id);if(chart.data)Plotly.purge(chart);chart.replaceChildren();}return;}
        const colors=['#075aa3','#637f9c','#42a4db','#168270','#8a7790'];
        FinancialVisuals.newPlot('gdcBenchmarkRecoveryChart',rows.map((item,index)=>({type:'scatter',mode:'markers+text',name:item.name,x:[-item.summary.depth*100],y:[item.summary.days],text:[profileLabel(item.name)],textposition:'top center',marker:{size:14,color:colors[index%colors.length],symbol:item.summary.recovered?'circle':'diamond-open',line:{color:'#fff',width:1}},hovertemplate:`${esc(item.name)}<br>Caída máxima %{x:.2f}%<br>Días desde mínimo %{y}<extra>${item.summary.recovered?'Recuperada':'Abierta'}</extra>`})),{title:'Benchmarks · caída máxima y recuperación',xaxis:{title:'Drawdown máximo (%)'},yaxis:{title:'Días naturales desde mínimo'},height:410,margin:{t:54,l:68,r:25,b:65},showlegend:false,paper_bgcolor:'#fff',plot_bgcolor:'#fff'},{responsive:true});
        FinancialVisuals.newPlot('gdcBenchmarkDrawdownChart',rows.map((item,index)=>({type:'scatter',mode:'lines',name:profileLabel(item.name),x:item.summary.curve.map(point=>point.date),y:item.summary.curve.map(point=>point.drawdown*100),line:{color:colors[index%colors.length],width:2}})),{title:'Benchmarks · evolución de caída desde máximo',yaxis:{title:'Desde máximo previo (%)'},hovermode:'x unified',height:410,margin:{t:54,l:68,r:25,b:90},legend:{orientation:'h',y:-.22},paper_bgcolor:'#fff',plot_bgcolor:'#fff'},{responsive:true});
    }
    function renderBenchmarkRolling(){
        const select=panel?.querySelector('#gdcBenchmarkRollingYears'),chart=panel?.querySelector('#gdcBenchmarkRollingChart'),note=panel?.querySelector('#gdcBenchmarkRollingNote');
        if(!select||!chart||!window.Plotly)return;
        const series=state.models.map(item=>({name:item.name,data:benchmarkPortfolioSeries(item)})).filter(item=>item.data);
        const maxYears=Math.max(0,...series.map(item=>Math.floor((item.data.length-1)/12)));
        select.innerHTML=Array.from({length:maxYears},(_,i)=>`<option value="${i+1}">${i+1} ${i?'años':'año'}</option>`).join('');
        select.disabled=!maxYears;
        rollingYears=Math.max(1,Math.min(rollingYears,maxYears||1));select.value=String(rollingYears);
        const months=rollingYears*12,rows=series.map(item=>{
            const windows=[];
            for(let end=months;end<item.data.length;end++)windows.push(((item.data[end].price/item.data[end-months].price)**(12/months)-1)*100);
            if(!windows.length)return null;
            return {name:item.name,min:Math.min(...windows),max:Math.max(...windows),mean:windows.reduce((sum,value)=>sum+value,0)/windows.length,count:windows.length};
        }).filter(Boolean);
        const signature=JSON.stringify({mode:state.mode,years:rollingYears,rows});if(signature===renderedRolling)return;renderedRolling=signature;
        note.textContent=rows.length?`${rows.length}/${state.models.length} perfiles con ${months} retornos mensuales consecutivos o más. Media aritmética de ventanas solapadas anualizadas; mínimo y máximo observados, no intervalos de confianza. Benchmark fijo y rebalanceo mensual, sin costes. Los periodos históricos pueden diferir.`:'No hay histórico mensual suficiente para este plazo en los benchmarks.';
        if(!rows.length){if(chart.data)Plotly.purge(chart);chart.replaceChildren();return;}
        const names=rows.map(row=>profileLabel(row.name));
        const values=rows.flatMap(row=>[row.min,row.max]),span=Math.max(...values)-Math.min(...values),pad=Math.max(1,span*.13);
        const range=rows.map(row=>({type:'scatter',mode:'lines',x:[profileLabel(row.name),profileLabel(row.name)],y:[row.min,row.max],line:{color:'#8fa6b9',width:3},showlegend:false,hoverinfo:'skip'}));
        const markers=[['Mínimo','min','#8fa6b9','bottom center'],['Media','mean','#075aa3','middle right'],['Máximo','max','#437da8','top center']].map(([name,key,color,position])=>({type:'scatter',mode:'markers+text',name,x:names,y:rows.map(row=>row[key]),text:rows.map(row=>`${row[key].toFixed(2)}%`),textposition:position,textfont:{size:10,color},marker:{size:key==='mean'?10:7,color},customdata:rows.map(row=>[row.name,row.count]),hovertemplate:`%{customdata[0]}<br>${name} %{y:.2f}%<br>%{customdata[1]} ventanas<extra></extra>`}));
        FinancialVisuals.newPlot(chart,[...range,...markers],{title:`Rentabilidad rolling anualizada · ${rollingYears} ${rollingYears===1?'año':'años'}`,yaxis:{title:'Rentabilidad anualizada (%)',zeroline:true,range:[Math.min(...values)-pad,Math.max(...values)+pad]},height:450,margin:{t:55,l:67,r:32,b:96},legend:{orientation:'h',y:-.22},paper_bgcolor:'#fff',plot_bgcolor:'#fff'},{responsive:true});
    }
    function benchmarkStats(ticker){const points=benchmarkSeries(ticker),cached=indexStatsCache.get(ticker);if(cached?.points===points)return cached.stats;const stats=core.indexStatistics(points);indexStatsCache.set(ticker,{points,stats});return stats;}
    function rfProfile(modelItem){return core.rfSummary(modelItem,benchmarkTickers,state.rfMetrics);}
    function setRfMetric(key,field,value){
        if(!/^[BF]:[A-Z0-9]+$/.test(key)||!['duration','ytm'].includes(field)||value!==null&&(!Number.isFinite(value)||field==='duration'&&value<0))throw new Error('Duración o YTM no válida.');
        state.rfMetrics[key]={...state.rfMetrics[key],[field]:value};invalidateReport();renderRf();
        if(window.APP_CONFIDENTIAL&&typeof OverviewPanel!=='undefined')OverviewPanel.rfChanged();
    }
    function mergeRfMetrics(entries,{replace=false}={}){
        for(const [key,item] of entries){
            if(!/^[BF]:[A-Z0-9]+$/.test(key))continue;
            state.rfMetrics[key]={...(replace?{duration:null,ytm:null}:state.rfMetrics[key]),...(Number.isFinite(item.duration)&&item.duration>=0?{duration:item.duration}:{}),...(Number.isFinite(item.ytm)?{ytm:item.ytm}:{})};
        }
        invalidateReport();renderRf();
    }
    function records(){return fundUniverseState?.records||[];}
    function shortlist(row){
        const source=records();if(source!==rankSource){rankSource=source;rankingCache.clear();universeCache.clear();peerIndex=null;}
        const outBench=row.benchmarkTicker==='BMA'||row.benchmarkTicker==='BMC';
        const key=outBench?`out:${row.benchmarkTicker}`:row.subcategories.map(core.key).join('|');if(!rankingCache.has(key))rankingCache.set(key,core.rank(source,outBench?[...new Set(source.map(item=>item.category))]:row.subcategories));
        return rankingCache.get(key);
    }
    function categoryUniverse(row){
        const source=records();if(source!==rankSource){rankSource=source;rankingCache.clear();universeCache.clear();peerIndex=null;}
        const outBench=row.benchmarkTicker==='BMA'||row.benchmarkTicker==='BMC';
        const key=outBench?`out:${row.benchmarkTicker}`:row.subcategories.map(core.key).join('|');if(!universeCache.has(key))universeCache.set(key,core.fullRank(source,outBench?[...new Set(source.map(item=>item.category))]:row.subcategories));
        return universeCache.get(key);
    }
    function record(isin){return fundUniverseState?.isinIndex?.get(isin)||null;}
    function classChoices(isin){
        const fund=record(isin),source=records();if(!fund)return [];
        if(source!==classSource){classSource=source;classCache.clear();}
        if(!classCache.has(isin)){
            const candidates=AnalysisCore.classCandidates(fund,source).filter(item=>Number.isFinite(item.score));
            classCache.set(isin,[fund,...candidates].map(item=>({record:item,match:item.isin===fund.isin?'original':AnalysisCore.classMatch(fund,item)||'revisar'})));
        }return classCache.get(isin);
    }
    function scoredFund(isin){
        const fund=record(isin);if(!fund)return null;
        const choices=classChoices(isin),manual=state.scoreClassByIsin[isin];
        const eligible=choices.filter(item=>item.match!=='revisar'&&Number.isFinite(item.record.score));
        const highest=eligible.reduce((best,item)=>!best||item.record.score>best.record.score?item:best,null);
        const selected=manual?choices.find(item=>item.record.isin===manual):highest;
        if(!selected||!Number.isFinite(selected.record.score))return fund;
        return {...fund,score:selected.record.score,scoreClassIsin:selected.record.isin,scoreClassMatch:selected.match,scoreOriginal:fund.score,scoreManuallyChosen:Boolean(manual)};
    }
    function scoreClassControl(isin){
        if(!isin||!record(isin))return '';
        const choices=classChoices(isin),automatic=scoredFund(isin),manual=state.scoreClassByIsin[isin]||'';
        return `<label class="gdc-class-picker">Clase para calidad<select data-gdc-score-class="${esc(isin)}" aria-label="Clase de referencia para calidad de ${esc(isin)}"><option value="" ${!manual?'selected':''}>Automática · ${esc(automatic?.scoreClassIsin||isin)} · score ${fmt(automatic?.score)}</option>${choices.map(choice=>`<option value="${esc(choice.record.isin)}" ${manual===choice.record.isin?'selected':''}>${esc(choice.record.isin)} · ${esc(choice.record.name||'')} · score ${fmt(choice.record.score)} · TER ${fmt(choice.record.ter)}% · ${choice.match==='revisar'?'Revisar':choice.match==='original'?'Original':'Equivalente'}</option>`).join('')}</select></label>`;
    }
    function fundName(isin){return state.fundNames[normalizeIsin(isin)]||record(isin)?.name||'';}
    function benchmarkInfo(ticker){
        const key=String(ticker||'').toUpperCase(),source=Object.keys(state.benchmarkMeta).length?state.benchmarkMeta:loadedPortfolio?.benchCategories||{};
        const found=Object.entries(source).find(([name])=>name.toUpperCase()===key)?.[1]||{};
        return {ticker:key,name:found.name||key,category:found.assetClass||found.category||''};
    }
    function peers(fund){if(!fund)return null;if(!peerIndex||peerSource!==records()){peerSource=records();peerIndex=PeerValue.index(peerSource);}return PeerValue.compare(fund,peerIndex);}
    function categoryBenchmarks(){return core.benchmarkIndex(Object.keys(state.benchmarkMeta).length?state.benchmarkMeta:loadedPortfolio?.benchCategories||{});}
    function benchmarkTickers(row){
        if(row.benchmarkTicker)return [row.benchmarkTicker];
        const index=categoryBenchmarks(),generic=core.key(row.generic);
        if(index.has(generic))return index.get(generic);
        const compact=value=>core.key(value).replace(/[^a-z0-9]/g,'');
        const variants=[...index].filter(([category])=>compact(category)===compact(generic));
        if(variants.length===1)return variants[0][1];
        return row.subcategories.flatMap(category=>index.get(core.key(category))||[]);
    }
    function benchmarkNames(row){const metadata=Object.keys(state.benchmarkMeta).length?state.benchmarkMeta:loadedPortfolio?.benchCategories||{};
        return [...new Set(benchmarkTickers(row).map(ticker=>`${metadata[ticker]?.name||ticker} (${ticker})`))];
    }
    function allocation(){return core.allocation(model());}
    function fundHistories(){return {...Object.fromEntries(Object.entries(loadedPortfolio?.priceSeries||{}).map(([key,item])=>[key.toUpperCase(),item.data||item])),...state.prices};}
    function openingWeight(row){return row.currentPortfolioWeight??row.portfolioWeight;}
    function fundedPosition(item){return Boolean(item.isin)&&item.weight>0;}
    function positions(row,side){
        const source=side==='current'||row.keepCurrent?row.currentPositions:row.proposedPositions;
        const categoryWeight=side==='current'?openingWeight(row):row.portfolioWeight;
        return (source||[]).map(item=>({...item,weight:categoryWeight*item.share/100,fund:scoredFund(item.isin)}));
    }
    function effectiveRows(portfolio=model()){return (portfolio?.rows||[]).map(row=>({...row,current:positions(row,'current'),proposed:positions(row,'proposed')}));}
    function finalPositions(portfolio){return (portfolio?.rows||[]).flatMap(row=>positions(row,'proposed').filter(fundedPosition).map(item=>({row,item})));}
    function fundCount(portfolio){return new Set(finalPositions(portfolio).map(({item})=>item.isin)).size;}
    function proposalRows(rows=effectiveRows()){
        return rows.flatMap(row=>row.proposed.filter(fundedPosition).map(item=>({generic:row.generic,weight:item.weight,selectedIsin:item.isin,selected:item.fund,benchmark:benchmarkTickers(row)[0]||''})));
    }
    function coverage(rows,key){return FinanceCore.weighted(rows.flatMap(row=>row.proposed.map(item=>({weight:item.weight,[key]:item.fund?.[key]}))),key);}
    function statusText(rows){
        const values=allocation(),selected=rows.flatMap(row=>row.proposed).filter(item=>item.fund&&item.weight>0).length;
        const band=values.band?`Banda RV ${values.band[0]}–${values.band[1]}% · neutral ${values.neutral.toFixed(2)}% · cartera ${values.portfolioRv.toFixed(2)}%${values.portfolioRv<values.band[0]-1e-6||values.portfolioRv>values.band[1]+1e-6?' (FUERA DE BANDA)':' (dentro de banda)'}.`:'Perfil sin banda RV asignada.';
        const neutralNote=values.band&&Math.abs(values.benchmarkRv-values.neutral)>.05?` La RV del benchmark (${values.benchmarkRv.toFixed(2)}%) no coincide con el punto neutral; revisa el Excel y la clasificación de categorías.`:'';
        const unknown=values.unknown.length?` Clasifica RV/RF/Otros: ${values.unknown.join(', ')}.`:'';
        return `${rows.length} categorias · ${selected} fondos identificados · benchmark ${values.benchmarkTotal.toFixed(2)}% · cartera ${values.portfolioTotal.toFixed(2)}%. ${band}${neutralNote}${unknown}`;
    }
    function loadWorkbook(workbook,fileName){
        if(state.mode!=='GDC')switchMode('GDC');
        const sheet=findSheet(workbook,['Carteras Modelo']);if(!sheet)return false;
        state.transferHistory.GDC=[];
        const grid=XLSX.utils.sheet_to_json(workbook.Sheets[sheet],{header:1,defval:null,raw:true});
        state.models=core.parseGrid(grid);state.selected=0;state.source=fileName;state.fundNames={};sharedCurrent.clear();sharedProposal.clear();state.viewHistory=[];state.previousViewDate='';state.previousViews={};state.views={};state.expected={};state.riskFreePct=0;state.rfMetrics={};
        state.benchmarkMeta=benchmarkCategorySheetToMap(workbook,findSheet(workbook,['bench categ','bench category','benchmark categ']));
        if(!Object.keys(state.benchmarkMeta).length)state.benchmarkMeta=loadedPortfolio?.benchCategories||{};
        state.benchmarks=benchmarkSheetToSeriesMap(workbook,findSheet(workbook,['bench','benchmark','benchmarks']));
        state.prices=Object.fromEntries(Object.entries(benchmarkSheetToSeriesMap(workbook,findSheet(workbook,['prices','precios','historicos','historico','posis']))).map(([key,value])=>[key.toUpperCase(),value.data]));
        if(findSheet(workbook,['Asignacion'])||findSheet(workbook,['GDC Estado'])||findSheet(workbook,['GDC Edicion'])||findSheet(workbook,['GDC Views']))loadPriorWorkbook(workbook);
        else {invalidateReport();render();}
        return true;
    }
    function select(index,isin,slot=0){
        const row=model()?.rows[index];if(!row)return;
        const value=normalizeIsin(isin);if(value&&row.proposedPositions.some((item,i)=>item.isin===value&&i!==slot)){panel.querySelector('#gdcStatus').textContent='Ese ISIN ya esta en la categoria.';return;}
        const refreshHistory=state.history.length>0;
        if(!row.proposedPositions[slot])row.proposedPositions.push({isin:'',share:100});
        const item=row.proposedPositions[slot];
        if(item.isin!==value){
            delete item.rationale;
            const rationale=row.currentPositions.find(position=>position.isin===value)?.rationale;
            if(rationale)item.rationale=rationale;
        }
        item.isin=value;row.keepCurrent=false;syncProfiles(index,'proposal');invalidateReport();render();if(refreshHistory)runHistory();
    }
    function syncProfiles(index,kind){
        const row=model()?.rows[index],shared=kind==='current'?sharedCurrent:sharedProposal;
        if(row&&shared.has(row.id))core.copyCategoryPositions(state.models,state.selected,index,kind);
    }
    function shareWithProfiles(index,kind,enabled){
        const row=model()?.rows[index];if(!row)return;
        const shared=kind==='current'?sharedCurrent:sharedProposal;
        if(enabled){
            shared.add(row.id);
            if((kind==='current'?row.currentPositions:row.proposedPositions).length){
                syncProfiles(index,kind);
                if(kind==='current'&&row.keepCurrent&&sharedProposal.has(row.id))syncProfiles(index,'proposal');
            }
        }else shared.delete(row.id);
        invalidateReport();render();
    }
    function current(index,value){
        const row=model()?.rows[index];if(!row)return;
        const isins=String(value).split(/[;,\s]+/).map(normalizeIsin).filter(Boolean);
        row.currentPositions=core.transferIsins(core.equalPositions(isins),row.currentPositions);if(!row.currentPositions.length&&row.keepCurrent){row.keepCurrent=false;row.proposedPositions=[];syncProfiles(index,'proposal');}if(row.keepCurrent)row.proposedPositions=row.currentPositions.map(item=>({...item}));syncProfiles(index,'current');if(row.keepCurrent)syncProfiles(index,'proposal');invalidateReport();setTimeout(render,0);
    }
    function currentWeight(index,slot,value){
        const row=model()?.rows[index];if(!row)return;
        try{
            row.currentPositions=core.setShare(row.currentPositions,slot,Number(String(value).replace(',','.')));
            if(row.keepCurrent)row.proposedPositions=row.currentPositions.map(item=>({...item}));
            invalidateReport();render();
        }catch(error){panel.querySelector('#gdcStatus').textContent=error.message;}
    }
    function addPosition(index){
        const row=model()?.rows[index];if(!row)return;
        const used=new Set(row.proposedPositions.map(item=>item.isin)),next=categoryUniverse(row).find(item=>!used.has(item.isin));
        if(!next){panel.querySelector('#gdcStatus').textContent='No quedan fondos de esta categoria en el universo.';return;}
        row.proposedPositions=core.transferIsins([...row.proposedPositions,{isin:next.isin}],row.proposedPositions);row.keepCurrent=false;syncProfiles(index,'proposal');invalidateReport();render();
    }
    function removePosition(index,slot,side){
        const row=model()?.rows[index];
        const fromCurrent=side==='current'||row?.keepCurrent;
        const item=(fromCurrent?row?.currentPositions:row?.proposedPositions)?.[slot];
        if(!item?.isin)return;
        const withoutIsin=items=>core.normalizePositions(items.filter(position=>position.isin!==item.isin));
        const wasKeeping=row.keepCurrent;
        if(!fromCurrent||wasKeeping)row.proposedPositions=withoutIsin(row.proposedPositions);
        if(row.currentPositions.some(position=>position.isin===item.isin)){
            row.currentPositions=withoutIsin(row.currentPositions);
            if(wasKeeping)row.proposedPositions=row.currentPositions.map(position=>({...position}));
            if(!row.currentPositions.length)row.keepCurrent=false;
            syncProfiles(index,'current');
        }
        if(!fromCurrent||wasKeeping)syncProfiles(index,'proposal');
        invalidateReport();render();
    }
    function editRationale(input){
        const [index,slot]=input.dataset.gdcRationale.split(':').map(Number),row=model()?.rows[index];
        const item=(row?.keepCurrent?row.currentPositions:row?.proposedPositions)?.[slot];
        if(!item?.isin)return;
        const value=input.value.trim();
        if((item.rationale||'')===value)return;
        for(const position of [...row.currentPositions,...row.proposedPositions].filter(position=>position.isin===item.isin)){
            if(value)position.rationale=value;else delete position.rationale;
        }
        invalidateReport();renderSaveStatus();
    }
    function positionWeight(index,slot,value){
        const row=model()?.rows[index];if(!row)return;
        try{row.proposedPositions=core.setShare(row.proposedPositions,slot,Number(String(value).replace(',','.')));row.keepCurrent=false;invalidateReport();render();}
        catch(error){panel.querySelector('#gdcStatus').textContent=error.message;}
    }
    function keepCurrent(index,enabled){
        const row=model()?.rows[index];if(!row)return;
        row.keepCurrent=enabled;if(enabled&&row.currentPositions.length)row.proposedPositions=row.currentPositions.map(item=>({...item}));
        syncProfiles(index,'proposal');invalidateReport();render();
    }
    function portfolioWeight(index,value){
        const row=model()?.rows[index],weight=Number(String(value).replace(',','.'));
        if(!row||!Number.isFinite(weight)||weight<0||weight>100){panel.querySelector('#gdcStatus').textContent='El peso de cartera debe estar entre 0% y 100%.';return;}
        core.setPortfolioWeight(model().rows,index,weight);invalidateReport();render();
    }
    function normalizeAllocation(){
        const rows=model()?.rows||[],total=rows.reduce((sum,row)=>sum+row.portfolioWeight,0);
        if(!(total>0)){panel.querySelector('#gdcStatus').textContent='Introduce pesos positivos antes de normalizar.';return;}
        core.setPortfolioWeight(rows,0,rows[0].portfolioWeight/total*100);invalidateReport();render();
    }
    function applyBand(){
        try{const target=Number(panel.querySelector('#gdcBandNumber').value);core.setBandPosition(model(),target);invalidateReport();render();}
        catch(error){panel.querySelector('#gdcStatus').textContent=error.message;}
    }
    function populateUniverse(select,query=''){
        const [index,slot]=select.dataset.gdcUniverse.split(':').map(Number),row=model()?.rows[index];if(!row)return;
        const selected=row.proposedPositions[slot]?.isin||'',needle=String(query).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
        const matches=categoryUniverse(row).filter(fund=>!needle||`${fund.isin} ${fund.name||''}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(needle)).slice(0,80);
        const fragment=document.createDocumentFragment();fragment.append(new Option(needle?'Resultados · elegir fondo':'Universo · buscar o elegir',''));
        if(selected&&!matches.some(fund=>fund.isin===selected)){const fund=record(selected);fragment.append(new Option(`${selected} · ${fund?.name||'-'} (selección actual)`,selected));}
        for(const fund of matches)fragment.append(new Option(`${fund.isin} · ${fund.name||'-'} · ${fund.category||'-'} · TER ${fmt(fund.ter)}% · score ${fmt(fund.score)}`,fund.isin));
        select.replaceChildren(fragment);select.value=selected&&[...select.options].some(option=>option.value===selected)?selected:'';
    }
    function weightLabel(value){return value>0&&value<.005?'< 0.01%':`${fmt(value)}%`;}
    function previewFinalWeights(input){
        const [index,slot]=input.dataset.gdcWeight.split(':').map(Number),row=model()?.rows[index],value=input.valueAsNumber;
        if(!row||!Number.isFinite(value)||value<0||value>100)return;
        core.setShare(row.proposedPositions,slot,value).forEach((item,position)=>{
            const output=panel.querySelector(`[data-gdc-final-weight="${index}:${position}"]`);
            if(output&&item.isin)output.textContent=weightLabel(row.portfolioWeight*item.share/100);
        });
    }
    function rowHtml(row,index){
        const options=shortlist(row),proposed=positions(row,'proposed'),currentFunds=positions(row,'current');
        const list=options.map((item,i)=>`<tr><td>${i+1}</td><td>${esc(item.name)}<br><small>${esc(item.isin)}</small></td><td>${QualityCore.withTechnical(item.score,true)}</td><td>${fmt(item.ter)}%</td><td>${fmt(item.ret5)}%</td><td>${fmt(item.risk5)}%</td></tr>`).join('');
        const activePositions=row.keepCurrent?row.currentPositions:row.proposedPositions;
        const slots=activePositions.length?activePositions:[{isin:'',share:100}];
        const controls=slots.map((item,slot)=>{
            const top=options.map((fund,i)=>`<option value="${esc(fund.isin)}" ${fund.isin===item.isin?'selected':''}>${i+1}. ${esc(fund.isin)} · ${esc(fund.name)} · ${esc(fund.category)} · TER ${fmt(fund.ter)}%</option>`).join('');
            const outside=item.isin&&!options.some(fund=>fund.isin===item.isin)?`<option value="${esc(item.isin)}" selected>${esc(item.isin)} · ${esc(record(item.isin)?.name||'Fuera del top 5')}</option>`:'';
            const classControl=scoreClassControl(item.isin);
            const ref=`${index}:${slot}`,finalWeight=item.isin?row.portfolioWeight*item.share/100:0;
            return `<div class="gdc-proposal-line"><span class="gdc-proposal-number">${slot+1}</span><div><select aria-label="Top 5 para ${esc(row.generic)}, fondo ${slot+1}" data-gdc-select="${index}:${slot}"><option value="">Top 5 · elegir fondo</option>${outside}${top}</select><input type="search" class="gdc-universe-search" data-gdc-universe-search="${index}:${slot}" aria-label="Buscar por ISIN o nombre en ${esc(row.generic)}" placeholder="Buscar ISIN o nombre en el universo"><select aria-label="Universo completo para ${esc(row.generic)}, fondo ${slot+1}" data-gdc-universe="${index}:${slot}"><option value="${esc(item.isin||'')}">${item.isin?`${esc(item.isin)} · ${esc(record(item.isin)?.name||'-')}`:'Universo · buscar o elegir'}</option></select>${classControl}${typeof AggregateReview!=='undefined'?AggregateReview.summary(item.isin):''}</div><label class="gdc-fund-rationale">Racional del fondo<textarea rows="2" data-gdc-rationale="${ref}" aria-label="Racional de ${esc(item.isin||'fondo '+(slot+1))}" placeholder="Ej. diversificación o duración" ${item.isin?'':'disabled'}>${esc(item.rationale||'')}</textarea></label><label>En categoría (%)<input type="number" min="0" max="100" step="0.01" value="${fmt(item.share)}" data-gdc-weight="${ref}" ${row.keepCurrent||!item.isin?'disabled':''}></label><div class="gdc-final-weight"><span>En cartera</span><output data-gdc-final-weight="${ref}">${item.isin?esc(weightLabel(finalWeight)):'—'}</output></div><button type="button" data-gdc-remove="${ref}" title="Quitar fondo" aria-label="Quitar fondo ${slot+1}" ${item.isin?'':'disabled'}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div>`;
        }).join('');
        const currentControls=currentFunds.map((item,slot)=>`<div class="gdc-current-position"><div class="gdc-current-position-heading"><div><strong>${esc(item.isin)}</strong><small>${esc(item.fund?.name||fundName(item.isin)||'')}</small></div><label>En categoría (%)<input type="number" min="0" max="100" step="0.01" value="${fmt(item.share)}" data-gdc-current-weight="${index}:${slot}" aria-label="Peso actual ${esc(item.isin)} en ${esc(row.generic)}"></label><button type="button" data-gdc-remove-current="${index}:${slot}" aria-label="Quitar posición actual ${esc(item.isin)}"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div>${scoreClassControl(item.isin)}${typeof AggregateReview!=='undefined'?AggregateReview.summary(item.isin):''}</div>`).join('');
        const currentTer=weightedMetric(currentFunds,'ter').value,currentScore=weightedMetric(currentFunds,'score').value;
        const info=proposed.map(item=>`<div>${esc(item.fund?.name||item.isin)}<br>${QualityCore.withTechnical(item.fund?.score,true)} · TER ${fmt(item.fund?.ter)}% · ${fmt(item.weight)}% cartera${item.fund?.scoreClassIsin&&item.fund.scoreClassIsin!==item.isin?`<br><small>Score tomado de ${esc(item.fund.scoreClassIsin)}${item.fund.scoreClassMatch==='revisar'?' · candidato elegido manualmente':''}; TER del ISIN seleccionado.</small>`:''}${Number.isFinite(currentTer)&&Number.isFinite(item.fund?.ter)?`<br><small>TER vs actual ${fmt(item.fund.ter-currentTer)} pp</small>`:''}${Number.isFinite(currentScore)&&Number.isFinite(item.fund?.score)?`<br><small>Score vs actual ${fmt(item.fund.score-currentScore)}</small>`:''}</div>`).join('');
        const peersHtml=proposed.map(item=>{const peer=peers(item.fund);return `<div>${esc(item.fund?.category||'-')}<br>Calidad ${fmt(peer?.meanScore)} · TER ${fmt(peer?.meanTer)}%</div>`;}).join('');
        return `<tr><td><b>${esc(row.generic)}</b><br><small>${row.subcategories.map(esc).join(' · ')}</small><select class="gdc-asset-type" data-gdc-asset-type="${index}" aria-label="Tipo de activo ${esc(row.generic)}"><option value="RV" ${row.assetType==='RV'?'selected':''}>RV</option><option value="RF" ${row.assetType==='RF'?'selected':''}>RF</option><option value="Otros" ${row.assetType==='Otros'?'selected':''}>Otros</option></select></td><td class="gdc-benchmark-name">${benchmarkNames(row).map(esc).join('<br>')||'Sin índice asociado'}</td><td>${fmt(row.weight)}%</td><td><input class="gdc-portfolio-weight" type="number" min="0" max="100" step="0.01" value="${fmt(row.portfolioWeight)}" data-gdc-portfolio-weight="${index}" aria-label="Peso de cartera ${esc(row.generic)}">%</td><td><textarea class="gdc-current" rows="${Math.max(2,Math.min(4,currentFunds.length))}" aria-label="ISIN actuales ${esc(row.generic)}" data-gdc-current="${index}" placeholder="Un ISIN por línea">${esc(currentFunds.map(item=>item.isin).join('\n'))}</textarea><div class="gdc-current-positions">${currentControls}</div></td><td><label class="gdc-keep-current"><input type="checkbox" data-gdc-keep="${index}" ${row.keepCurrent?'checked':''} ${!currentFunds.length?'disabled':''}> Mantener posiciones actuales</label>${controls}<button type="button" data-gdc-add="${index}" ${row.keepCurrent?'disabled':''}><i class="fa-solid fa-plus" aria-hidden="true"></i> Añadir fondo</button><details><summary>Ver los 5 mejores</summary><table class="gdc-top-table"><thead><tr><th>#</th><th>Fondo</th><th>Calidad</th><th>TER</th><th>Ret 5A</th><th>Riesgo 5A</th></tr></thead><tbody>${list||'<tr><td colspan="6">Sin fondos scoreados para estas categorías.</td></tr>'}</tbody></table></details></td><td class="gdc-position-summary">${info||'-'}</td><td class="gdc-position-summary">${peersHtml||'-'}</td></tr>`;
    }
    function viewChange(category){
        if(!state.previousViewDate)return 'Primer comité';
        const key=core.key(category),previous=state.previousViews[key]?.view||'',current=state.views[key]?.view||'';
        return previous===current?'Sin cambio':`${previous||'Sin view'} → ${current||'Sin view'}`;
    }
    function viewIndicator(category){
        const view=state.views[core.key(category)]?.view||'';
        const appearance={OW:['fa-arrow-trend-up','OW','ow'],UW:['fa-arrow-trend-down','UW','uw'],Neutral:['fa-equals','Neutral','neutral']}[view]||['fa-minus','Sin view','pending'];
        return `<span class="gdc-view-indicator gdc-view-${appearance[2]}" data-gdc-view-badge="${esc(category)}" title="View del comité: ${appearance[1]}" aria-label="View del comité: ${appearance[1]}"><i class="fa-solid ${appearance[0]}" aria-hidden="true"></i> ${appearance[1]}</span>`;
    }
    function refreshViewIndicators(){panel?.querySelectorAll('[data-gdc-view-badge]').forEach(element=>{element.outerHTML=viewIndicator(element.dataset.gdcViewBadge);});}
    function renderViewTable(){
        const body=panel.querySelector('#gdcViewBody');if(!body)return;
        panel.querySelector('#gdcCommitteeDate').value=state.committeeDate;
        panel.querySelector('#gdcViewPrevious').textContent=state.previousViewDate?`Cambio vs ${state.previousViewDate}`:'Cambio vs comité anterior';
        body.innerHTML=committeeCategories().map((row,index)=>{
            const choice=state.views[core.key(row.generic)]||{};
            const radios=['UW','Neutral','OW'].map(view=>`<td><input type="radio" name="gdc-view-${index}" value="${view}" data-gdc-view="${index}" aria-label="${view} ${esc(row.generic)}" ${choice.view===view?'checked':''}></td>`).join('');
            return `<tr><th scope="row">${esc(row.generic)}<small>${benchmarkNames(row).map(esc).join(' · ')||'Sin índice asociado'}</small></th>${radios}<td>${esc(viewChange(row.generic))}</td><td><input type="text" maxlength="500" value="${esc(choice.comment||'')}" data-gdc-view-comment="${index}" aria-label="Racional de ${esc(row.generic)}" placeholder="Racional del comité"></td></tr>`;
        }).join('');
    }
    function forecastPoints(){return expectedTickers().map(ticker=>{
        const stats=benchmarkStats(ticker),override=state.expected[ticker]||{};
        const annual=Number.isFinite(override.returnPct)?override.returnPct/100:stats.cagr;
        const risk=Number.isFinite(override.riskPct)?override.riskPct/100:stats.vol;
        const info=benchmarkInfo(ticker),category=info.category||(state.models[0]?.rows||[]).find(row=>benchmarkTickers(row).some(value=>value.toUpperCase()===ticker))?.generic||ticker;
        return {ticker,info,category,stats,annual,risk,projected:core.projection(annual,risk,state.riskFreePct/100),override};
    });}
    function forecastLabel(value){
        const words=String(value).split(/\s+/),lines=[''];
        for(const word of words){const last=lines.length-1;if(lines[last]&&`${lines[last]} ${word}`.length>22)lines.push(word);else lines[last]+=(lines[last]?' ':'')+word;}
        return lines.map(esc).join('<br>');
    }
    async function plotForecast(chart,staticPlot=false){
        if(!chart||!window.Plotly)return false;
        const points=forecastPoints().filter(point=>Number.isFinite(point.annual)&&Number.isFinite(point.risk)&&point.risk>=0);
        if(!points.length){chart.textContent='Introduce retorno y riesgo esperados, o carga históricos suficientes, para visualizar los índices.';return false;}
        const showLabels=staticPlot?points.length<=25:points.length<=16&&window.innerWidth>=700;
        const xs=points.map(point=>point.annual*100),ys=points.map(point=>point.risk*100);
        const xMin=Math.min(...xs),xMax=Math.max(...xs),yMin=Math.min(...ys),yMax=Math.max(...ys);
        const xSpan=Math.max(4,xMax-xMin),ySpan=Math.max(5,yMax-yMin);
        const xPad=Math.max(1.2,xSpan*.14),yPad=Math.max(1.6,ySpan*.2);
        const roughStep=Math.max(.1,(yMax+yPad)/5),order=10**Math.floor(Math.log10(roughStep));
        const yStep=[1,2,5,10].map(value=>value*order).find(value=>value>=roughStep);
        const yTicks=Array.from({length:Math.floor((yMax+yPad)/yStep)+1},(_,index)=>index*yStep);
        const positions=new Map();
        for(const point of points){
            const x=point.annual*100,y=point.risk*100;
            const nearby=points.filter(other=>other!==point&&Math.abs(other.annual*100-x)<xSpan*.16&&Math.abs(other.risk*100-y)<ySpan*.16);
            const index=nearby.filter(other=>other.annual*100<x||other.annual===point.annual&&other.ticker<point.ticker).length;
            positions.set(point,nearby.length?['top center','middle right','middle left','bottom center'][index%4]:'top center');
        }
        const groups=[['Sharpe positivo',points.filter(point=>point.projected.sharpe>0),'origin','circle'],['Sharpe no positivo',points.filter(point=>Number.isFinite(point.projected.sharpe)&&point.projected.sharpe<=0),'proposal','circle'],['Sharpe no calculable',points.filter(point=>!Number.isFinite(point.projected.sharpe)),'proposal','circle-open']];
        const traces=groups.filter(([,items])=>items.length).map(([name,items,role,symbol])=>({type:'scatter',mode:showLabels?'markers+text':'markers',name,meta:{financialRole:role},x:items.map(item=>item.annual*100),y:items.map(item=>item.risk*100),text:items.map(item=>forecastLabel(item.category)),textposition:items.map(item=>positions.get(item)),textfont:{size:11,color:'#263746'},cliponaxis:false,customdata:items.map(item=>[item.info.name,Number.isFinite(item.projected.sharpe)?fmt(item.projected.sharpe):'No calculable',Number.isFinite(item.override.returnPct)||Number.isFinite(item.override.riskPct)?'Con supuestos manuales':'Base histórica',item.ticker,item.category]),marker:{size:items.map(item=>core.sharpeBubbleSize(item.projected.sharpe)),symbol,line:{width:1,color:'#ffffff'},opacity:.86},hovertemplate:'%{customdata[4]}<br>%{customdata[0]} (%{customdata[3]})<br>Retorno esperado: %{x:.2f}%<br>Riesgo esperado: %{y:.2f}%<br>Sharpe: %{customdata[1]}<br>%{customdata[2]}<extra></extra>'}));
        await FinancialVisuals.newPlot(chart,traces,{title:'Rentabilidad y riesgo esperados por categoría',xaxis:{title:'Rentabilidad esperada anual (%)',zeroline:true,range:[xMin-xPad,xMax+xPad]},yaxis:{title:'Riesgo esperado anual (%)',range:[Math.min(0,yMin-yPad),yMax+yPad],tickmode:'array',tickvals:yTicks},margin:{t:72,l:78,r:85,b:115},legend:{orientation:'h',x:0,y:-.26},hovermode:'closest',showlegend:groups.filter(([,items])=>items.length).length>1},{responsive:!staticPlot,staticPlot});
        return true;
    }
    async function forecastImage(){
        if(!window.Plotly)return '';
        const chart=document.createElement('div');chart.style.cssText='position:fixed;left:-12000px;width:1000px;height:580px';document.body.append(chart);
        try{return await plotForecast(chart,true)?await Plotly.toImage(chart,{format:'png',width:1000,height:580}).catch(()=>''):'';}
        finally{Plotly.purge(chart);chart.remove();}
    }
    function renderExpected(){
        const container=panel.querySelector('#gdcExpected');if(!container)return;
        const rows=forecastPoints().map(({ticker,stats,annual,risk,projected,info,override})=>{
            const percent=value=>metricPct(value*100),dated=point=>point?`${percent(point.value)} (${point.from} a ${point.to})`:'-';
            return `<tr><th scope="row">${esc(info.name)}<br><small>${esc(ticker)} · ${esc(info.category||'-')}</small></th><td>${stats.from||'-'} a ${stats.to||'-'}<br><small>${stats.count||0} cierres mensuales</small></td><td>${dated(stats.rollingMin)}</td><td>${dated(stats.rollingMax)}</td><td>${percent(stats.cagr)}</td><td>${percent(stats.vol)}</td><td>${percent(stats.drawdown)}</td><td><input type="number" step="0.01" data-gdc-expected-return="${esc(ticker)}" value="${Number.isFinite(override.returnPct)?override.returnPct:''}" placeholder="${fmt(stats.cagr*100)}" aria-label="Retorno esperado ${esc(ticker)}">%</td><td><input type="number" min="0" step="0.01" data-gdc-expected-risk="${esc(ticker)}" value="${Number.isFinite(override.riskPct)?override.riskPct:''}" placeholder="${fmt(stats.vol*100)}" aria-label="Riesgo esperado ${esc(ticker)}">%</td><td>${percent(projected.min)} a ${percent(projected.max)}</td><td>${fmt(projected.sharpe)}</td></tr>`;
        }).join('');
        const oldChart=container.querySelector('#gdcForecastChart');if(oldChart&&window.Plotly)Plotly.purge(oldChart);
        container.innerHTML=`<h4>Expected returns de índices</h4><label class="gdc-rf-free">Tasa libre de riesgo anual (%) <input id="gdcRiskFree" type="number" step="0.01" value="${fmt(state.riskFreePct)}"></label><div id="gdcForecastChart" class="gdc-forecast-chart" role="img" aria-label="Nube de puntos de rentabilidad y riesgo esperados por categoría; tamaño según Sharpe"></div><p class="workspace-context">Cada punto es un índice etiquetado por su categoría. Azul: Sharpe positivo; gris: no positivo. Burbujas mayores representan mayor Sharpe; su diámetro se limita para mantener la legibilidad. Un círculo hueco indica Sharpe no calculable.</p><div class="proposal-chart-scroll"><table class="wide-report-table gdc-expected-table"><thead><tr><th>Índice Morningstar</th><th>Histórico</th><th>Rolling 12M mín.</th><th>Rolling 12M máx.</th><th>CAGR</th><th>Vol. anual</th><th>Máx. drawdown</th><th>Ret. esperado opcional</th><th>Riesgo esperado opcional</th><th>Rango 1A 95%</th><th>Sharpe esperado</th></tr></thead><tbody>${rows||'<tr><td colspan="11">Carga la hoja Bench y el mapeo Bench Categ para calcular índices.</td></tr>'}</tbody></table></div><p class="workspace-context">Histórico: cierres de fin de mes; rolling min/máx de 12 meses sobre toda la serie, con fechas. CAGR y drawdown desde el primer hasta el último cierre; volatilidad = desviación típica muestral mensual × √12 usando retornos de meses consecutivos. El rango 1A 95% = retorno esperado ± 1,96 × riesgo anualizado: intervalo predictivo paramétrico orientativo, no intervalo de confianza de la media ni garantía. Sharpe = (retorno esperado − tasa libre de riesgo) / riesgo esperado. Las casillas vacías usan CAGR y volatilidad históricos; sin 13 cierres mensuales se muestran pendientes. Comprueba si el índice es de precio o de retorno total antes de interpretar el CAGR. El histórico no predice retornos futuros.</p>`;
        plotForecast(container.querySelector('#gdcForecastChart')).catch(error=>{const chart=container.querySelector('#gdcForecastChart');if(chart)chart.textContent=`No se pudo mostrar la gráfica: ${error.message}`;});
    }
    function renderRf(){
        const container=panel.querySelector('#gdcRf');if(!container)return;
        const entries=new Map();
        for(const row of committeeCategories().filter(item=>item.assetType==='RF'))for(const ticker of benchmarkTickers(row).slice(0,1))entries.set(`B:${ticker.toUpperCase()}`,{kind:'Índice',id:ticker.toUpperCase(),name:benchmarkInfo(ticker).name});
        for(const portfolio of state.models)for(const row of portfolio.rows.filter(item=>item.assetType==='RF'))for(const item of [...row.currentPositions,...row.proposedPositions])if(item.isin)entries.set(`F:${item.isin.toUpperCase()}`,{kind:'Fondo',id:item.isin.toUpperCase(),name:fundName(item.isin)||item.isin});
        const lines=[...entries].map(([key,item])=>{const data=state.rfMetrics[key]||{};return `<tr><th scope="row">${esc(item.kind)} · ${esc(item.name)}<br><small>${esc(item.id)}</small></th><td><input type="number" min="0" step="0.01" value="${Number.isFinite(data.duration)?data.duration:''}" data-gdc-rf-duration="${esc(key)}" aria-label="Duración modificada ${esc(item.id)}"></td><td><input type="number" step="0.01" value="${Number.isFinite(data.ytm)?data.ytm:''}" data-gdc-rf-ytm="${esc(key)}" aria-label="YTM ${esc(item.id)}">%</td></tr>`;}).join('');
        const summaries=state.models.map(item=>{const values=rfProfile(item);return `<tr><th scope="row">${esc(item.name)}</th><td>${metricPct(values.benchmark.ytm)}</td><td>${fmt(values.benchmark.duration)}</td><td>${fmt(values.benchmark.coverage*100)}%</td><td>${metricPct(values.portfolio.ytm)}</td><td>${fmt(values.portfolio.duration)}</td><td>${fmt(values.portfolio.coverage*100)}%</td></tr>`;}).join('');
        container.innerHTML=`<h4>Renta fija · YTM y duración modificada</h4><div class="proposal-chart-scroll"><table class="wide-report-table gdc-rf-table"><thead><tr><th>Instrumento</th><th>Duración modificada (años)</th><th>YTM anual</th></tr></thead><tbody>${lines||'<tr><td colspan="3">Sin índices o fondos de renta fija asociados.</td></tr>'}</tbody></table></div><h4>Comparación por perfil</h4><div class="proposal-chart-scroll"><table class="wide-report-table"><thead><tr><th>Perfil</th><th>YTM benchmark RF</th><th>Duración benchmark RF</th><th>Cobertura</th><th>YTM cartera RF</th><th>Duración cartera RF</th><th>Cobertura</th></tr></thead><tbody>${summaries}</tbody></table></div><p class="workspace-context">Medias ponderadas solo dentro de la manga RF: pesos benchmark para índices y pesos propuestos para fondos. Se muestran YTM y duración agregadas solo con cobertura del 100%; no se imputan datos ausentes. Si un índice representa una cesta, introduce sus métricas consolidadas. La YTM de un fondo es orientativa, no su rentabilidad garantizada; la duración aproxima sensibilidad a cambios pequeños y paralelos de tipos, sin convexidad ni crédito.</p>`;
    }
    function renderPositionChanges(portfolio){
        const section=panel.querySelector('#gdcPositionChanges');
        section.hidden=!portfolio;
        if(!portfolio||!window.Plotly)return;
        const categories=portfolio.rows.map(row=>({name:row.generic,label:row.generic,before:openingWeight(row),after:row.portfolioWeight}))
            .filter(item=>item.before>0||item.after>0);
        const funds=new Map();
        for(const row of portfolio.rows){
            for(const [side,key] of [['current','before'],['proposed','after']]){
                for(const item of positions(row,side)){
                    const weight=item.weight;
                    if(!item.isin||!(weight>0))continue;
                    const name=fundName(item.isin)||item.isin;
                    const entry=funds.get(item.isin)||{name:name===item.isin?name:`${name} · ${item.isin}`,label:name,before:0,after:0};
                    entry[key]+=weight;
                    funds.set(item.isin,entry);
                }
            }
        }
        const order=(a,b)=>Math.max(b.before,b.after)-Math.max(a.before,a.after)||a.label.localeCompare(b.label,'es');
        const fundRows=[...funds.values()].sort(order);
        categories.sort(order);
        const signature=JSON.stringify([state.mode,portfolio.name,categories,fundRows]);
        if(signature===renderedPositionChanges)return;
        renderedPositionChanges=signature;
        for(const [id,title,items,emptyMessage] of [
            ['gdcCategoryChanges','Asignación por categoría',categories,'No hay categorías con peso.'],
            ['gdcFundChanges','Peso por fondo',fundRows,'Selecciona fondos con peso para ver sus posiciones.']
        ]){
            const chart=panel.querySelector('#'+id);
            if(!items.length){if(chart.data)Plotly.purge(chart);chart.textContent=emptyMessage;continue;}
            if(!chart.data)chart.textContent='';
            const axis=items.map((_,index)=>index),max=Math.max(...items.flatMap(item=>[item.before,item.after]));
            const traces=[['Antes','before','proposal'],['Después','after','origin']].map(([name,key,financialRole])=>({
                type:'bar',orientation:'h',name,meta:{financialRole},y:axis,x:items.map(item=>item[key]),
                text:items.map(item=>item[key]>0?weightLabel(item[key]):''),textposition:'outside',cliponaxis:false,
                customdata:items.map(item=>item.name),hovertemplate:'%{customdata}<br>'+name+': %{x:.4f}%<extra></extra>'
            }));
            FinancialVisuals.newPlot(chart,traces,{
                title,barmode:'group',height:Math.max(260,items.length*32+105),
                xaxis:{title:'Peso en la cartera (%)',range:[0,max*1.23],fixedrange:true},
                yaxis:{autorange:'reversed',tickvals:axis,ticktext:items.map(item=>esc(item.label.length>24?item.label.slice(0,23)+'…':item.label)),fixedrange:true},
                legend:{orientation:'h',x:0,y:1.13,yanchor:'bottom'},margin:{t:86,l:150,r:18,b:50}
            },{responsive:true,displayModeBar:false});
        }
    }
    function render(){
        if(!panel)return;const selected=model();
        for(const portfolio of state.models)for(const row of portfolio.rows)row.currentPortfolioWeight??=row.portfolioWeight;
        panel.querySelector('.workspace-heading h3').textContent=`Cartera modelo ${modePrefix()}`;
        panel.querySelectorAll('[data-gdc-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.gdcMode===state.mode)));
        panel.querySelector('#giciImport').hidden=true;
        panel.querySelector('.gdc-allocation-sticky').hidden=!selected;
        if(rankSource&&rankSource!==records())invalidateReport();
        panel.querySelector('#gdcModels').innerHTML=state.models.map((item,index)=>`<option value="${index}" ${index===state.selected?'selected':''}>${esc(item.name)}</option>`).join('');
        panel.querySelector('#gdcSource').textContent=state.source?`Benchmark importado: ${state.source}`:'Importa el Excel de cartera modelo con la hoja Carteras Modelo.';
        const transferStatus=panel.querySelector('#gdcTransferStatus'),log=state.transferHistory[state.mode]||[];
        if(transferStatus){transferStatus.hidden=!log.length;transferStatus.textContent=log.length?`${log.length} sustituciones registradas desde Posiciones agregadas. Última transferencia: ${new Date(log.at(-1).at).toLocaleString('es-ES')}. Las propuestas y su registro se guardan con «Actualizar archivo de origen» de ${state.mode}.`:'';}
        renderSaveStatus();
        panel.querySelector('#gdcControls').hidden=!selected;panel.querySelector('#gdcBody').innerHTML=selected?selected.rows.map(rowHtml).join(''):'';
        renderPositionChanges(selected);
        if(!selected)return;
        panel.querySelectorAll('#gdcBody > tr').forEach((tr,index)=>tr.querySelector('td:first-child b')?.insertAdjacentHTML('afterend',viewIndicator(selected.rows[index].generic)));
        renderViewTable();
        renderExpected();renderRf();
        for(const [kind,selector] of [['current','[data-gdc-current]'],['proposal','[data-gdc-keep]']]){
            const shared=kind==='current'?sharedCurrent:sharedProposal;
            panel.querySelectorAll(selector).forEach((control,index)=>{
                const label=document.createElement('label'),checkbox=document.createElement('input');
                label.className='gdc-share-profiles';label.title='Sincroniza solo los ISIN de esta categoría. Cada perfil conserva sus repartos y pesos.';
                checkbox.type='checkbox';checkbox.dataset[kind==='current'?'gdcShareCurrent':'gdcShareProposal']=String(index);
                checkbox.checked=shared.has(selected.rows[index].id);checkbox.disabled=state.models.length<2;
                label.append(checkbox,document.createTextNode(' Aplicar ISIN a otros perfiles'));
                (kind==='proposal'?control.closest('label'):control).insertAdjacentElement('afterend',label);
            });
        }
        const values=allocation(),profileSelect=panel.querySelector('#gdcProfile');
        profileSelect.innerHTML='<option value="">Asignar perfil</option>'+[['muy_conservador','Muy Conservador'],['prudente','Prudente'],['equilibrado','Equilibrado'],['decidido','Decidido'],['muy_arriesgado','Muy Arriesgado']].map(([id,label])=>`<option value="${id}" ${selected.profile===id?'selected':''}>${label}</option>`).join('');
        const inBand=values.band&&values.portfolioRv>=values.band[0]-1e-6&&values.portfolioRv<=values.band[1]+1e-6;
        const bandTarget=panel.querySelector('#gdcBandTarget'),bandNumber=panel.querySelector('#gdcBandNumber'),bandApply=panel.querySelector('#gdcApplyBand');
        bandTarget.disabled=bandNumber.disabled=bandApply.disabled=!values.band;
        const shown=Number.isFinite(values.bandPosition)?Math.max(0,Math.min(100,values.bandPosition)):50;
        bandTarget.value=String(Math.round(shown));bandNumber.value=fmt(shown);
        panel.querySelector('#gdcAllocationSummary').innerHTML=`<div><span>RV benchmark</span><strong>${fmt(values.benchmarkRv)}%</strong></div><div><span>RV cartera</span><strong>${fmt(values.portfolioRv)}%</strong></div><div><span>Banda permitida</span><strong>${values.band?`${values.band[0]}–${values.band[1]}%`:'Sin perfil'}</strong></div><div><span>Punto neutral</span><strong>${fmt(values.neutral)}%</strong></div><div><span>Posición en banda</span><strong class="${values.band?(inBand?'':'bad'):''}">${Number.isFinite(values.bandPosition)?`${fmt(values.bandPosition)}%`:'Sin perfil'}</strong></div><div><span>Estado</span><strong class="${values.band?(inBand?'good':'bad'):''}">${values.band?(inBand?'Dentro de banda':'Fuera de banda'):'Asignar perfil'}</strong></div><div><span>Total cartera</span><strong class="${Math.abs(values.portfolioTotal-100)>.05?'bad':''}">${fmt(values.portfolioTotal)}%</strong></div>`;
        panel.querySelector('#gdcAllocationSummary').insertAdjacentHTML('beforeend',`<div><span>Fondos en cartera</span><strong>${fundCount(selected)}</strong></div>`);
        const marker=panel.querySelector('#gdcRvMarker'),neutral=panel.querySelector('#gdcRvNeutral'),band=panel.querySelector('#gdcRvBand');
        marker.style.left=`${Math.max(0,Math.min(100,values.portfolioRv))}%`;marker.title=`Cartera: ${fmt(values.portfolioRv)}% RV`;
        neutral.hidden=!values.band;neutral.style.left=`${values.neutral}%`;
        band.hidden=!values.band;if(values.band){band.style.left=`${values.band[0]}%`;band.style.width=`${values.band[1]-values.band[0]}%`;}
        const rows=effectiveRows(),score=coverage(rows,'score'),ter=coverage(rows,'ter');
        const status=panel.querySelector('#gdcStatus');
        status.textContent=`${statusText(rows)} Calidad ponderada ${fmt(score.value)} (cobertura ${(score.coverage*100).toFixed(0)}%); TER ponderado ${fmt(ter.value)}% (cobertura ${(ter.coverage*100).toFixed(0)}%).`;
        const chartSignature=JSON.stringify({selected:state.selected,models:state.models.map(item=>({name:item.name,rows:item.rows.map(row=>[row.generic,row.weight,row.portfolioWeight,row.assetType])}))});
        if(window.Plotly&&chartSignature!==renderedAllocation){
            renderedAllocation=chartSignature;
            const active=rows.filter(row=>row.weight>0||row.portfolioWeight>0),names=active.map(row=>row.generic);
            FinancialVisuals.newPlot('gdcWeightChart',[{type:'bar',name:'Benchmark',meta:{financialRole:'proposal'},x:names,y:active.map(row=>row.weight)},{type:'bar',name:'Cartera',meta:{financialRole:'origin'},x:names,y:active.map(row=>row.portfolioWeight)}],{title:window.innerWidth<700?'Pesos por categoría':`Pesos por categoría · ${profileLabel(selected.name)}`,barmode:'group',yaxis:{title:'Peso (%)'},margin:{t:48,l:54,r:20,b:Math.max(95,Math.min(170,names.reduce((max,name)=>Math.max(max,name.length*5),0)))},legend:{orientation:'h',y:-.3}},{responsive:true});
            const deviations=active.map(row=>row.portfolioWeight-row.weight);
            FinancialVisuals.newPlot('gdcDeviationChart',[{type:'bar',name:'Sobreponderación',meta:{financialRole:'origin'},x:names,y:deviations.map(value=>value>0?value:null)},{type:'bar',name:'Infraponderación',meta:{financialRole:'proposal'},x:names,y:deviations.map(value=>value<0?value:null)}],{title:'Desviación frente al benchmark',barmode:'relative',yaxis:{title:'Puntos porcentuales',zeroline:true,zerolinecolor:'#435365'},margin:{t:48,l:54,r:20,b:Math.max(95,Math.min(170,names.reduce((max,name)=>Math.max(max,name.length*5),0)))},legend:{orientation:'h',y:-.3}},{responsive:true});
            const profiles=state.models.map(item=>profileLabel(item.name)),fullNames=state.models.map(item=>item.name),summaries=state.models.map(core.allocation);
            FinancialVisuals.newPlot('gdcProfileOverviewChart',[['RV','portfolioRv'],['RF','portfolioRf'],['Otros','portfolioOther']].map(([name,key])=>({type:'bar',name,x:profiles,y:summaries.map(item=>item[key]),customdata:fullNames,hovertemplate:'%{customdata}<br>'+name+': %{y:.2f}%<extra></extra>'})),{title:'Asignación RV / RF / Otros por perfil',barmode:'stack',yaxis:{title:'Peso (%)',range:[0,105]},xaxis:{tickfont:{size:10}},margin:{t:50,l:54,r:20,b:95},legend:{orientation:'h',y:-.3}},{responsive:true});
            const generics=[...new Set(state.models.flatMap(item=>item.rows.map(row=>row.generic)))];
            const categoryColors=['#1268a3','#13a89e','#8057a7','#df8842','#ce5871','#408d5e','#5376c5','#ae8f2c','#587f99','#a556a1','#287f87','#bb6547'];
            FinancialVisuals.newPlot('gdcCategoryOverviewChart',generics.map((name,index)=>({type:'bar',name,marker:{color:categoryColors[index%categoryColors.length]},x:profiles,y:state.models.map(item=>item.rows.find(row=>row.generic===name)?.portfolioWeight||0),customdata:fullNames,hovertemplate:'%{customdata}<br>'+name+': %{y:.2f}%<extra></extra>'})),{title:'Categorías genéricas por perfil',barmode:'stack',yaxis:{title:'Peso (%)',range:[0,105]},xaxis:{tickfont:{size:10}},margin:{t:50,l:54,r:20,b:Math.max(115,Math.min(210,90+generics.length*13))},legend:{orientation:'h',y:-.3}},{responsive:true});
        }
        renderBenchmarkDrawdowns();renderBenchmarkRolling();
    }
    function exportExcel({returnWorkbook=false,includeHistory=true}={}){
        if(!state.models.length||!window.XLSX)return;
        const book=XLSX.utils.book_new(),date=state.committeeDate;
        const add=(name,grid)=>XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(grid),name);
        const original=state.models[0].rows;
        add('Carteras Modelo',[['Categoria','Subcategoria',...state.models.map(item=>item.name)],...original.map(row=>[row.generic,row.subcategories.join('; '),...state.models.map(item=>item.rows.find(candidate=>candidate.id===row.id)?.weight||0)])]);
        const summary=[[`Comité ${modePrefix()} · benchmark frente a cartera`],['Fecha',date],['Barras: █ RV · ▒ RF · ░ Otros; cada símbolo representa aproximadamente 2 puntos porcentuales'],['Posición en banda (%) = (RV cartera - mínimo RV) / (máximo RV - mínimo RV) × 100; 0% límite inferior, 50% neutral, 100% límite superior.'],[],['Perfil','Banda RV','Neutral RV (%)','Posición en banda (%)','RV benchmark (%)','RV cartera (%)','RF cartera (%)','Otros cartera (%)','Peso total cartera (%)','Estado','RV / RF / Otros · cartera']];
        summary.at(-1).push('YTM bench RF (%)','Dur. bench RF (años)','Cobertura bench RF (%)','YTM cartera RF (%)','Dur. cartera RF (años)','Cobertura cartera RF (%)');
        const editionRows=[['Modelo','Categoria GDC','Lado','Orden','ISIN','Peso (%)','Mantener actuales','Compartir actuales','Compartir propuesta','Racional del fondo']];
        const allocationRows=[['Modelo','Categoria GDC','Peso benchmark (%)','Peso cartera (%)','Tipo activo','Perfil RV','Peso cartera inicial (%)']];
        const monthly=[['Modelo','Categoria GDC','ISIN','Peso dentro categoria (%)','Peso categoria cartera (%)','Peso benchmark (%)','Fecha','Nombre fondo','Racional del fondo']];
        const usedNames=new Set(['resumen','carteras modelo','gdc estado','gici estado','gdc edicion','gici edicion','gdc parametros','gici parametros','gdc nombres','gici nombres','gdc views','gdc expected','gdc rf','gdc score','gici score','gdc transferencias','gici transferencias','tipo modelo','asignacion']),profileSheets=[];
        const tabName=name=>{const base=String(name||'Perfil').replace(/[\\/?*\[\]:]/g,' ').trim().slice(0,26)||'Perfil';let candidate=base,n=2;while(usedNames.has(candidate.toLowerCase()))candidate=`${base.slice(0,26-String(n).length-1)} ${n++}`;usedNames.add(candidate.toLowerCase());return candidate;};
        state.models.forEach(portfolio=>{
            const values=core.allocation(portfolio),band=values.band,inside=band&&values.portfolioRv>=band[0]-1e-6&&values.portfolioRv<=band[1]+1e-6;
            const bar='█'.repeat(Math.round(values.portfolioRv/2))+'▒'.repeat(Math.round(values.portfolioRf/2))+'░'.repeat(Math.round(values.portfolioOther/2));
            const rf=rfProfile(portfolio),cell=value=>Number.isFinite(value)?value:'';
            summary.push([portfolio.name,band?`${band[0]}–${band[1]}%`:'Sin asignar',Number.isFinite(values.neutral)?values.neutral:'',Number.isFinite(values.bandPosition)?values.bandPosition:'',values.benchmarkRv,values.portfolioRv,values.portfolioRf,values.portfolioOther,values.portfolioTotal,band?(inside?'Dentro de banda':'Fuera de banda'):'Sin perfil',bar,cell(rf.benchmark.ytm),cell(rf.benchmark.duration),rf.benchmark.coverage*100,cell(rf.portfolio.ytm),cell(rf.portfolio.duration),rf.portfolio.coverage*100]);
            const detail=[['Perfil',portfolio.name],['Fecha',date],['Fuente benchmark',state.source],['Banda RV',band?`${band[0]}–${band[1]}%`:'Sin asignar'],['Neutral RV (%)',Number.isFinite(values.neutral)?values.neutral:''],['Posición en banda (%)',Number.isFinite(values.bandPosition)?values.bandPosition:''],['RV benchmark (%)',values.benchmarkRv],['RV cartera (%)',values.portfolioRv],['Peso total cartera (%)',values.portfolioTotal],[],['Categoria GDC','Subcategorias Morningstar','Indice Morningstar','Tipo activo','Benchmark (%)','Cartera (%)','Desviacion (pp)','ISIN actual(es)','ISIN seleccionado','Fondo seleccionado','Peso dentro categoria (%)','Peso cartera fondo (%)','TER (%)','Score','Racional del fondo']];
            detail.splice(-2,0,['YTM benchmark RF (%)',cell(rf.benchmark.ytm)],['Duración benchmark RF (años)',cell(rf.benchmark.duration)],['YTM cartera RF (%)',cell(rf.portfolio.ytm)],['Duración cartera RF (años)',cell(rf.portfolio.duration)]);
            portfolio.rows.forEach(row=>{
                allocationRows.push([portfolio.name,row.generic,row.weight,row.portfolioWeight,row.assetType,portfolio.profile,openingWeight(row)]);
                for(const [side,positions] of [['Actual',row.currentPositions],['Propuesta',row.proposedPositions]]){
                    (positions.length?positions:[{isin:'',share:0}]).forEach((item,index)=>editionRows.push([portfolio.name,row.generic,side,index+1,item.isin,item.share,row.keepCurrent?'SI':'NO',sharedCurrent.has(row.id)?'SI':'NO',sharedProposal.has(row.id)?'SI':'NO',item.rationale||'']));
                }
                const selectedPositions=row.keepCurrent?row.currentPositions:row.proposedPositions;
                selectedPositions.filter(item=>item.isin).forEach(item=>monthly.push([portfolio.name,row.generic,item.isin,item.share,row.portfolioWeight,row.weight,date,fundName(item.isin),item.rationale||'']));
                const entries=selectedPositions.length?selectedPositions:[{isin:'',share:0}];
                entries.forEach(item=>{const fund=scoredFund(item.isin);detail.push([row.generic,row.subcategories.join('; '),benchmarkNames(row).join('; '),row.assetType,row.weight,row.portfolioWeight,row.portfolioWeight-row.weight,row.currentPositions.map(position=>position.isin).join('; '),item.isin,fundName(item.isin),item.share,row.portfolioWeight*item.share/100,cell(fund?.ter),cell(fund?.score),item.rationale||'']);});
            });
            profileSheets.push([tabName(portfolio.name),detail]);
        });
        const categories=original.map(row=>row.generic);
        summary.push([],['Categorías genéricas · barra apilada por perfil'],['Leyenda',...categories.map((name,index)=>`${String.fromCharCode(65+index%26)} = ${name}`)],['Perfil','Barra apilada',...categories]);
        state.models.forEach(portfolio=>summary.push([portfolio.name,categories.map((name,index)=>String.fromCharCode(65+index%26).repeat(Math.round((portfolio.rows.find(row=>row.generic===name)?.portfolioWeight||0)/2))).join(''),...categories.map(name=>portfolio.rows.find(row=>row.generic===name)?.portfolioWeight||0)]));
        summary.push([],['Asignacion por categoria generica · benchmark frente a cartera'],['Perfil','Categoria','Tipo','Benchmark (%)','Cartera (%)','Desviacion (pp)','Barra cartera']);
        state.models.forEach(portfolio=>portfolio.rows.forEach(row=>summary.push([portfolio.name,row.generic,row.assetType,row.weight,row.portfolioWeight,row.portfolioWeight-row.weight,'█'.repeat(Math.round(row.portfolioWeight/2))])));
        add('Resumen',summary);profileSheets.forEach(([name,grid])=>add(name,grid));add('Asignacion',allocationRows);add(`${modePrefix()} Estado`,monthly);add(`${modePrefix()} Edicion`,editionRows);add('Tipo Modelo',[['Tipo','Fecha'],[modePrefix(),date]]);
        add(`${modePrefix()} Transferencias`,[['Fecha UTC','Archivo origen','Perfil','Categoria','ISIN origen','ISIN destino','Peso dentro categoria (%)','Peso cartera (%)','Fecha comite'],...(state.transferHistory[state.mode]||[]).map(item=>[item.at,item.source,item.profile,item.category,item.from,item.to,item.share,item.portfolioShare,item.committeeDate||''])]);
        const selectedIsins=[...new Set(state.models.flatMap(portfolio=>portfolio.rows.flatMap(row=>[...row.currentPositions,...row.proposedPositions].map(item=>item.isin))))].filter(Boolean);
        add(`${modePrefix()} Score`,[['ISIN contratado','Clase utilizada para score','Score utilizado','Score original','TER contratado (%)','Selección manual','Certeza'],...selectedIsins.map(isin=>{const fund=scoredFund(isin);return [isin,fund?.scoreClassIsin||isin,Number.isFinite(fund?.score)?fund.score:'',Number.isFinite(fund?.scoreOriginal)?fund.scoreOriginal:'',Number.isFinite(fund?.ter)?fund.ter:'',state.scoreClassByIsin[isin]?'Sí':'No',fund?.scoreClassMatch||''];})]);
        const views=core.appendCommitteeViews(state.viewHistory,date,committeeCategories().map(row=>row.generic),state.views);
        add('GDC Views',[['Fecha','Categoria GDC','Vista','Comentario'],...views.map(item=>[item.date,item.category,item.view,item.comment])]);
        add('GDC Expected',[['Tipo','Ticker','Retorno esperado (%)','Riesgo esperado (%)','Tasa libre riesgo (%)','Indice Morningstar','Historico desde','Historico hasta','Rolling 12M min (%)','Periodo min','Rolling 12M max (%)','Periodo max','CAGR (%)','Vol anual (%)','Max drawdown (%)','Rango 1A 95% min (%)','Rango 1A 95% max (%)','Sharpe esperado'],['PARAMETRO','','','',state.riskFreePct],...expectedTickers().map(ticker=>{const item=state.expected[ticker]||{},stats=benchmarkStats(ticker),ret=Number.isFinite(item.returnPct)?item.returnPct/100:stats.cagr,risk=Number.isFinite(item.riskPct)?item.riskPct/100:stats.vol,projection=core.projection(ret,risk,state.riskFreePct/100),cell=value=>Number.isFinite(value)?value*100:'';return ['INDICE',ticker,Number.isFinite(item.returnPct)?item.returnPct:'',Number.isFinite(item.riskPct)?item.riskPct:'','',benchmarkInfo(ticker).name,stats.from||'',stats.to||'',cell(stats.rollingMin?.value),stats.rollingMin?`${stats.rollingMin.from} a ${stats.rollingMin.to}`:'',cell(stats.rollingMax?.value),stats.rollingMax?`${stats.rollingMax.from} a ${stats.rollingMax.to}`:'',cell(stats.cagr),cell(stats.vol),cell(stats.drawdown),cell(projection.min),cell(projection.max),Number.isFinite(projection.sharpe)?projection.sharpe:''];})]);
        add('GDC RF',[['Tipo','Identificador','Duracion modificada (anos)','YTM (%)'],...Object.entries(state.rfMetrics).map(([key,item])=>[key[0]==='B'?'INDICE':'FONDO',key.slice(2),Number.isFinite(item.duration)?item.duration:'',Number.isFinite(item.ytm)?item.ytm:''])]);
        add(`${modePrefix()} Nombres`,[['ISIN','Nombre fondo'],...Object.entries(state.fundNames)]);
        add(`${modePrefix()} Parametros`,[['Parametro','Valor'],['Perfil seleccionado',model()?.name||''],['Fecha del comite',date]]);
        const meta=Object.entries(state.benchmarkMeta).filter(([ticker])=>ticker===ticker.toUpperCase());
        if(meta.length)add('bench categ',[['ticker','name','asset class'],...meta.map(([ticker,item])=>[ticker,item.name,item.assetClass])]);
        const addHistory=(name,source)=>{const tickers=Object.keys(source),dates=[...new Set(tickers.flatMap(ticker=>(source[ticker]?.data||source[ticker]||[]).map(point=>new Date(point.date).toISOString().slice(0,10))))].sort();if(!dates.length)return;
            const maps=tickers.map(ticker=>new Map((source[ticker]?.data||source[ticker]||[]).map(point=>[new Date(point.date).toISOString().slice(0,10),point.price])));
            add(name,[['date',...tickers],...dates.map(day=>[day,...maps.map(map=>map.get(day)??null)])]);
        };
        if(includeHistory){addHistory('bench',state.benchmarks);addHistory('prices',state.prices);}
        if(returnWorkbook)return book;
        XLSX.writeFile(book,`${modePrefix()}_comite_${date}.xlsx`);
    }
    function committeeRows(workbook,name){
        const sheet=workbook.Sheets[name];if(!sheet)return [];
        const grid=XLSX.utils.sheet_to_json(sheet,{header:1,defval:null,raw:true,range:0}),header=grid[0]||[];
        return grid.slice(1).map((row,index)=>Object.fromEntries(header.flatMap((label,column)=>{let value=row[column];if(typeof value==='number'&&String(label).includes('%')&&/(^|[^\\])%/.test(String(sheet[XLSX.utils.encode_cell({r:index+1,c:column})]?.z||'').replace(/"[^"]*"/g,'')))value*=100;const name=String(label||'').trim().toLowerCase();return [[name,value],[name.normalize('NFD').replace(/[\u0300-\u036f]/g,''),value]];})));
    }
    function loadPriorWorkbook(workbook){
        const typeSheet=findSheet(workbook,['Tipo Modelo']),tag=typeSheet?String(firstValue(committeeRows(workbook,typeSheet)[0]||{},['Tipo'])||'').toUpperCase():'';
        const fileMode=tag==='GICI'||!tag&&Boolean(findSheet(workbook,['GICI Estado']))?'GICI':'GDC';
        if(fileMode!==state.mode){if(fileMode==='GDC'&&state.mode==='GICI')switchMode('GDC');else throw new Error(`Este Excel es de ${fileMode}; selecciona Cartera modelo ${fileMode} antes de importarlo.`);}
        const transferSheet=findSheet(workbook,[`${modePrefix()} Transferencias`]);
        state.transferHistory[state.mode]=(transferSheet?committeeRows(workbook,transferSheet):[]).map(item=>({at:String(firstValue(item,['Fecha UTC'])||''),committeeDate:String(firstValue(item,['Fecha comite'])||''),source:String(firstValue(item,['Archivo origen'])||''),profile:String(firstValue(item,['Perfil'])||''),category:String(firstValue(item,['Categoria'])||''),from:normalizeIsin(firstValue(item,['ISIN origen'])),to:normalizeIsin(firstValue(item,['ISIN destino'])),share:Number(firstValue(item,['Peso dentro categoria (%)'])),portfolioShare:Number(firstValue(item,['Peso cartera (%)']))}));
        sharedCurrent.clear();sharedProposal.clear();
        const base=findSheet(workbook,['Carteras Modelo']);
        if(base){
            state.models=core.parseGrid(XLSX.utils.sheet_to_json(workbook.Sheets[base],{header:1,defval:null,raw:true}));
            if(state.mode==='GICI')state.models.forEach(portfolio=>portfolio.rows.forEach(row=>{if(core.key(row.generic)==='rv out bench')row.benchmarkTicker='BMA';if(core.key(row.generic)==='rf out bench')row.benchmarkTicker='BMC';}));
            if(state.mode==='GICI')syncGiciBenchmark(state.models);
            state.selected=0;state.source=`Excel ${modePrefix()} importado`;state.fundNames={};
            if(state.mode!=='GICI'||!state.scopes.GDC?.models?.length){
                state.benchmarkMeta=benchmarkCategorySheetToMap(workbook,findSheet(workbook,['bench categ','bench category','benchmark categ']));
                state.benchmarks=benchmarkSheetToSeriesMap(workbook,findSheet(workbook,['bench','benchmark','benchmarks']));
            }
            state.prices=Object.fromEntries(Object.entries(benchmarkSheetToSeriesMap(workbook,findSheet(workbook,['prices','precios','historicos','historico','posis']))).map(([key,value])=>[key.toUpperCase(),value.data]));
        }
        else if(!state.models.length)throw new Error(`El Excel ${modePrefix()} necesita la hoja Carteras Modelo.`);
        const viewSheet=findSheet(workbook,['GDC Views']);
        const importedViews=(viewSheet?committeeRows(workbook,viewSheet):[]).map(item=>{
            const rawDate=firstValue(item,['Fecha']);
            return {date:rawDate instanceof Date?rawDate.toISOString().slice(0,10):String(rawDate||'').slice(0,10),category:String(firstValue(item,['Categoria GDC'])||''),view:String(firstValue(item,['Vista'])||''),comment:String(firstValue(item,['Comentario'])||'')};
        });
        const prior=core.latestCommitteeViews(importedViews);
        state.viewHistory=prior.history;state.previousViewDate=prior.date;state.previousViews=prior.views;
        state.views=Object.fromEntries(Object.entries(prior.views).map(([key,value])=>[key,{...value}]));
        state.expected={};state.riskFreePct=0;state.rfMetrics={};
        const expectedSheet=findSheet(workbook,['GDC Expected']);
        for(const item of expectedSheet?committeeRows(workbook,expectedSheet):[]){
            const kind=String(firstValue(item,['Tipo'])||'').toUpperCase(),ticker=String(firstValue(item,['Ticker'])||'').toUpperCase();
            if(kind==='PARAMETRO'){const rate=parseNumber(firstValue(item,['Tasa libre riesgo (%)']));if(Number.isFinite(rate))state.riskFreePct=rate;}
            if(kind==='INDICE'&&ticker){const ret=parseNumber(firstValue(item,['Retorno esperado (%)'])),risk=parseNumber(firstValue(item,['Riesgo esperado (%)']));state.expected[ticker]={returnPct:Number.isFinite(ret)?ret:null,riskPct:Number.isFinite(risk)&&risk>=0?risk:null};}
        }
        const rfSheet=findSheet(workbook,['GDC RF']);
        for(const item of rfSheet?committeeRows(workbook,rfSheet):[]){
            const kind=String(firstValue(item,['Tipo'])||'').toUpperCase(),id=String(firstValue(item,['Identificador'])||'').toUpperCase();
            if(!id||!['INDICE','FONDO'].includes(kind))continue;
            const duration=parseNumber(firstValue(item,['Duracion modificada (anos)'])),ytm=parseNumber(firstValue(item,['YTM (%)']));
            state.rfMetrics[`${kind==='INDICE'?'B':'F'}:${id}`]={duration:Number.isFinite(duration)&&duration>=0?duration:null,ytm:Number.isFinite(ytm)?ytm:null};
        }
        const sheet=findSheet(workbook,[`${modePrefix()} Estado`]),allocationSheet=findSheet(workbook,['Asignacion']);
        const editionSheet=findSheet(workbook,[`${modePrefix()} Edicion`]);
        if(!sheet&&!allocationSheet&&!editionSheet){invalidateReport();render();return {positions:0,weights:0,baseOnly:true};}
        const namesSheet=findSheet(workbook,[`${modePrefix()} Nombres`]);
        state.scoreClassByIsin={};const scoreSheet=findSheet(workbook,[`${modePrefix()} Score`]);
        for(const item of scoreSheet?committeeRows(workbook,scoreSheet):[]){const isin=normalizeIsin(firstValue(item,['ISIN contratado'])),chosen=normalizeIsin(firstValue(item,['Clase utilizada para score'])),manual=String(firstValue(item,['Selección manual'])||'').toLowerCase();if(isin&&chosen&&['sí','si','yes'].includes(manual))state.scoreClassByIsin[isin]=chosen;}
        for(const item of namesSheet?committeeRows(workbook,namesSheet):[]){const isin=normalizeIsin(firstValue(item,['ISIN'])),name=String(firstValue(item,['Nombre fondo'])||'').trim();if(isin&&name)state.fundNames[isin]=name;}
        const groups=new Map();
        for(const item of sheet?committeeRows(workbook,sheet):[]){
            const name=String(firstValue(item,['Modelo'])||''),category=String(firstValue(item,['Categoria GDC'])||''),isin=normalizeIsin(firstValue(item,['ISIN']));
            const rawShare=firstValue(item,['Peso dentro categoria (%)']),share=rawShare==null||rawShare===''?0:parseNumber(rawShare);
            if(!name||!category||!isin||!Number.isFinite(share)||share<0)continue;
            const key=`${core.key(name)}|${core.key(category)}`;if(!groups.has(key))groups.set(key,[]);
            const savedName=String(firstValue(item,['Nombre fondo','Fondo seleccionado','Nombre'])||'').trim();
            if(savedName&&!record(isin)&&!state.fundNames[isin])state.fundNames[isin]=savedName;
            const rationale=String(firstValue(item,['Racional del fondo','Racional'])||'').trim();
            groups.get(key).push({isin,share,rationale,categoryWeight:parseNumber(firstValue(item,['Peso categoria cartera (%)']))});
        }
        let count=0,weights=0;
        for(const item of allocationSheet?committeeRows(workbook,allocationSheet):[]){
            const name=String(firstValue(item,['Modelo'])||''),category=String(firstValue(item,['Categoria GDC'])||'');
            const portfolio=state.models.find(candidate=>core.key(candidate.name)===core.key(name)),row=portfolio?.rows.find(candidate=>core.key(candidate.generic)===core.key(category));
            if(!row)continue;
            const weight=parseNumber(firstValue(item,['Peso cartera (%)']));
            if(!Number.isFinite(weight)||weight<0||weight>100)continue;
            row.portfolioWeight=weight;
            const initialWeight=parseNumber(firstValue(item,['Peso cartera inicial (%)']));
            row.currentPortfolioWeight=Number.isFinite(initialWeight)&&initialWeight>=0&&initialWeight<=100?initialWeight:weight;
            const type=String(firstValue(item,['Tipo activo'])||'');if(['RV','RF','Otros'].includes(type))row.assetType=type;
            const profile=String(firstValue(item,['Perfil RV'])||'');if(core.bands[profile])portfolio.profile=profile;
            weights++;
        }
        state.models.forEach(portfolio=>portfolio.rows.forEach(row=>{
            const previous=groups.get(`${core.key(portfolio.name)}|${core.key(row.generic)}`);if(!previous?.length)return;
            const unique=new Map();
            for(const {isin,share,rationale} of previous){
                const prior=unique.get(isin);
                unique.set(isin,{isin,share:(prior?.share||0)+share,...(rationale||prior?.rationale?{rationale:rationale||prior.rationale}:{})});
            }
            if(row.currentPortfolioWeight===undefined){
                const initialWeight=previous.find(item=>Number.isFinite(item.categoryWeight)&&item.categoryWeight>=0&&item.categoryWeight<=100)?.categoryWeight;
                if(initialWeight!==undefined)row.portfolioWeight=initialWeight;
                row.currentPortfolioWeight=row.portfolioWeight;
            }
            row.currentPositions=core.normalizePositions([...unique.values()]);
            row.proposedPositions=row.currentPositions.map(item=>({...item}));row.keepCurrent=true;count+=row.currentPositions.length;
        }));
        if(editionSheet){const entries=committeeRows(workbook,editionSheet);for(const portfolio of state.models)for(const row of portfolio.rows){
            const matches=entries.filter(item=>core.key(firstValue(item,['Modelo']))===core.key(portfolio.name)&&core.key(firstValue(item,['Categoria GDC']))===core.key(row.generic));if(!matches.length)continue;
            for(const [side,key] of [['Actual','currentPositions'],['Propuesta','proposedPositions']])row[key]=matches.filter(item=>core.key(firstValue(item,['Lado']))===core.key(side)).sort((a,b)=>Number(firstValue(a,['Orden']))-Number(firstValue(b,['Orden']))).map(item=>{
                const isin=normalizeIsin(firstValue(item,['ISIN'])),rawShare=firstValue(item,['Peso (%)']);
                const share=rawShare==null||rawShare===''?0:parseNumber(rawShare);
                const rationale=String(firstValue(item,['Racional del fondo','Racional'])||'').trim();
                return {isin,share,...(rationale?{rationale}:{})};
            }).filter(item=>item.isin&&Number.isFinite(item.share)&&item.share>=0);
            row.keepCurrent=String(firstValue(matches[0],['Mantener actuales'])).toUpperCase()==='SI';
            if(String(firstValue(matches[0],['Compartir actuales'])).toUpperCase()==='SI')sharedCurrent.add(row.id);
            if(String(firstValue(matches[0],['Compartir propuesta'])).toUpperCase()==='SI')sharedProposal.add(row.id);
        }}
        const settingsSheet=findSheet(workbook,[`${modePrefix()} Parametros`]);
        if(settingsSheet){const settings=Object.fromEntries(committeeRows(workbook,settingsSheet).map(item=>[firstValue(item,['Parametro']),firstValue(item,['Valor'])]));
            const selected=state.models.findIndex(item=>item.name===settings['Perfil seleccionado']);if(selected>=0)state.selected=selected;
            const date=String(settings['Fecha del comite']||'');if(/^\d{4}-\d{2}-\d{2}$/.test(date))state.committeeDate=date;
        }
        if(!count&&!weights)throw new Error('No hay modelos y categorias coincidentes con las carteras cargadas.');
        invalidateReport();render();return {positions:count,weights};
    }
    async function importPriorFile(){
        const file=document.getElementById('gdcPriorFile')?.files?.[0];if(!file)return;
        try{const result=loadPriorWorkbook(await readWorkbook(file));state.source=file.name;if(window.APP_CONFIDENTIAL)await SharedData.register(state.mode.toLowerCase(),file);render();renderScoringDataStatus();PortfolioWorkspace.scope='model';portfolioWorkflowRefresh();panel.querySelector('#gdcStatus').textContent=result.baseOnly?'Benchmark GDC cargado. Añade las posiciones y pesos de cartera para preparar el primer comité.':`${result.positions} posiciones anteriores y ${result.weights} pesos de categoria cargados. Revisa la banda RV y genera la nueva propuesta.`;document.getElementById('scoringDataStatus-gdc').textContent=file.name;}
        catch(error){panel.querySelector('#gdcStatus').textContent=error.message;document.getElementById('scoringDataStatus-gdc').textContent=`Error: ${error.message}`;}
        finally{const input=document.getElementById('gdcPriorFile');if(input)input.value='';}
    }
    function weightedMetric(items,key){return FinanceCore.weighted(items.map(item=>({weight:item.share,[key]:item.fund?.[key]})),key);}
    async function allocationPieImage(rows){
        if(!window.Plotly)return '';
        const active=rows.filter(row=>row.portfolioWeight>0);if(!active.length)return '';
        const chart=document.createElement('div');chart.style.cssText='position:fixed;left:-12000px;width:900px;height:520px';document.body.append(chart);
        try{
            await FinancialVisuals.newPlot(chart,[{type:'pie',labels:active.map(row=>row.generic),values:active.map(row=>row.portfolioWeight),hole:.38,textinfo:'label+percent',textposition:'outside',automargin:true,marker:{colors:['#164e78','#657d92','#168270','#9aa8b4','#776b92','#b47736','#427fa4','#548467','#a06597','#637d9e']}}],{title:'Asignación actual por categoría genérica',margin:{t:50,l:90,r:90,b:35},showlegend:false},{staticPlot:true});
            return await Plotly.toImage(chart,{format:'png',width:900,height:520}).catch(()=>'');
        }finally{Plotly.purge(chart);chart.remove();}
    }
    async function peerReportSection(row,item){
        const fund=item.fund,peer=peers(fund);
        const cohort=[...(peerIndex?.get(core.key(fund?.category))?.records.values()||[])].filter(candidate=>String(candidate.isin).toUpperCase()!==String(fund?.isin).toUpperCase()&&Number.isFinite(candidate.ter)&&candidate.ter>=0&&Number.isFinite(candidate.score));
        const metricMean=key=>{const valid=cohort.map(candidate=>candidate[key]).filter(Number.isFinite);return {value:valid.length?valid.reduce((sum,value)=>sum+value,0)/valid.length:NaN,count:valid.length};};
        const ret=metricMean('ret5'),risk=metricMean('risk5');
        let image='';
        if(fund&&Number.isFinite(fund.ter)&&Number.isFinite(fund.score)&&window.Plotly){
            const traces=[];
            if(cohort.length)traces.push({x:cohort.map(candidate=>candidate.ter),y:cohort.map(candidate=>candidate.score),mode:'markers',name:'Peers',marker:{color:'#a9b4be',size:6,opacity:.42},hoverinfo:'skip'});
            if(Number.isFinite(peer?.meanTer)&&Number.isFinite(peer?.meanScore))traces.push({x:[peer.meanTer],y:[peer.meanScore],mode:'markers',name:'Media peers',marker:{color:'#526474',size:14,symbol:'diamond'},text:[QualityCore.label(peer.meanScore)],hovertemplate:'Media peers<br>TER %{x:.2f}%<br>Calidad %{text}<extra></extra>'});
            const current=row.current.filter(position=>Number.isFinite(position.fund?.ter)&&Number.isFinite(position.fund?.score));
            if(current.length)traces.push({x:current.map(position=>position.fund.ter),y:current.map(position=>position.fund.score),mode:'markers',name:'Actual',marker:{color:'#7d8a97',size:26,symbol:'circle-open'},meta:{financialRole:'proposal'},text:current.map(position=>QualityCore.label(position.fund.score)),hovertemplate:'Actual<br>TER %{x:.2f}%<br>Calidad %{text}<extra></extra>'});
            traces.push({x:[fund.ter],y:[fund.score],mode:'markers',name:row.keepCurrent?'Sin cambio':'Propuesta',marker:{color:'#164e78',size:17,symbol:'circle'},meta:{financialRole:'origin'},text:[QualityCore.label(fund.score)],hovertemplate:'Fondo seleccionado<br>TER %{x:.2f}%<br>Calidad %{text}<extra></extra>'});
            const chart=document.createElement('div');chart.style.cssText='position:fixed;left:-12000px;width:1000px;height:300px';document.body.append(chart);
            try{await FinancialVisuals.newPlot(chart,traces,{title:'Calidad frente a TER',xaxis:{title:'TER (%)',automargin:true},yaxis:{title:'Score técnico (0–4) · estrellas orientativas',range:[-.25,4.25],zeroline:false,tickmode:'array',tickvals:[0,1,2,3,4],ticktext:[1,2,3,4,5].map(n=>`${n}★`)},margin:{t:38,l:100,r:25,b:58},legend:{orientation:'h',y:-.27}},{staticPlot:true});image=await Plotly.toImage(chart,{format:'png',width:1000,height:300}).catch(()=> '');}
            finally{Plotly.purge(chart);chart.remove();}
        }
        const cells=(label,value)=>`<tr><td>${label}</td><td>${value?esc(value.name||'Media de categoría'):'-'}</td><td>${QualityCore.withTechnical(value?.score,true)}</td><td>${metricPct(value?.ter)}</td><td>${metricPct(value?.ret5)}</td><td>${metricPct(value?.risk5)}</td></tr>`;
        const currentSummary={name:row.current.map(position=>position.fund?.name||position.isin).join('; '),score:weightedMetric(row.current,'score').value,ter:weightedMetric(row.current,'ter').value,ret5:weightedMetric(row.current,'ret5').value,risk5:weightedMetric(row.current,'risk5').value};
        const mean={name:`${fund?.category||row.generic} · ${peer?.count||0} peers`,score:peer?.meanScore,ter:peer?.meanTer,ret5:ret.value,risk5:risk.value};
        return `<section class="block report-keep-together gdc-peer-report"><h3>${esc(row.generic)} · ${esc(fund?.name||item.isin)}</h3><p>${esc(item.isin)} · peso en cartera ${fmt(item.weight)}% · ${esc(fund?.category||row.subcategories.join('; '))}</p>${image?`<figure><img src="${image}" alt="Calidad y TER de ${esc(row.generic)} frente a peers"></figure>`:'<p>Sin métricas suficientes para representar la comparación.</p>'}<table class="wide-report-table"><thead><tr><th>Referencia</th><th>Fondo</th><th>Calidad</th><th>TER</th><th>Ret 5A</th><th>Riesgo 5A</th></tr></thead><tbody>${row.keepCurrent?'':cells('Actual',row.current.length?currentSummary:null)}${cells(row.keepCurrent?'Sin cambio':'Propuesta',fund)}${cells('Media peers',mean)}</tbody></table><p class="gdc-peer-coverage">Ret 5A: ${ret.count}/${cohort.length} peers con dato; riesgo 5A: ${risk.count}/${cohort.length}. Las medias se calculan con los peers que tienen cada métrica.</p></section>`;
    }
    async function report(){
        commitPendingEditor();
        const selected=model();if(!selected)return;
        if(Math.abs(allocation().portfolioTotal-100)>.05)throw new Error('Normaliza los pesos de la cartera al 100% antes de generar el informe.');
        const rows=effectiveRows().filter(row=>row.portfolioWeight>0).map(row=>({...row,current:row.current.filter(fundedPosition),proposed:row.proposed.filter(fundedPosition)})),values=allocation(),score=coverage(rows,'score'),ter=coverage(rows,'ter');
        const peerSections=[];for(const row of rows)for(const item of row.proposed)peerSections.push(await peerReportSection(row,item));
        const comparable=rows.map(row=>({weight:row.portfolioWeight,current:weightedMetric(row.current,'ter'),proposed:weightedMetric(row.proposed,'ter')})).filter(item=>item.current.coverage>.999&&item.proposed.coverage>.999);
        const saving=comparable.length?comparable.reduce((sum,item)=>sum+item.weight/100*(item.current.value-item.proposed.value),0):NaN;
        const date=state.committeeDate;
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error('Introduce una fecha de comité válida.');
        const savingText=Number.isFinite(saving)
            ? `Reduccion estimada de TER: ${fmt(saving)} pp; cobertura ${comparable.reduce((sum,item)=>sum+item.weight,0).toFixed(1)}% del modelo. No equivale a un ahorro monetario sin AUM declarado.`
            : 'Reduccion de TER pendiente de informar las posiciones actuales y sus costes.';
        const positions=rows.flatMap(row=>row.proposed.map(item=>`<tr><td>${esc(row.generic)}</td><td>${fmt(row.weight)}%</td><td>${fmt(row.portfolioWeight)}%</td><td>${esc(row.current.map(position=>position.isin).join('; ')||'-')}</td><td>${esc(item.isin)}</td><td>${esc(item.fund?.name||fundName(item.isin)||'-')}</td><td class="gdc-report-rationale">${esc(item.rationale||'—').replace(/\n/g,'<br>')}</td><td>${esc(weightLabel(item.weight))}</td><td>${QualityCore.withTechnical(item.fund?.score,true)}</td><td>${metricPct(item.fund?.ter)}</td></tr>`)).join('');
        const metricRows=rows.flatMap(row=>row.proposed.map(item=>`<tr><td>${esc(row.generic)}<br><small>${esc(item.isin)}</small></td><td>${QualityCore.withTechnical(weightedMetric(row.current,'score').value,true)}</td><td>${metricPct(weightedMetric(row.current,'ter').value)}</td><td>${metricPct(weightedMetric(row.current,'ret5').value)}</td><td>${metricPct(weightedMetric(row.current,'risk5').value)}</td><td>${QualityCore.withTechnical(item.fund?.score,true)}</td><td>${metricPct(item.fund?.ter)}</td><td>${metricPct(item.fund?.ret5)}</td><td>${metricPct(item.fund?.risk5)}</td></tr>`)).join('');
        const peerSummary=rows.flatMap(row=>row.proposed.map(item=>{const peer=peers(item.fund),score=item.fund?.score,ter=item.fund?.ter;
            const quality=Number.isFinite(score)&&Number.isFinite(peer?.meanScore)?score-peer.meanScore:NaN;
            const cost=Number.isFinite(ter)&&Number.isFinite(peer?.meanTer)?ter-peer.meanTer:NaN;
            const klass=Number.isFinite(quality)&&Number.isFinite(cost)?quality>=0&&cost<=0?'good':quality<0&&cost>0?'bad':'':'';
            return `<tr><td>${esc(item.isin)}<br><small>${esc(item.fund?.name||'-')}</small></td><td>${esc(item.fund?.category||row.generic)}</td><td>${QualityCore.withTechnical(score,true)}</td><td>${QualityCore.withTechnical(peer?.meanScore,true)}</td><td>${metricPct(ter)}</td><td>${metricPct(peer?.meanTer)}</td><td class="${klass}">${Number.isFinite(quality)?`${quality>=0?'+':''}${fmt(quality)}`:'-'} / ${Number.isFinite(cost)?`${cost>=0?'+':''}${fmt(cost)} pp`:'-'}</td></tr>`;
        })).join('');
        const pie=await allocationPieImage(rows),band=values.band?`${values.band[0]}–${values.band[1]}%`:'Sin perfil asignado';
        const bandStatus=values.band?(values.portfolioRv>=values.band[0]-1e-6&&values.portfolioRv<=values.band[1]+1e-6?'Dentro de banda':'Fuera de banda'):'Pendiente';
        const viewRows=committeeCategories().map(row=>{const current=state.views[core.key(row.generic)]?.view||'',comment=state.views[core.key(row.generic)]?.comment||'',previous=state.previousViews[core.key(row.generic)]?.view||'';
            return `<tr><td>${esc(row.generic)}</td><td>${esc(benchmarkNames(row).join('; ')||'-')}</td><td>${esc(current||'Pendiente')}</td><td>${esc(state.previousViewDate?previous||'Sin view':'Sin comité previo')}</td><td>${esc(viewChange(row.generic))}</td><td>${esc(comment||'-')}</td></tr>`;
        }).join('');
        const expectedRows=expectedTickers().map(ticker=>{const stats=benchmarkStats(ticker),override=state.expected[ticker]||{},annual=Number.isFinite(override.returnPct)?override.returnPct/100:stats.cagr,risk=Number.isFinite(override.riskPct)?override.riskPct/100:stats.vol,projection=core.projection(annual,risk,state.riskFreePct/100),info=benchmarkInfo(ticker);
            const percent=value=>metricPct(value*100);
            const rolling=point=>`${percent(point?.value)}<br><small>${point?`${point.from} a ${point.to}`:'-'}</small>`;
            return `<tr><td>${esc(info.name)}<br><small>${esc(ticker)}</small></td><td>${esc(stats.from||'-')} a ${esc(stats.to||'-')}</td><td>${rolling(stats.rollingMin)}</td><td>${rolling(stats.rollingMax)}</td><td>${percent(stats.cagr)}</td><td>${percent(stats.vol)}</td><td>${percent(stats.drawdown)}</td><td>${percent(annual)}</td><td>${percent(risk)}</td><td>${percent(projection.min)} a ${percent(projection.max)}</td><td>${fmt(projection.sharpe)}</td></tr>`;
        }).join('');
        const forecastChart=await forecastImage();
        const rf=rfProfile(selected),rfRows=[['Benchmark RF',rf.benchmark],['Cartera RF',rf.portfolio]].map(([name,item])=>`<tr><th scope="row">${name}</th><td>${metricPct(item.ytm)}</td><td>${fmt(item.duration)}</td><td>${fmt(item.coverage*100)}%</td></tr>`).join('');
        const scoreNotes=[...new Map(rows.flatMap(row=>[...row.current,...row.proposed]).filter(item=>item.fund?.scoreClassIsin&&item.fund.scoreClassIsin!==item.isin).map(item=>[item.isin,item.fund])).entries()].map(([isin,fund])=>`<li>${esc(isin)}: score ${fmt(fund.score)} tomado de ${esc(fund.scoreClassIsin)} (${fund.scoreClassMatch==='revisar'?'candidato elegido manualmente; equivalencia sin confirmar':'clase equivalente identificada'}). TER ${fmt(fund.ter)}% del ISIN contratado; no se sustituye por el TER de la clase de referencia.</li>`).join('');
        const body=`<div class="report manager-report">
            <header class="cover"><h1>Comité ${modePrefix()} · ${esc(selected.name)}</h1><p>Revision mensual · ${date}</p></header>
            <section class="block"><h2>View de asset allocation · ${esc(date)}</h2><table class="wide-report-table"><thead><tr><th>Categoría benchmark</th><th>Índice Morningstar</th><th>View</th><th>Anterior ${esc(state.previousViewDate||'')}</th><th>Cambio</th><th>Racional</th></tr></thead><tbody>${viewRows}</tbody></table><p>UW y OW son señales relativas al benchmark y no modifican automáticamente los pesos de cada perfil.</p></section>
            <section class="block"><h2>Expected returns de índices</h2>${forecastChart?`<figure class="gdc-forecast-report"><img src="${forecastChart}" alt="Rentabilidad y riesgo esperados por índice; tamaño de burbuja según Sharpe"></figure>`:'<p>Sin datos suficientes para representar la nube de puntos.</p>'}<p>Azul: Sharpe positivo; gris: no positivo; círculo hueco: Sharpe no calculable. Tamaño creciente con Sharpe, limitado para facilitar la lectura.</p><table class="wide-report-table"><thead><tr><th>Índice</th><th>Histórico</th><th>Rolling 12M mín.</th><th>Rolling 12M máx.</th><th>CAGR</th><th>Vol. anual</th><th>Caída máx.</th><th>Ret. esperado</th><th>Riesgo esperado</th><th>Rango 1A 95%</th><th>Sharpe</th></tr></thead><tbody>${expectedRows}</tbody></table><p>Rolling 12M sobre cierres mensuales; los extremos abarcan todo el histórico disponible. Casillas manuales opcionales; en su ausencia se usan CAGR y volatilidad históricos. Rango 1A 95% = retorno esperado ± 1,96 × riesgo anualizado, supuesto normal orientativo, no intervalo de confianza de la media ni garantía. Sharpe con tasa libre de riesgo ${fmt(state.riskFreePct)}%.</p></section>
            <section class="block"><h2>Renta fija · YTM y duración modificada</h2><table class="wide-report-table"><thead><tr><th>Manga RF</th><th>YTM anual</th><th>Duración (años)</th><th>Cobertura</th></tr></thead><tbody>${rfRows}</tbody></table><p>Medias ponderadas dentro de RF. Solo se presentan cifras agregadas con cobertura completa de YTM y duración; YTM no garantiza retorno y duración es sensibilidad lineal aproximada.</p></section>
            <section class="block"><h2>Resumen de la cartera propuesta</h2><div class="summary gdc-report-summary">
                <div><span>Peso total cartera</span><strong>${fmt(values.portfolioTotal)}%</strong></div>
                <div><span>Fondos en cartera</span><strong>${fundCount(selected)}</strong></div>
                <div><span>Calidad ponderada</span><strong>${QualityCore.withTechnical(score.value)}</strong></div>
                <div><span>TER ponderado</span><strong>${fmt(ter.value)}%</strong></div>
            </div><p>${esc(statusText(rows))}</p><p>${savingText}</p>${scoreNotes?`<p>Calidad de referencia tomada de otra clase de la misma familia; TER siempre del ISIN contratado. El score es orientativo y no está recalculado por la diferencia de costes o rentabilidad neta entre clases:</p><ul>${scoreNotes}</ul>`:''}</section>
            <section class="block"><h2>Asignación y límites del perfil</h2><table class="wide-report-table"><thead><tr><th>Banda RV</th><th>Punto neutral</th><th>Posición en banda</th><th>RV benchmark</th><th>RV cartera</th><th>RF cartera</th><th>Otros</th><th>Estado</th></tr></thead><tbody><tr><td>${band}</td><td>${metricPct(values.neutral)}</td><td>${metricPct(values.bandPosition)}</td><td>${metricPct(values.benchmarkRv)}</td><td>${metricPct(values.portfolioRv)}</td><td>${metricPct(values.portfolioRf)}</td><td>${metricPct(values.portfolioOther)}</td><td>${bandStatus}</td></tr></tbody></table><p>Posición en banda = (RV cartera − límite inferior) / (límite superior − límite inferior) × 100. 0% equivale al mínimo, 50% al punto neutral y 100% al máximo; fuera de ese intervalo indica incumplimiento. Los pesos de Carteras Modelo son el benchmark fijo. Las categorías Otros no se imputan a RV ni RF.</p>${pie?`<figure class="gdc-allocation-pie" style="margin:10px 0;text-align:center"><img style="display:block;width:100%;max-width:900px;height:auto;margin:0 auto" src="${pie}" alt="Distribución de la cartera por categoría genérica"></figure>`:''}</section>
            <section class="block"><h2>Metodología y fuentes</h2><p>El benchmark utiliza pesos fijos; las categorías fuera del benchmark tienen peso de referencia cero. La comparación histórica no ajusta costes, impuestos ni cambio de divisa.</p><p>Fuente: ${esc(state.source)}. Score interno 0-4 convertido en 1-5 estrellas; media entre categorías orientativa. Peers Morningstar. Resultados no garantizados.</p></section>
            <section class="block"><h2>Posiciones actuales y propuesta</h2><table class="wide-report-table"><colgroup><col style="width:10%"><col style="width:6%"><col style="width:6%"><col style="width:13%"><col style="width:10%"><col style="width:16%"><col style="width:18%"><col style="width:7%"><col style="width:8%"><col style="width:6%"></colgroup>
                <thead><tr><th>Categoria</th><th>Bench</th><th>Cartera</th><th>ISIN actual(es)</th><th>ISIN seleccionado</th><th>Fondo seleccionado</th><th>Racional del fondo</th><th>Peso fondo</th><th>Calidad</th><th>TER</th></tr></thead>
                <tbody>${positions||'<tr><td colspan="10">Sin fondos con peso en este perfil.</td></tr>'}</tbody>
            </table></section>
            <section class="block"><h2>Metricas actuales frente a propuestas</h2><table class="wide-report-table">
                <thead><tr><th>Categoria</th><th>Calidad actual</th><th>TER actual</th><th>Ret 5A actual</th><th>Riesgo 5A actual</th><th>Calidad propuesta</th><th>TER propuesto</th><th>Ret 5A propuesto</th><th>Riesgo 5A propuesto</th></tr></thead>
                <tbody>${metricRows}</tbody>
            </table></section>
            <section class="block"><h2>Calidad y costes relativos a peers</h2><p>Cada fondo seleccionado se compara por separado con su categoria Morningstar. Las medias excluyen ese ISIN; los puntos actuales se mantienen aunque no haya cambios.</p></section>${peerSections.join('')}
            <section class="block"><h2>Resumen final frente a peers</h2><table class="wide-report-table"><thead><tr><th>ISIN / fondo final</th><th>Categoría</th><th>Calidad</th><th>Calidad peers</th><th>TER</th><th>TER peers</th><th>Δ Calidad / Δ TER</th></tr></thead><tbody>${peerSummary}</tbody></table><p>Verde: calidad igual o mayor y coste igual o menor que la media. Rojo: calidad menor y coste mayor. Los casos mixtos se muestran sin color.</p></section>
        </div>`;
        const reportDoc=new DOMParser().parseFromString(body,'text/html');
        state.reportHtml=`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"></head><body>${reportDoc.body.innerHTML}</body></html>`;
        ReportDesign.preview(panel.querySelector('#gdcReportPreview'),state.reportHtml);
        panel.classList.add('gdc-report-open');
    }
    function committeeReportHtml(){
        if(!state.models.length)throw new Error('Carga las carteras modelo antes de generar el informe de comité.');
        const date=state.committeeDate;if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error('Introduce una fecha de comité válida.');
        const profiles=state.models.map(portfolio=>{
            const values=core.allocation(portfolio),rows=effectiveRows(portfolio),score=coverage(rows,'score'),ter=coverage(rows,'ter');
            return {portfolio,values,score,ter,funds:finalPositions(portfolio),rf:rfProfile(portfolio)};
        });
        const views=committeeCategories().map(row=>{const choice=state.views[core.key(row.generic)]||{};
            return `<tr><td>${esc(row.generic)}</td><td>${esc(benchmarkNames(row).join('; ')||'-')}</td><td>${esc(choice.view||'Pendiente')}</td><td>${esc(viewChange(row.generic))}</td><td>${esc(choice.comment||'-')}</td></tr>`;
        }).join('');
        const summary=profiles.map(({portfolio,values,score,ter,funds})=>{
            const within=values.band&&values.portfolioRv>=values.band[0]-1e-6&&values.portfolioRv<=values.band[1]+1e-6;
            return `<tr><th scope="row">${esc(portfolio.name)}</th><td>${fmt(values.benchmarkRv)}%</td><td>${fmt(values.portfolioRv)}%</td><td>${values.band?`${values.band[0]}–${values.band[1]}%`:'-'}</td><td>${metricPct(values.bandPosition)}</td><td>${new Set(funds.map(({item})=>item.isin)).size}</td><td>${QualityCore.withTechnical(score.value,true)}</td><td>${metricPct(ter.value)}</td><td class="${Math.abs(values.portfolioTotal-100)>.05||values.band&&!within?'bad':''}">${fmt(values.portfolioTotal)}%${values.band&&!within?' · Fuera de banda':''}</td></tr>`;
        }).join('');
        const rfSummary=profiles.map(({portfolio,rf})=>`<tr><th scope="row">${esc(portfolio.name)}</th><td>${metricPct(rf.benchmark.ytm)}</td><td>${fmt(rf.benchmark.duration)}</td><td>${metricPct(rf.portfolio.ytm)}</td><td>${fmt(rf.portfolio.duration)}</td><td>${fmt(rf.portfolio.coverage*100)}%</td></tr>`).join('');
        const sections=profiles.map(({portfolio,values,score,ter,funds})=>{
            const allocations=portfolio.rows.map(row=>{
                const selected=positions(row,'proposed').filter(fundedPosition),view=state.views[core.key(row.generic)]?.view||'-';
                return `<tr><td>${esc(row.generic)}<br><small>${esc(benchmarkNames(row).join('; ')||'-')}</small></td><td>${fmt(row.weight)}%</td><td>${fmt(row.portfolioWeight)}%</td><td class="${row.portfolioWeight-row.weight>=0?'good':'bad'}">${row.portfolioWeight-row.weight>=0?'+':''}${fmt(row.portfolioWeight-row.weight)} pp</td><td>${esc(view)}</td><td>${esc(selected.map(item=>item.isin).join('; ')||'-')}</td></tr>`;
            }).join('');
            const fundRows=funds.map(({row,item})=>`<tr><td>${esc(row.generic)}</td><td>${esc(item.isin)}<br><small>${esc(fundName(item.isin)||item.fund?.name||'Sin nombre en el universo')}</small></td><td>${fmt(item.share)}%</td><td>${esc(weightLabel(item.weight))}</td><td class="gdc-report-rationale">${esc(item.rationale||'—').replace(/\n/g,'<br>')}</td><td>${QualityCore.withTechnical(item.fund?.score,true)}</td><td>${metricPct(item.fund?.ter)}</td><td>${item.fund?.scoreClassIsin&&item.fund.scoreClassIsin!==item.isin?`${esc(item.fund.scoreClassIsin)}${item.fund.scoreClassMatch==='revisar'?' · revisar':''}`:'-'}</td></tr>`).join('');
            const warnings=[Math.abs(values.portfolioTotal-100)>.05?`Los pesos suman ${fmt(values.portfolioTotal)}%; revisa la cartera antes de utilizarla.`:'',portfolio.rows.some(row=>row.portfolioWeight>0&&!positions(row,'proposed').some(item=>item.isin&&item.weight>0))?'Hay categorías con peso sin fondo seleccionado.':''].filter(Boolean);
            return `<section class="block"><h2>${esc(portfolio.name)}</h2><p>RV ${fmt(values.portfolioRv)}% · banda ${values.band?`${values.band[0]}–${values.band[1]}%`:'sin asignar'} · neutral ${metricPct(values.neutral)} · posición en banda ${metricPct(values.bandPosition)} · ${new Set(funds.map(({item})=>item.isin)).size} fondos · calidad ${fmt(score.value)} (cobertura ${fmt(score.coverage*100)}%) · TER ${metricPct(ter.value)} (cobertura ${fmt(ter.coverage*100)}%).</p>${warnings.map(warning=>`<p class="bad">${esc(warning)}</p>`).join('')}<h3>Asignación por categoría</h3><table class="wide-report-table"><thead><tr><th>Categoría / índice</th><th>Bench</th><th>Cartera</th><th>Desviación</th><th>View</th><th>ISIN finales</th></tr></thead><tbody>${allocations}</tbody></table><h3>Fondos finales</h3><table class="wide-report-table"><thead><tr><th>Categoría</th><th>ISIN / fondo</th><th>Dentro categoría</th><th>En cartera</th><th>Racional del fondo</th><th>Calidad</th><th>TER</th><th>Clase para score</th></tr></thead><tbody>${fundRows||'<tr><td colspan="8">Sin fondos seleccionados.</td></tr>'}</tbody></table></section>`;
        }).join('');
        return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"></head><body><div class="report manager-report"><header class="cover"><h1>Comité ${modePrefix()} · carteras modelo</h1><p>${esc(date)} · resumen de todos los perfiles</p></header><section class="block"><h2>View de asset allocation</h2><table class="wide-report-table"><thead><tr><th>Categoría benchmark</th><th>Índice Morningstar</th><th>View</th><th>Cambio ${esc(state.previousViewDate||'vs anterior')}</th><th>Racional</th></tr></thead><tbody>${views}</tbody></table><p>UW, Neutral y OW son views relativos al benchmark. Los pesos de cada perfil se ajustan por separado.</p></section><section class="block"><h2>Resumen de perfiles</h2><table class="wide-report-table"><thead><tr><th>Perfil</th><th>RV bench</th><th>RV cartera</th><th>Banda RV</th><th>En banda</th><th>Fondos</th><th>Calidad</th><th>TER</th><th>Total</th></tr></thead><tbody>${summary}</tbody></table><p>Fondos = ISIN distintos con peso positivo en la selección final. Calidad y TER ponderados sobre el peso con dato; las coberturas figuran en el detalle.</p></section><section class="block"><h2>Renta fija por perfil</h2><table class="wide-report-table"><thead><tr><th>Perfil</th><th>YTM bench RF</th><th>Dur. bench RF</th><th>YTM cartera RF</th><th>Dur. cartera RF</th><th>Cobertura cartera</th></tr></thead><tbody>${rfSummary}</tbody></table><p>YTM y duración modificada son medias ponderadas dentro de RF; sin cobertura completa se muestran pendientes. YTM no garantiza retorno.</p></section>${sections}<footer>Fuente: ${esc(state.source||'Excel de carteras modelo')}. Benchmark fijo según los pesos importados. Desviación = peso de cartera menos peso de benchmark, en puntos porcentuales. Posición en banda = (RV cartera − mínimo RV) / amplitud de banda × 100. La calidad usa el score técnico del ranking (0–4) convertido en 1–5 estrellas; si procede de otra clase, es orientativa y no se recalcula por la diferencia de costes. El TER siempre corresponde al ISIN contratado. Una clase marcada «revisar» requiere confirmar equivalencia. No se incluyen costes de transacción, impuestos ni garantías de rentabilidad.</footer></div></body></html>`;
    }
    function committeeReport(){commitPendingEditor();state.committeeReportHtml=committeeReportHtml();ReportDesign.preview(panel.querySelector('#gdcReportPreview'),state.committeeReportHtml);panel.classList.add('gdc-report-open');return state.committeeReportHtml;}
    function historyRows(){
        const prices=fundHistories(),benchmarks={...loadedPortfolio?.benchmarks,...state.benchmarks};
        const find=(source,key)=>source[key]||Object.entries(source).find(([ticker])=>ticker.toLowerCase()===key.toLowerCase())?.[1];
        return effectiveRows().flatMap(row=>row.proposed.filter(fundedPosition).map(item=>{
            const ticker=String(benchmarkTickers(row)[0]||'').toUpperCase(),fund=find(prices,item.isin),bench=find(benchmarks,ticker);
            if(!fund||!bench)return {row,item,ticker,reason:!ticker?'Índice sin mapear':!fund?'Falta histórico del fondo':'Falta histórico del índice'};
            try{return {row,item,ticker,result:MultiAssetCompare.compare([{ticker:item.isin,name:fundName(item.isin)||item.isin,data:fund.data||fund}], 'ALL',0,{ticker,name:benchmarkInfo(ticker).name,data:bench.data||bench})};}
            catch(error){return {row,item,ticker,reason:error.message};}
        }));
    }
    const horizonKeys=['oneMonth','threeMonths','ytd','sixMonths','oneYear','threeYears','fiveYears','sinceStart'];
    const horizonLabels=['1M','3M','YTD','6M','1A','3A anual','5A anual','Inicio'];
    function horizonAlpha(result,key){
        const asset=result?.assets[0],direct=asset?.horizonAlphas?.[key];if(Number.isFinite(direct))return {value:direct,excess:false};
        if(!['oneMonth','threeMonths'].includes(key))return {value:NaN,excess:false};
        const fund=asset?.horizons?.[key],bench=result?.benchmark?.horizons?.[key];
        return {value:Number.isFinite(fund)&&Number.isFinite(bench)?fund-bench:NaN,excess:true};
    }
    function historyDetail(entry){
        const result=entry.result;if(!result)return '';
        const fund=result.assets[0],bench=result.benchmark,info=benchmarkInfo(entry.ticker),metric=value=>Number.isFinite(value)?`${(value*100).toFixed(2)}%`:'-',name=fundName(entry.item.isin)||entry.item.isin;
        const metrics=[['Fondo',name,entry.item.isin,fund],['Índice',info.name,info.ticker,bench]].map(([kind,label,id,item])=>`<tr><td>${esc(kind)} · ${esc(label)}<br><small>${esc(id)}</small></td><td>${metric(item?.total)}</td><td>${metric(item?.annual)}</td><td>${metric(item?.vol)}</td><td>${metric(item?.drawdown)}</td><td>${Number.isFinite(item?.sharpe)?fmt(item.sharpe):'-'}</td><td>${kind==='Fondo'&&Number.isFinite(item?.beta)?fmt(item.beta):'-'}</td><td>${kind==='Fondo'?metric(item?.alpha):'-'}</td></tr>`).join('');
        const returns=[['Fondo',fund],['Índice',bench]].map(([label,item])=>`<tr><th>${esc(label)}</th>${horizonKeys.map(key=>`<td>${metric(item?.horizons?.[key])}</td>`).join('')}</tr>`).join('');
        const alphas=horizonKeys.map(key=>{const item=horizonAlpha(result,key);return `<td class="${Number.isFinite(item.value)?item.value>=0?'good':'bad':''}" title="${item.excess?'Exceso de retorno acumulado; histórico insuficiente para alfa de Jensen':'Alfa de Jensen anualizada'}">${metric(item.value)}${item.excess&&Number.isFinite(item.value)?'*':''}</td>`;}).join('');
        return `<h4>Métricas frente al índice</h4><table class="wide-report-table gdc-history-detail-table"><thead><tr><th>Serie</th><th>Ret. periodo</th><th>Ret. anual</th><th>Vol.</th><th>Caída máx.</th><th>Sharpe</th><th>Beta</th><th>Alfa anual</th></tr></thead><tbody>${metrics}</tbody></table><h4>Rentabilidad y alfa por plazo</h4><table class="wide-report-table gdc-history-detail-table"><thead><tr><th>Serie</th>${horizonLabels.map(label=>`<th>${label}</th>`).join('')}</tr></thead><tbody>${returns}<tr class="gdc-alpha-row"><th>Alfa / exceso fondo–índice</th>${alphas}</tr></tbody></table><p class="gdc-peer-coverage">* En plazos cortos sin cuatro retornos emparejados, se muestra exceso acumulado de retorno, no alfa de Jensen.</p>`;
    }
    function historicalTable(forReport=false){
        const metric=value=>Number.isFinite(value)?`${(value*100).toFixed(2)}%`:'-';
        if(forReport){
            const metrics=state.history.map(({row,item,ticker,result,reason})=>{const asset=result?.assets[0],info=benchmarkInfo(ticker);return `<tr><td>${esc(fundName(item.isin)||item.isin)}<br><small>${esc(item.isin)}</small></td><td>${esc(row.generic)}</td><td>${esc(info.name)}<br><small>${esc(info.ticker)}</small></td><td>${metric(asset?.total)}</td><td>${metric(asset?.annual)}</td><td>${metric(asset?.vol)}</td><td class="${Number.isFinite(asset?.alpha)?asset.alpha>=0?'good':'bad':''}">${metric(asset?.alpha)}</td><td>${Number.isFinite(asset?.beta)?fmt(asset.beta):'-'}</td><td>${metric(asset?.drawdown)}</td><td>${esc(reason||'Comparable')}</td></tr>`;}).join('');
            return `<table class="wide-report-table gdc-history-report-table"><thead><tr><th>Fondo / ISIN</th><th>Categoría</th><th>Índice / ticker</th><th>Ret. periodo</th><th>Ret. anual</th><th>Vol.</th><th>Alfa anual</th><th>Beta</th><th>Caída máx.</th><th>Estado</th></tr></thead><tbody>${metrics}</tbody></table>`;
        }
        return `<table class="wide-report-table gdc-history-table"><thead><tr><th>Fondo / ISIN</th><th>Categoría GDC</th><th>Índice Morningstar</th><th>Periodo común</th><th>Ret. periodo</th><th>Ret. anual</th><th>Vol.</th><th>Alfa anual</th><th>Alfa/exceso 1M</th><th>Alfa/exceso 3M</th><th>Alfa 6M</th><th>Alfa YTD</th><th>Beta</th><th>Caída máx.</th><th>Estado</th></tr></thead><tbody>${state.history.map(({row,item,ticker,result,reason})=>{const asset=result?.assets[0],info=benchmarkInfo(ticker),name=fundName(item.isin);return `<tr><td>${name?esc(name):forReport?esc(item.isin):`<input class="gdc-history-name" data-gdc-history-name="${esc(item.isin)}" aria-label="Nombre de ${esc(item.isin)}" placeholder="Añadir nombre del fondo">`}<br><small>${esc(item.isin)}</small></td><td>${esc(row.generic)}<br><small>${esc(row.subcategories.join('; '))}</small></td><td>${esc(info.name||'-')}<br><small>${esc(info.ticker||'-')}${info.category?` · ${esc(info.category)}`:''}</small></td><td>${result?`${result.rows[0].date.toISOString().slice(0,10)} a ${result.rows.at(-1).date.toISOString().slice(0,10)}`:'-'}</td><td>${metric(asset?.total)}</td><td>${metric(asset?.annual)}</td><td>${metric(asset?.vol)}</td><td class="${Number.isFinite(asset?.alpha)?asset.alpha>=0?'good':'bad':''}">${metric(asset?.alpha)}</td>${['oneMonth','threeMonths','sixMonths','ytd'].map(key=>{const value=horizonAlpha(result,key).value;return `<td class="${Number.isFinite(value)?value>=0?'good':'bad':''}">${metric(value)}</td>`;}).join('')}<td>${Number.isFinite(asset?.beta)?fmt(asset.beta):'-'}</td><td>${metric(asset?.drawdown)}</td><td>${esc(reason||'Comparable')}</td></tr>`;}).join('')}</tbody></table>`;
    }
    function runHistory(){
        if(!model())throw new Error('Carga primero una cartera modelo.');
        state.history=historyRows();state.historyHtml='';
        const select=panel.querySelector('#gdcHistorySelect'),previous=select.value;
        select.innerHTML=state.history.map(({item,ticker},index)=>`<option value="${index}">${esc(fundName(item.isin)||item.isin)} · ${esc(item.isin)} / ${esc(benchmarkInfo(ticker).name||'sin índice')} (${esc(ticker)})</option>`).join('');
        if([...select.options].some(option=>option.value===previous))select.value=previous;
        panel.querySelector('#gdcHistoryTable').innerHTML=historicalTable();
        showHistory();
        panel.querySelector('#gdcHistoryStatus').textContent=`${state.history.filter(item=>item.result).length}/${state.history.length} fondos comparables. Se usan fechas comunes y retornos según la frecuencia detectada; sin conversión automática de divisa.`;
    }
    function showHistory(){
        const selected=state.history[Number(panel.querySelector('#gdcHistorySelect').value)],container=panel.querySelector('#gdcHistoryCharts');
        container.innerHTML='';if(!selected?.result){container.textContent=selected?.reason||'Sin comparación disponible.';return;}
        container.innerHTML=MultiAssetCompare.resultsHtml('gdcHistorical');
        MultiAssetCompare.renderResults(container,selected.result,'gdcHistorical',{rollingPair:true,showBenchmarkMetrics:true});
        const horizon=container.querySelector('#gdcHistoricalHorizonBody');
        const cells=horizonKeys.map(key=>{const item=horizonAlpha(selected.result,key),value=item.value;return `<td class="${Number.isFinite(value)?value>=0?'good':'bad':''}" title="${item.excess?'Exceso de retorno acumulado':'Alfa de Jensen anualizada'}">${Number.isFinite(value)?`${(value*100).toFixed(2)}%${item.excess?'*':''}`:'-'}</td>`;}).join('');
        horizon.insertAdjacentHTML('beforeend',`<tr class="gdc-alpha-row"><th>Alfa / exceso · ${esc(fundName(selected.item.isin)||selected.item.isin)} frente a ${esc(benchmarkInfo(selected.ticker).name)} (${esc(selected.ticker)})</th>${cells}</tr>`);
        horizon.closest('.proposal-chart-scroll').insertAdjacentHTML('afterend','<p class="gdc-peer-coverage">* Si faltan cuatro retornos emparejados en 1M o 3M se muestra exceso acumulado, no alfa de Jensen.</p>');
    }
    async function historicalReport(){
        if(!state.history.length)runHistory();
        const figures=[];
        for(const entry of state.history.filter(item=>item.result)){
            const result=entry.result,chart=document.createElement('div');chart.style.cssText='position:fixed;left:-12000px;width:950px;height:340px';document.body.append(chart);
            try{const info=benchmarkInfo(entry.ticker),fund=fundName(entry.item.isin)||entry.item.isin;await FinancialVisuals.newPlot(chart,[{x:result.rows.map(row=>row.date),y:result.assets[0].base100,name:`${fund} (${entry.item.isin})`,type:'scatter',mode:'lines',line:{color:'#164e78',width:2.5}},{x:result.rows.map(row=>row.date),y:result.benchmark.base100,name:`${info.name} (${info.ticker})`,type:'scatter',mode:'lines',line:{color:'#78828c',width:2.5}}],{title:`${fund} frente a ${info.name}`,yaxis:{title:'Base 100'},margin:{t:50,l:60,r:20,b:75},legend:{orientation:'h',y:-.2}},{staticPlot:true});
                const image=await Plotly.toImage(chart,{format:'png',width:950,height:340});figures.push(`<section class="block gdc-history-report"><div class="report-keep-together"><h3>${esc(fund)} (${esc(entry.item.isin)}) · ${esc(info.name)} (${esc(info.ticker)})</h3><figure><img style="width:100%;height:auto" src="${image}" alt="Evolución fondo frente a índice"></figure></div>${historyDetail(entry)}</section>`);
            }finally{Plotly.purge(chart);chart.remove();}
        }
        state.historyHtml=`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"></head><body><div class="report manager-report"><header class="cover"><h1>${modePrefix()} · comparativa histórica</h1><p>${esc(model().name)} · ${new Date().toLocaleDateString('es-ES')}</p></header><section class="block"><h2>Resumen de fondos frente a índices Morningstar</h2>${historicalTable(true)}</section>${figures.join('')}<footer>Retorno y volatilidad anualizados según la frecuencia observada; alfa de Jensen anualizada y beta sobre fechas comunes. En 1M/3M sin cuatro retornos emparejados se muestra exceso de retorno acumulado, no alfa de Jensen. Las series deben ser comparables en divisa y ajustes. Los fondos sin histórico suficiente figuran como pendientes.</footer></div></body></html>`;
        return state.historyHtml;
    }
    function exportHistoryExcel(){
        if(!state.history.length)runHistory();
        const book=XLSX.utils.book_new(),summary=[['Fondo','ISIN','Categoría GDC','Índice Morningstar','Ticker índice','Categoría Morningstar','Inicio','Fin','Retorno periodo (%)','Retorno anual (%)','Volatilidad (%)','Alfa anual (%)','Alfa/exceso 1M (%)','Alfa/exceso 3M (%)','Alfa 6M (%)','Alfa YTD (%)','Beta','Caída máxima (%)','Estado']];
        state.history.forEach((entry,index)=>{const asset=entry.result?.assets[0],rows=entry.result?.rows||[];
            const info=benchmarkInfo(entry.ticker),percent=value=>Number.isFinite(value)?value*100:'';
            summary.push([fundName(entry.item.isin),entry.item.isin,entry.row.generic,info.name,info.ticker,info.category,rows[0]?.date.toISOString().slice(0,10)||'',rows.at(-1)?.date.toISOString().slice(0,10)||'',percent(asset?.total),percent(asset?.annual),percent(asset?.vol),percent(asset?.alpha),...['oneMonth','threeMonths','sixMonths','ytd'].map(key=>percent(horizonAlpha(entry.result,key).value)),Number.isFinite(asset?.beta)?asset.beta:'',percent(asset?.drawdown),entry.reason||'Comparable']);
            if(!rows.length)return;const bench=entry.result.benchmark,grid=[['Rentabilidad / alfa por plazo (%)',...horizonLabels],['Fondo',...horizonKeys.map(key=>percent(asset.horizons[key]))],['Índice',...horizonKeys.map(key=>percent(bench.horizons[key]))],['Alfa / exceso',...horizonKeys.map(key=>percent(horizonAlpha(entry.result,key).value))],[],['Fecha','Fondo base 100','Índice base 100'],...rows.map((row,i)=>[row.date.toISOString().slice(0,10),asset.base100[i],bench.base100[i]])];
            XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(grid),`Fondo ${index+1}`);
        });
        XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(summary),'Resumen');
        XLSX.writeFile(book,`${modePrefix()}_comparativa_${new Date().toISOString().slice(0,10)}.xlsx`);
    }
    function init(){
        panel=document.getElementById('workspaceModel');if(!panel)return;
        panel.innerHTML=`<div class="workspace-heading"><div><h3>Cartera modelo GDC</h3></div><div class="gdc-mode-tabs" role="group" aria-label="Tipo de cartera modelo"><button type="button" data-gdc-mode="GDC">Cartera modelo GDC</button><button type="button" data-gdc-mode="GICI">Cartera modelo GICI</button></div></div><div class="workspace-tools"><label class="gdc-upload">Importar Excel base <input id="gdcFile" type="file" accept=".xlsx,.xls"></label><label class="gdc-upload">Selección del mes anterior <input id="gdcPriorFile" type="file" accept=".xlsx,.xls"></label><label id="giciImport" class="gdc-upload" hidden>Importar comité GICI <input id="giciPriorFile" type="file" accept=".xlsx,.xls"></label><select id="gdcModels" aria-label="Cartera modelo"></select><button type="button" id="gdcExport"><i class="fa-solid fa-file-excel" aria-hidden="true"></i> Exportar Excel mensual</button><button type="button" id="gdcReport"><i class="fa-solid fa-file-lines" aria-hidden="true"></i> Generar informe</button><button type="button" id="gdcPdf"><i class="fa-solid fa-file-pdf" aria-hidden="true"></i> Descargar PDF</button></div><p id="gdcSource" class="workspace-context"></p><div id="gdcControls"><div class="gdc-risk-controls"><label class="workspace-context">Limite de tracking error anual (%) <input id="gdcMaxTe" type="number" min="0" step="0.1" placeholder="Sin definir"></label><label class="workspace-context"><input id="gdcComparable" type="checkbox"> Confirmo misma divisa y series comparables (distribuciones/ajustes)</label></div><p id="gdcStatus" class="workspace-status" role="status"></p><div id="gdcWeightChart" class="gdc-weight-chart"></div><div class="proposal-chart-scroll"><table class="wide-report-table gdc-selection-table"><thead><tr><th>Categoria y mapeo</th><th>Peso</th><th>Posiciones actuales</th><th>Selección de fondos, racional y pesos</th><th>Propuesta</th><th>Peers</th></tr></thead><tbody id="gdcBody"></tbody></table></div></div><div id="gdcReportPreview"></div>`;
        panel.querySelector('.gdc-risk-controls').remove();
        panel.querySelector('#gdcSource').insertAdjacentHTML('afterend','<p id="gdcTransferStatus" class="workspace-status" role="status" hidden></p>');
        panel.querySelector('#gdcReport').innerHTML='<i class="fa-solid fa-file-lines" aria-hidden="true"></i> Informe perfil';
        panel.querySelector('#gdcPdf').innerHTML='<i class="fa-solid fa-file-pdf" aria-hidden="true"></i> PDF perfil';
        panel.querySelector('#gdcPdf').insertAdjacentHTML('afterend','<button type="button" id="gdcCommitteeReport"><i class="fa-solid fa-table-list" aria-hidden="true"></i> Informe comité</button><button type="button" id="gdcCommitteePdf"><i class="fa-solid fa-file-pdf" aria-hidden="true"></i> PDF comité</button>');
        panel.querySelector('#gdcControls').insertAdjacentHTML('afterbegin','<section class="gdc-views"><div class="gdc-views-heading"><h4>View mensual de asset allocation</h4><label>Fecha del comité <input id="gdcCommitteeDate" type="date"></label></div><div class="proposal-chart-scroll"><table class="wide-report-table gdc-views-table"><thead><tr><th>Categoría del benchmark</th><th>UW</th><th>Neutral</th><th>OW</th><th id="gdcViewPrevious">Cambio vs comité anterior</th><th>Racional</th></tr></thead><tbody id="gdcViewBody"></tbody></table></div><p class="workspace-context">UW y OW expresan el view relativo al benchmark; no modifican automáticamente los pesos. Ajusta cada perfil de forma explícita para respetar su banda de RV.</p></section>');
        panel.querySelector('#gdcFile').closest('label').remove();
        panel.querySelector('#gdcStatus').insertAdjacentHTML('beforebegin','<div class="gdc-allocation-controls"><label>Perfil de riesgo<select id="gdcProfile" aria-label="Perfil de riesgo"></select></label><button type="button" id="gdcNormalizeWeights"><i class="fa-solid fa-scale-balanced" aria-hidden="true"></i> Normalizar pesos de cartera</button></div><div id="gdcAllocationSummary" class="gdc-allocation-summary"></div><div class="gdc-band-axis"><span>0% RV</span><div class="gdc-band-track"><div id="gdcRvBand"></div><div id="gdcRvNeutral" title="Punto neutral"></div><div id="gdcRvMarker" title="Cartera"></div></div><span>100% RV</span></div><p class="workspace-context">La banda se controla con los pesos de la cartera. El benchmark importado no cambia. Revisa la clasificación RV/RF/Otros de cada categoría.</p>');
        panel.querySelector('.gdc-band-axis').insertAdjacentHTML('afterend','<p class="workspace-context">Posición en banda = (RV cartera − límite inferior) / (límite superior − límite inferior) × 100. El 0% es el mínimo, el 50% el punto neutral y el 100% el máximo; valores fuera de 0–100% indican incumplimiento.</p>');
        panel.querySelector('.gdc-band-axis').insertAdjacentHTML('beforebegin','<div class="gdc-band-editor"><label>Objetivo dentro de la banda <input id="gdcBandTarget" type="range" min="0" max="100" step="1" disabled></label><label><input id="gdcBandNumber" type="number" min="0" max="100" step="0.01" disabled aria-label="Posición objetivo en la banda">%</label><button type="button" id="gdcApplyBand" disabled>Aplicar a este perfil</button></div>');
        panel.querySelector('.gdc-band-axis').insertAdjacentHTML('afterend','<p class="workspace-context">Al aplicar, se ajustan proporcionalmente las categorías RV y RF con peso positivo; las de 0% no se activan y Otros conserva su peso. El benchmark y los demás perfiles no cambian. Si el objetivo no es alcanzable con las categorías activas, se avisa sin modificar los pesos.</p>');
        const sticky=document.createElement('div'),allocationSticky=document.createElement('div');sticky.className='gdc-sticky';allocationSticky.className='gdc-allocation-sticky';panel.querySelector('.workspace-heading').after(sticky);sticky.append(panel.querySelector('.workspace-tools'),allocationSticky);for(const selector of ['.gdc-allocation-controls','#gdcAllocationSummary','.gdc-band-editor','.gdc-band-axis'])allocationSticky.append(panel.querySelector(selector));
        panel.querySelector('#gdcWeightChart').insertAdjacentHTML('afterend','<div id="gdcDeviationChart" class="gdc-weight-chart"></div>');
        panel.querySelector('.gdc-selection-table').closest('.proposal-chart-scroll').insertAdjacentHTML('afterend','<section id="gdcPositionChanges" hidden><h4 class="gdc-overview-title">Cartera del perfil · antes y después</h4><p class="workspace-context">Antes usa los pesos de partida de las categorías y sus posiciones actuales. Después usa los pesos editados y la selección efectiva, incluidas las posiciones que se mantienen. El peso de cada fondo es su reparto dentro de la categoría multiplicado por el peso de esa categoría.</p><div class="gdc-position-comparison"><div><div id="gdcCategoryChanges"></div></div><div><div id="gdcFundChanges"></div></div></div></section><h4 class="gdc-overview-title">Resumen de perfiles</h4><div id="gdcProfileOverviewChart" class="gdc-overview-chart"></div><div id="gdcCategoryOverviewChart" class="gdc-overview-chart"></div>');
        panel.querySelector('#gdcCategoryOverviewChart').insertAdjacentHTML('afterend','<section id="gdcExpected" class="gdc-estimates"></section><section id="gdcRf" class="gdc-estimates"></section>');
        panel.querySelector('#gdcCategoryOverviewChart').insertAdjacentHTML('afterend','<section class="gdc-benchmark-risk"><h4 class="gdc-overview-title">Riesgo histórico de los benchmarks</h4><p id="gdcBenchmarkDrawdownNote" class="workspace-context"></p><div class="gdc-benchmark-risk-grid"><div id="gdcBenchmarkRecoveryChart"></div><div id="gdcBenchmarkDrawdownChart"></div></div></section>');
        panel.querySelector('#gdcBenchmarkDrawdownChart').insertAdjacentHTML('afterend','<div class="gdc-benchmark-rolling"><label>Plazo rolling <select id="gdcBenchmarkRollingYears" aria-label="Plazo de rentabilidad rolling"></select></label><p id="gdcBenchmarkRollingNote" class="workspace-context"></p><div id="gdcBenchmarkRollingChart"></div></div>');
        panel.querySelector('.gdc-selection-table thead tr').innerHTML='<th>Categoría genérica y mapeo</th><th>Índice Morningstar</th><th>Benchmark fijo</th><th>Peso cartera</th><th>Posiciones actuales</th><th>Selección de fondos</th><th>Propuesta</th><th>Peers</th>';
        panel.querySelector('.gdc-selection-table').closest('.proposal-chart-scroll').insertAdjacentHTML('beforebegin','<p class="workspace-context">Las casillas comparten solo los ISIN. Cada perfil conserva su reparto. Para guardar un fondo en seguimiento, deja su peso al 0 %. Los informes incluyen las posiciones con peso positivo. Al editar un peso de categoría, las demás se ajustan proporcionalmente al 100%. La calidad puede usar la mejor clase equivalente; el TER es siempre del ISIN contratado. Si eliges un candidato marcado «Revisar», confirma su equivalencia. El score de otra clase es orientativo: no se recalcula por la diferencia de costes.</p>');
        panel.querySelector('#gdcRf').insertAdjacentHTML('afterend','<section class="gdc-history"><h4 class="gdc-overview-title">Comparativa de fondos frente a índices</h4><div class="workspace-tools"><button type="button" id="gdcHistoryRun">Comparar fondos</button><select id="gdcHistorySelect" aria-label="Fondo para visualizar"></select><button type="button" id="gdcHistoryPdf">Descargar informe PDF</button><button type="button" id="gdcHistoryExcel">Exportar histórico Excel</button></div><p id="gdcHistoryStatus" class="workspace-status" role="status"></p><div id="gdcHistoryTable" class="proposal-chart-scroll"></div><div id="gdcHistoryCharts"></div></section>');
        panel.querySelector('#gdcHistoryRun').addEventListener('click',()=>{try{runHistory();}catch(error){panel.querySelector('#gdcHistoryStatus').textContent=error.message;}});
        panel.querySelector('#gdcHistoryTable').addEventListener('change',event=>{const input=event.target.closest('[data-gdc-history-name]');if(!input)return;const isin=normalizeIsin(input.dataset.gdcHistoryName),name=input.value.trim();if(name)state.fundNames[isin]=name;else delete state.fundNames[isin];invalidateReport();setTimeout(runHistory,0);});
        panel.querySelector('#gdcHistorySelect').addEventListener('change',showHistory);
        panel.querySelector('#gdcHistoryPdf').addEventListener('click',async()=>{try{await ReportDesign.downloadPdf(await historicalReport(),`${modePrefix()}_comparativa_${model().name.replace(/[^a-z0-9_-]/gi,'_')}.pdf`);}catch(error){panel.querySelector('#gdcHistoryStatus').textContent=error.message;}});
        panel.querySelector('#gdcHistoryExcel').addEventListener('click',()=>{try{exportHistoryExcel();}catch(error){panel.querySelector('#gdcHistoryStatus').textContent=error.message;}});
        panel.querySelector('#gdcPriorFile').closest('label').hidden=true;
        panel.querySelector('#gdcPriorFile').closest('label').style.display='none';
        panel.querySelector('#gdcModels').hidden=true;panel.querySelector('#gdcModels').style.display='none';
        panel.querySelector('#gdcPriorFile').addEventListener('change',importPriorFile);
        document.getElementById('giciPriorFile').addEventListener('change',async event=>{const file=event.target.files?.[0];if(!file)return;try{const workbook=await readWorkbook(file),typeSheet=findSheet(workbook,['Tipo Modelo']),tag=typeSheet?String(XLSX.utils.sheet_to_json(workbook.Sheets[typeSheet])[0]?.Tipo||'').toUpperCase():'';if(tag!=='GICI'&&!findSheet(workbook,['GICI Estado']))throw new Error('El archivo no corresponde a un comité GICI.');switchMode('GICI');loadPriorWorkbook(workbook);state.source=file.name;if(window.APP_CONFIDENTIAL)await SharedData.register('gici',file);render();document.getElementById('scoringDataStatus-gici').textContent=file.name;panel.querySelector('#gdcStatus').textContent=`Comité GICI importado: ${file.name}`;}catch(error){document.getElementById('scoringDataStatus-gici').textContent=`Error: ${error.message}`;panel.querySelector('#gdcStatus').textContent=error.message;}finally{event.target.value='';}});
        panel.querySelectorAll('[data-gdc-mode]').forEach(button=>button.addEventListener('click',()=>switchMode(button.dataset.gdcMode)));
        panel.querySelector('#gdcCommitteeDate').addEventListener('change',event=>{state.committeeDate=event.target.value;invalidateReport();});
        panel.querySelector('#gdcModels').addEventListener('change',event=>{state.selected=Number(event.target.value);invalidateReport();render();});
        panel.querySelector('#gdcProfile').addEventListener('change',event=>{
            const profile=event.target.value,other=state.models.findIndex((item,index)=>index!==state.selected&&core.profile(item.profile||item.name)===profile);
            if(other>=0)state.selected=other;
            else model().profile=profile;
            invalidateReport();render();
        });
        panel.querySelector('#gdcNormalizeWeights').addEventListener('click',normalizeAllocation);
        panel.querySelector('#gdcBandTarget').addEventListener('input',event=>{panel.querySelector('#gdcBandNumber').value=event.target.value;});
        panel.querySelector('#gdcBandNumber').addEventListener('input',event=>{if(event.target.value!=='')panel.querySelector('#gdcBandTarget').value=event.target.value;});
        panel.querySelector('#gdcApplyBand').addEventListener('click',applyBand);
        panel.querySelector('#gdcBandTarget').addEventListener('change',applyBand);
        panel.querySelector('#gdcBandNumber').addEventListener('change',()=>{if(panel.querySelector('#gdcBandNumber').value!=='')applyBand();});
        panel.querySelector('#gdcBenchmarkRollingYears').addEventListener('change',event=>{rollingYears=Number(event.target.value);renderedRolling='';renderBenchmarkRolling();});
        panel.querySelector('#gdcExport').addEventListener('click',()=>{try{commitPendingEditor();exportExcel();}catch(error){panel.querySelector('#gdcStatus').textContent=error.message;}});
        if(window.APP_CONFIDENTIAL){
            panel.querySelector('#gdcExport').textContent='Descargar copia Excel mensual';
            panel.querySelector('#gdcRf').insertAdjacentHTML('beforebegin','<div class="workspace-tools"><button type="button" id="gdcSaveRfSource">Guardar cambios RF en BBDD</button><small>Guarda YTM y duración en la base compartida del Excel de categorización. La actualización del comité guarda su propia copia de estos parámetros.</small></div>');
            panel.querySelector('#gdcSaveRfSource').addEventListener('click',async()=>{try{panel.querySelector('#gdcStatus').textContent=await SharedData.saveCategoryView('rf');}catch(error){panel.querySelector('#gdcStatus').textContent=error.name==='AbortError'?'Guardado cancelado; origen sin modificar.':error.message;}});
            panel.querySelector('#gdcExport').insertAdjacentHTML('afterend','<button type="button" id="gdcUpdateSource">Actualizar archivo de origen</button><small>Guarda los pesos de cartera en «Asignacion» y la posición en banda en «Resumen». «Carteras Modelo» contiene el benchmark.</small>');
            panel.querySelector('#gdcSource').insertAdjacentHTML('beforebegin','<section id="gdcSourceSaveStatus" role="status" aria-live="polite"></section>');
            panel.querySelector('#gdcUpdateSource').addEventListener('click',async()=>{try{commitPendingEditor();panel.querySelector('#gdcStatus').textContent=await SharedData.saveModel();}catch(error){SharedData.state.saveResults||={};SharedData.state.saveResults[state.mode.toLowerCase()]={status:error.name==='AbortError'?'cancelled':'error',message:error.message,details:error.details,at:Date.now()};renderSaveStatus();panel.querySelector('#gdcStatus').textContent=error.message;}});
        }
        panel.querySelector('#gdcReport').addEventListener('click',()=>report().catch(error=>panel.querySelector('#gdcStatus').textContent=error.message));
        panel.querySelector('#gdcPdf').addEventListener('click',async()=>{try{if(!state.reportHtml)await report();if(state.reportHtml)await ReportDesign.downloadPdf(state.reportHtml,`${modePrefix()}_${model().name.replace(/[^a-z0-9_-]/gi,'_')}.pdf`);}catch(error){panel.querySelector('#gdcStatus').textContent=error.message;}});
        panel.querySelector('#gdcCommitteeReport').addEventListener('click',()=>{try{committeeReport();}catch(error){panel.querySelector('#gdcStatus').textContent=error.message;}});
        panel.querySelector('#gdcCommitteePdf').addEventListener('click',async()=>{try{if(!state.committeeReportHtml)committeeReport();await ReportDesign.downloadPdf(state.committeeReportHtml,`${modePrefix()}_comite_${state.committeeDate}.pdf`);}catch(error){panel.querySelector('#gdcStatus').textContent=error.message;}});
        panel.addEventListener('focusin',event=>{if(event.target.dataset.gdcUniverse!==undefined)populateUniverse(event.target,event.target.previousElementSibling?.value||'');});
        panel.addEventListener('input',event=>{if(event.target.dataset.gdcRationale!==undefined){editRationale(event.target);return;}if(event.target.dataset.gdcWeight!==undefined)previewFinalWeights(event.target);if(event.target.matches('input,textarea,select')&&!event.target.matches('[data-gdc-universe-search]')){event.target.dataset.gdcDirty='true';event.target.setCustomValidity('');}const search=event.target.closest('[data-gdc-universe-search]');if(search){const select=search.nextElementSibling;if(select?.dataset.gdcUniverse!==undefined)populateUniverse(select,search.value);}});
        panel.addEventListener('change',event=>{
            const el=event.target,slot=el.dataset.gdcSelect??el.dataset.gdcUniverse??el.dataset.gdcWeight;
            if(!el.isConnected)return;
            if(el.matches('input,textarea,select')){if(!el.checkValidity()){el.reportValidity();return;}delete el.dataset.gdcDirty;}
            if(slot!==undefined){const [index,position]=slot.split(':').map(Number);if(el.dataset.gdcWeight!==undefined)positionWeight(index,position,el.value);else if(el.dataset.gdcUniverse===undefined||el.value)select(index,el.value,position);}
            else if(el.dataset.gdcRationale!==undefined)editRationale(el);
            else if(el.dataset.gdcScoreClass!==undefined){const isin=el.dataset.gdcScoreClass;if(el.value)state.scoreClassByIsin[isin]=el.value;else delete state.scoreClassByIsin[isin];invalidateReport();render();}
            else if(el.id==='gdcRiskFree'){const value=Number(String(el.value).replace(',','.'));if(Number.isFinite(value)){state.riskFreePct=value;invalidateReport();renderExpected();}}
            else if(el.dataset.gdcExpectedReturn!==undefined||el.dataset.gdcExpectedRisk!==undefined){const ticker=el.dataset.gdcExpectedReturn??el.dataset.gdcExpectedRisk;const key=el.dataset.gdcExpectedReturn!==undefined?'returnPct':'riskPct',value=el.value===''?null:Number(String(el.value).replace(',','.'));if(value!==null&&(!Number.isFinite(value)||key==='riskPct'&&value<0)){panel.querySelector('#gdcStatus').textContent='Introduce un supuesto numérico válido.';return;}state.expected[ticker]={...state.expected[ticker],[key]:value};invalidateReport();renderExpected();}
            else if(el.dataset.gdcRfDuration!==undefined||el.dataset.gdcRfYtm!==undefined){const id=el.dataset.gdcRfDuration??el.dataset.gdcRfYtm,key=el.dataset.gdcRfDuration!==undefined?'duration':'ytm',value=el.value===''?null:Number(String(el.value).replace(',','.'));try{setRfMetric(id,key,value);}catch(error){panel.querySelector('#gdcStatus').textContent=error.message;}}
            else if(el.dataset.gdcShareCurrent!==undefined)shareWithProfiles(Number(el.dataset.gdcShareCurrent),'current',el.checked);
            else if(el.dataset.gdcShareProposal!==undefined)shareWithProfiles(Number(el.dataset.gdcShareProposal),'proposal',el.checked);
            else if(el.dataset.gdcView!==undefined){const row=committeeCategories()[Number(el.dataset.gdcView)];if(row){const key=core.key(row.generic);state.views[key]={...state.views[key],view:el.value};invalidateReport();renderViewTable();refreshViewIndicators();}}
            else if(el.dataset.gdcViewComment!==undefined){const row=committeeCategories()[Number(el.dataset.gdcViewComment)];if(row){const key=core.key(row.generic);state.views[key]={...state.views[key],comment:el.value.trim()};invalidateReport();}}
            else if(el.dataset.gdcCurrentWeight!==undefined){const [index,position]=el.dataset.gdcCurrentWeight.split(':').map(Number);currentWeight(index,position,el.value);}
            else if(el.dataset.gdcCurrent!==undefined)current(Number(el.dataset.gdcCurrent),el.value);
            else if(el.dataset.gdcKeep!==undefined)keepCurrent(Number(el.dataset.gdcKeep),el.checked);
            else if(el.dataset.gdcPortfolioWeight!==undefined)portfolioWeight(Number(el.dataset.gdcPortfolioWeight),el.value);
            else if(el.dataset.gdcAssetType!==undefined){model().rows[Number(el.dataset.gdcAssetType)].assetType=el.value;invalidateReport();render();}
        });
        panel.addEventListener('click',event=>{const button=event.target.closest('button');if(!button)return;if(button.dataset.gdcAdd!==undefined)addPosition(Number(button.dataset.gdcAdd));else if(button.dataset.gdcRemove!==undefined){const [index,slot]=button.dataset.gdcRemove.split(':').map(Number);removePosition(index,slot,'proposal');}else if(button.dataset.gdcRemoveCurrent!==undefined){const [index,slot]=button.dataset.gdcRemoveCurrent.split(':').map(Number);removePosition(index,slot,'current');}});
        render();
    }
    return {init,loadWorkbook,loadPriorWorkbook,exportExcel,plotForecast,forecastPoints,render,select,current,scoredFund,switchMode,committeeReportHtml,fundCount,rfProfile,benchmarkTickers,setRfMetric,mergeRfMetrics,renderSaveStatus,commitPendingEditor,sourceSignature,aggregateTransferScopes,previewAggregateTransfer,applyAggregateTransfer,state};
})();
