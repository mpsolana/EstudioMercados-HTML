const UniverseComparisonCharts=(()=>{
 const core=ComparisonExtensionsCore;
 const valueForMoneyAxes=Object.freeze({x:'ter',y:'score',size:'aum'});
 const colors=['#204f78','#566f86','#8295a5','#344e65','#9babb8','#173950'];
 const bands=['#e5e9ed','#c9d2da','#9baab7','#63798d'];
 const esc=value=>escapeHtml(String(value??''));
 const valueText=(value,family)=>Number.isFinite(value)?value.toLocaleString('es-ES',{maximumFractionDigits:2})+(family.pct?' %':''):'—';
 let host,category='',categoryContext='';
 const scatterRenders=new WeakMap();
 function leaderCrossesBox(from,to,box){
  let enter=0,exit=1;
  for(const [axis,min,max] of [['x',box.left,box.right],['y',box.top,box.bottom]]){
   const delta=to[axis]-from[axis];
   if(!delta){if(from[axis]<min||from[axis]>max)return false;continue;}
   const a=(min-from[axis])/delta,b=(max-from[axis])/delta;
   enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
   if(enter>exit)return false;
  }
  return true;
 }
 function scatterCallouts(chart){
  const {xaxis,yaxis}=chart._fullLayout,width=xaxis._length,height=yaxis._length;
  const points=chart.data.filter(trace=>trace.visible!==false&&trace.visible!=='legendonly'&&(trace.meta?.callout||trace.name==='Media categoría')).map(trace=>({
   trace,x:xaxis.d2p(trace.x[0]),y:yaxis.d2p(trace.y[0]),radius:trace.marker.size/2+5
  })).filter(point=>point.x>=0&&point.x<=width&&point.y>=0&&point.y<=height);
  const placed=[],annotations=[],fontSize=10;
  const measure=document.createElement('canvas').getContext('2d');
  const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
  for(const point of points){
   const label=point.trace.meta?.callout;
   if(!label)continue;
   measure.font='bold '+fontSize+'px Arial';
   const textWidth=Math.min(175,Math.max(126,Math.ceil(measure.measureText(label.title).width)+4));
   measure.font=fontSize+'px Arial';
   let fundName=label.name;
   while(measure.measureText(fundName).width>textWidth){
    const shortened=fundName.endsWith('…')?fundName.slice(0,-2):fundName.slice(0,-1);
    fundName=shortened+'…';
   }
   const halfWidth=(textWidth+12)/2,halfHeight=20;
   if(width<2*halfWidth+12||height<2*halfHeight+12)continue;
   const blocked=points.map(({x,y,radius})=>({left:x-radius,right:x+radius,top:y-radius,bottom:y+radius}));
   const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
   const candidates=[];
   for(const distance of [0,28,58,98,150,230]){
    for(const [dx,dy] of [[1,-1],[-1,-1],[1,1],[-1,1],[0,-1],[0,1],[1,0],[-1,0]]){
     const x=clamp(point.x+dx*(halfWidth+point.radius+8+distance),halfWidth+6,width-halfWidth-6);
     const y=clamp(point.y+dy*(halfHeight+point.radius+7+distance),halfHeight+6,height-halfHeight-6);
     candidates.push({x,y,left:x-halfWidth,right:x+halfWidth,top:y-halfHeight,bottom:y+halfHeight});
    }
   }
   const available=candidates.filter(candidate=>!blocked.some(marker=>overlaps(candidate,marker))&&!placed.some(other=>overlaps(candidate,other.bounds)));
   const box=available.find(candidate=>!placed.some(other=>leaderCrossesBox(point,candidate,other.bounds)||leaderCrossesBox(other.point,other.box,candidate)))||available[0];
   if(!box)continue;
   placed.push({point,box,bounds:{left:box.left-6,right:box.right+6,top:box.top-6,bottom:box.bottom+6}});
   annotations.push({text:`<b>${esc(label.title)}</b><br>${esc(fundName)}`,
    xref:'paper',yref:'paper',x:point.x/width,y:1-point.y/height,ax:box.x-point.x,ay:box.y-point.y,
    showarrow:true,arrowhead:0,arrowwidth:1,arrowcolor:'#758b9d',standoff:point.radius-2,
    xanchor:'center',yanchor:'middle',width:textWidth,align:'left',borderpad:5,borderwidth:1,bordercolor:'#cbd8e2',
    bgcolor:'#ffffff',font:{family:'Arial',size:fontSize,color:'#263b4c'}});
  }
  return annotations;
 }
 function renderScatter(chart,traces,layout){
  const previous=scatterRenders.get(chart);
  if(previous?.afterPlot)chart.removeListener?.('plotly_afterplot',previous.afterPlot);
  const render={};
  scatterRenders.set(chart,render);
  return FinancialVisuals.newPlot(chart,traces,layout,{responsive:true,displaylogo:false}).then(()=>{
   if(scatterRenders.get(chart)!==render||!chart._fullLayout)return;
   let lastGeometry='';
   render.afterPlot=()=>{
    const {xaxis,yaxis}=chart._fullLayout;
    const geometry=JSON.stringify([xaxis.range,yaxis.range,xaxis._length,yaxis._length,chart.data.map(trace=>trace.visible)]);
    if(lastGeometry===geometry)return;
    lastGeometry=geometry;
    requestAnimationFrame(()=>{
     if(scatterRenders.get(chart)===render&&chart._fullLayout&&lastGeometry===geometry)Plotly.relayout(chart,{annotations:scatterCallouts(chart)});
    });
   };
   chart.on('plotly_afterplot',render.afterPlot);
   render.afterPlot();
  });
 }
 function init(){
  const before=document.getElementById('fundUniverseValueForMoneyChart');if(!before)return;
  host=document.createElement('section');host.id='universeExtraCharts';host.className='universe-extra-charts';
  host.innerHTML=`<div class="universe-chart-controls"><label>Indicador de las dos gráficas<select id="universeExtraMetric">${Object.entries(core.families).map(([key,family])=>`<option value="${key}">${family.label}</option>`).join('')}</select></label><label>Categoría de peers<select id="universeExtraCategory"></select></label></div><p id="universeExtraStatus" role="status">Selecciona un fondo origen en la comparativa.</p><div class="universe-extra-grid"><section><h3>Comparación por indicador</h3><div id="universeMetricBarChart"></div></section><section><h3>Posición frente al rango de peers</h3><div id="universeMetricRangeChart"></div><div class="universe-band-legend">${['P5–P25','P25–P50','P50–P75','P75–P95'].map((label,i)=>`<span><i style="background:${bands[i]}"></i>${label}</span>`).join('')}</div></section></div><p id="universeExtraMethod"></p>`;
  before.after(host);
  host.querySelector('#universeExtraMetric').addEventListener('change',()=>render());
  host.querySelector('#universeExtraCategory').addEventListener('change',event=>{category=event.target.value;render();});
 }
 function empty(message){
  if(!host)return;host.querySelector('#universeExtraStatus').textContent=message;
  for(const id of ['universeMetricBarChart','universeMetricRangeChart']){const el=document.getElementById(id);if(window.Plotly)Plotly.purge(el);el.replaceChildren();}
  host.querySelector('#universeExtraMethod').textContent='';
 }
 function indicatorCharts(selected,peers,family,excludedIsins,compact=false){
  const keys=family.keys,labels=keys.map(key=>/\d+$/.test(key)?key.match(/\d+$/)[0]+(key.endsWith('1')?' año':' años'):'Último dato');
  const ranges=core.ranges(peers,keys,excludedIsins);
  const fullName=item=>item.mean?item.role:compact?`${item.role} · ${item.record.isin}`:`${item.role} · ${item.record.name} · ${item.record.isin}`;
  const traceStyle=(item,i)=>({
   name:esc(fullName(item)),
   ...(item.group?{legendgroup:item.group,legendgrouptitle:{text:item.role},showlegend:selected.findIndex(other=>other.group===item.group)===i}:{}),
   marker:{color:item.mean?'#63798d':item.role==='Propuesta'?'#417eae':fundUniverseGroupStyles[item.group]?.color||colors[i%colors.length]}
  });
  const traces=selected.map((item,i)=>({type:'bar',...traceStyle(item,i),x:labels,y:keys.map(key=>Number.isFinite(item.record[key])?item.record[key]:null),text:keys.map(key=>!item.group&&Number.isFinite(item.record[key])?valueText(item.record[key],family):''),textposition:'outside',cliponaxis:false,customdata:keys.map(()=>esc(item.record.category||'Sin categoría')+' · '+esc(item.record.currency||'Divisa sin informar')),hovertemplate:'%{x}<br>%{y:.2f}'+(family.pct?' %':'')+'<br>%{customdata}<extra>%{fullData.name}</extra>'}));
  const shared={paper_bgcolor:'#ffffff',plot_bgcolor:'#ffffff',font:{family:'Arial, sans-serif',color:'#263b4c',size:12},height:490,margin:{t:35,l:60,r:25,b:160},yaxis:{title:family.label+(family.pct?' (%)':''),gridcolor:'#e4e9ed',zerolinecolor:'#97a8b5',automargin:true},legend:{orientation:'h',y:-.25,x:0},hoverlabel:{namelength:-1}};
  // Keep the same subdued palette and marker identity in both charts.
  if(compact)Object.assign(shared,{width:960,height:410,margin:{t:40,l:70,r:25,b:115},legend:{orientation:'h',xref:'container',yref:'container',x:.05,y:.03,yanchor:'bottom'}});
  const shapes=[];ranges.forEach((item,index)=>{if(!item.values)return;for(let i=0;i<4;i++)shapes.push({type:'rect',x0:index-.32,x1:index+.32,y0:item.values[i],y1:item.values[i+1],fillcolor:bands[i],line:{color:'#ffffff',width:1},layer:'below'});});
  const points=selected.map((item,i)=>{
   const style=traceStyle(item,i);
   return {type:'scatter',mode:item.group?'markers':'markers+text',...style,x:keys.map((_,j)=>j+(i-(selected.length-1)/2)*Math.min(.12,.5/selected.length)),y:keys.map(key=>Number.isFinite(item.record[key])?item.record[key]:null),marker:{...style.marker,size:10,symbol:item.mean?'diamond':fundUniverseGroupStyles[item.group]?.symbol||['circle','diamond','triangle-up','square','x'][i%5],line:{color:'#ffffff',width:1}},text:keys.map(key=>!item.group&&Number.isFinite(item.record[key])?valueText(item.record[key],family):''),textfont:{size:11},textposition:'top center',cliponaxis:false,hovertemplate:'%{y:.2f}'+(family.pct?' %':'')+'<extra>%{fullData.name}</extra>'};
  });
  const extent=[...points.flatMap(trace=>trace.y).filter(Number.isFinite),...ranges.flatMap(item=>item.values||[])],min=extent.length?Math.min(...extent):0,max=extent.length?Math.max(...extent):1,pad=Math.max((max-min)*.15,Math.abs(max)*.03,.05);
  return [{data:traces,layout:{...shared,bargap:.25,barmode:'group'}},{data:points,layout:{...shared,shapes,xaxis:{tickmode:'array',tickvals:keys.map((_,i)=>i),ticktext:labels,range:[-.6,keys.length-.4],zeroline:false,showgrid:false},yaxis:{...shared.yaxis,range:[min-pad,max+pad]},annotations:ranges.map((item,i)=>({x:i,y:1.04,yref:'paper',text:`n=${item.count}${item.count<5?' · sin rango':''}`,showarrow:false,captureevents:true,hovertext:item.values?item.values.map((value,j)=>['P5','P25','P50','P75','P95'][j]+': '+valueText(value,family)).join('<br>'):'Se necesitan al menos 5 peers válidos para mostrar el rango.',font:{size:11,color:'#52687a'}}))}}];

 }
 function reportContext(origin,proposals,keys){
  const proposedIsins=new Set(proposals.map(record=>record.isin));
  const {entries,excluded}=fundUniverseComparableSelection(origin,null,false);
  const currency=String(origin.currency||'').trim().toUpperCase(),category=normalizeHeaderLabel(origin.category||'');
  const peers=category?[...new Map((fundUniverseState?.records||[]).filter(record=>record.isin&&record.isin!==origin.isin&&!excluded.has(record.isin)&&normalizeHeaderLabel(record.category||'')===category&&(!currency||String(record.currency||'').trim().toUpperCase()===currency)).map(record=>[record.isin,record])).values()]:[];
  const mean=proposals.length?null:{name:'Media de la categoría',category:origin.category,currency:origin.currency};
  if(mean)for(const key of keys){
   const values=peers.map(record=>record[key]).filter(Number.isFinite);
   mean[key]=values.length?values.reduce((sum,value)=>sum+value,0)/values.length:NaN;
  }
  return {peers,mean,comparables:entries.filter(item=>!proposedIsins.has(item.record.isin))};
 }
 async function reportImages(origin,proposals,metric,anchorRole,{peers,mean,comparables}){
  const selected=[{record:origin,role:anchorRole},...comparables.map(item=>({...item,role:item.label})),
   ...proposals.map(record=>({record,role:'Propuesta'})),...(mean?[{record:mean,role:mean.name,mean:true}]:[])];
  const family=core.families[metric]||core.families.ret;
  if(!selected.some(item=>family.keys.some(key=>Number.isFinite(item.record[key])))&&!peers.some(record=>family.keys.some(key=>Number.isFinite(record[key]))))return {images:[],family:family.label};
  const charts=indicatorCharts(selected,origin.currency?peers:[],family,selected.map(item=>item.record.isin),true);
  const div=document.createElement('div');div.style.cssText='position:fixed;left:-12000px;width:960px;height:410px';document.body.append(div);
  const images=[];
  try{
   for(const {data,layout} of charts){
    await Plotly.react(div,data,layout,{staticPlot:true});
    images.push(await Plotly.toImage(div,{format:'png',width:960,height:410,scale:1.75}));
   }
  }finally{Plotly.purge(div);div.remove();}
  return {images,family:family.label};
 }
 function render(origin,comparisons,proposed,excluded){
  if(!host)return;
  if(!window.Plotly){empty('No se ha podido cargar la biblioteca de gráficos. Recarga la aplicación.');return;}
  if(!fundUniverseState?.records?.length){empty('Carga el universo para visualizar las dos gráficas.');return;}
  origin ||= resolveFundUniverseInput(document.getElementById('fundUniverseCompareOriginInput')?.value);
  if(!origin){empty('Selecciona un fondo origen en la comparativa.');return;}
  proposed=proposed===undefined?fundUniverseCompareSelectedProposed():proposed;
  if(!comparisons){({entries:comparisons,excluded}=fundUniverseComparableSelection(origin,proposed));}
  const selected=[{record:origin,role:'Origen'},...comparisons.map(item=>({...item,role:item.label})),...(proposed&&fundUniverseCompareShowsProposed()?[{record:proposed,role:'Propuesto'}]:[])];
  const filters=fundUniverseCompareFilters(),cats=compareFilterValues(filters.category);
  const options=[...new Set((cats.length?cats:[origin.category]).filter(Boolean))];
  const context=origin.isin+'|'+options.join('|');if(categoryContext!==context||!options.includes(category)){category=options.includes(origin.category)?origin.category:options[0]||'';categoryContext=context;}
  const categorySelect=host.querySelector('#universeExtraCategory');categorySelect.innerHTML=options.length?options.map(name=>`<option ${name===category?'selected':''}>${esc(name)}</option>`).join(''):'<option value="">Sin categoría</option>';
  const currency=String(origin.currency||'').trim().toUpperCase();
  const peers=category?(fundUniverseState.records||[]).filter(record=>!excluded.has(record.isin)&&fundRecordMatchesCompareFilters(record,{category,manager:filters.manager})&&(!currency||String(record.currency||'').trim().toUpperCase()===currency)):[];
  const family=core.families[host.querySelector('#universeExtraMetric').value]||core.families.ret;
  const charts=indicatorCharts(selected,peers,family,[...selected.map(item=>item.record.isin),...(proposed?[proposed.isin]:[])]);
  for(const [index,id] of ['universeMetricBarChart','universeMetricRangeChart'].entries()){
   const el=document.getElementById(id),{data,layout}=charts[index];
   if(el._fullLayout)Plotly.react(el,data,layout,{responsive:true,displaylogo:false});
   else Plotly.newPlot(el,data,layout,{responsive:true,displaylogo:false});
  }
  const mismatch=selected.some(item=>normalizeHeaderLabel(item.record.category||'')!==normalizeHeaderLabel(category)||currency&&String(item.record.currency||'').trim().toUpperCase()!==currency);
  host.querySelector('#universeExtraStatus').textContent=`Peers: ${category||'categoría sin informar'}${currency?' · '+currency:''}. Se aplican los filtros de gestora.${!currency?' La divisa del origen no está informada: verifica la homogeneidad de monedas antes de interpretar el rango.':''}${mismatch?' Hay fondos seleccionados de otra categoría o divisa: sus puntos no son directamente comparables con este rango.':''}`;
  host.querySelector('#universeExtraMethod').textContent='Bandas numéricas P5–P25–P50–P75–P95, con al menos 5 peers válidos por horizonte; se excluyen los ISIN representados y los duplicados. n indica la muestra de cada horizonte. No son intervalos de confianza. Los datos ausentes se dejan en blanco. Valores del ranking cargado: se conserva su fecha de corte y convención de rentabilidad; no se recalculan con precios. No se estima un periodo desde inicio común sin ese dato en la fuente.'+(family===core.families.score?' El eje de calidad utiliza el score técnico del Excel, no las estrellas.':'');
 }
 document.addEventListener('DOMContentLoaded',init);
 return {render,empty,renderScatter,reportContext,reportImages,valueForMoneyAxes};
})();
