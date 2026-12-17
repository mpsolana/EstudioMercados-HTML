const UniverseComparisonCharts=(()=>{
 const core=ComparisonExtensionsCore;
 const colors=['#204f78','#566f86','#8295a5','#344e65','#9babb8','#173950'];
 const bands=['#e5e9ed','#c9d2da','#9baab7','#63798d'];
 const esc=value=>escapeHtml(String(value??''));
 const valueText=(value,family)=>Number.isFinite(value)?value.toLocaleString('es-ES',{maximumFractionDigits:2})+(family.pct?' %':''):'—';
 let host,category='',categoryContext='';
 function init(){
  const before=document.getElementById('fundUniverseCompareChart');if(!before)return;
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
 function render(origin,comparisons,proposed,excludedHouse=new Set()){
  if(!host)return;
  if(!window.Plotly){empty('No se ha podido cargar la biblioteca de gráficos. Recarga la aplicación.');return;}
  if(!fundUniverseState?.records?.length){empty('Carga el universo para visualizar las dos gráficas.');return;}
  origin ||= resolveFundUniverseInput(document.getElementById('fundUniverseCompareOriginInput')?.value);
  if(!origin){empty('Selecciona un fondo origen en la comparativa.');return;}
  proposed=proposed===undefined?fundUniverseCompareSelectedProposed():proposed;
  comparisons ||= fundUniverseComparableSelection(origin,proposed).entries;
  const selected=[{record:origin,role:'Origen'},...comparisons.map(item=>({...item,role:item.label})),...(proposed&&fundUniverseCompareShowsProposed()?[{record:proposed,role:'Propuesto'}]:[])];
  const filters=fundUniverseCompareFilters(),cats=compareFilterValues(filters.category);
  const options=[...new Set((cats.length?cats:[origin.category]).filter(Boolean))];
  const context=origin.isin+'|'+options.join('|');if(categoryContext!==context||!options.includes(category)){category=options.includes(origin.category)?origin.category:options[0]||'';categoryContext=context;}
  const categorySelect=host.querySelector('#universeExtraCategory');categorySelect.innerHTML=options.length?options.map(name=>`<option ${name===category?'selected':''}>${esc(name)}</option>`).join(''):'<option value="">Sin categoría</option>';
  const currency=String(origin.currency||'').trim().toUpperCase();
  const peers=category?(fundUniverseState.records||[]).filter(record=>!excludedHouse.has(record.isin)&&fundRecordMatchesCompareFilters(record,{category,manager:filters.manager})&&(!currency||String(record.currency||'').trim().toUpperCase()===currency)):[];
  const family=core.families[host.querySelector('#universeExtraMetric').value]||core.families.ret;
  const keys=family.keys,labels=keys.map(key=>/\d+$/.test(key)?key.match(/\d+$/)[0]+(key.endsWith('1')?' año':' años'):'Último dato');
  const ranges=core.ranges(peers,keys,[...selected.map(item=>item.record.isin),...(proposed?[proposed.isin]:[])]);
  const fullName=item=>`${item.role} · ${item.record.name} · ${item.record.isin}`;
  const traceStyle=(item,i)=>({
   name:esc(fullName(item)),
   ...(item.group?{legendgroup:item.group,legendgrouptitle:{text:item.role},showlegend:selected.findIndex(other=>other.group===item.group)===i}:{}),
   marker:{color:fundUniverseGroupStyles[item.group]?.color||colors[i%colors.length]}
  });
  const traces=selected.map((item,i)=>({type:'bar',...traceStyle(item,i),x:labels,y:keys.map(key=>Number.isFinite(item.record[key])?item.record[key]:null),text:keys.map(key=>!item.group&&Number.isFinite(item.record[key])?valueText(item.record[key],family):''),textposition:'outside',cliponaxis:false,customdata:keys.map(()=>esc(item.record.category||'Sin categoría')+' · '+esc(item.record.currency||'Divisa sin informar')),hovertemplate:'%{x}<br>%{y:.2f}'+(family.pct?' %':'')+'<br>%{customdata}<extra>%{fullData.name}</extra>'}));
  const shared={paper_bgcolor:'#ffffff',plot_bgcolor:'#ffffff',font:{family:'Arial, sans-serif',color:'#263b4c',size:12},height:490,margin:{t:35,l:60,r:25,b:160},yaxis:{title:family.label+(family.pct?' (%)':''),gridcolor:'#e4e9ed',zerolinecolor:'#97a8b5',automargin:true},legend:{orientation:'h',y:-.25,x:0},hoverlabel:{namelength:-1}};
  // Keep the same subdued palette and marker identity in both charts.
  const bar=document.getElementById('universeMetricBarChart'),range=document.getElementById('universeMetricRangeChart');
  const plot=(el,data,layout)=>el._fullLayout?Plotly.react(el,data,layout,{responsive:true,displaylogo:false}):Plotly.newPlot(el,data,layout,{responsive:true,displaylogo:false});
  plot(bar,traces,{...shared,barmode:'group',bargap:.25});
  const shapes=[];ranges.forEach((item,index)=>{if(!item.values)return;for(let i=0;i<4;i++)shapes.push({type:'rect',x0:index-.32,x1:index+.32,y0:item.values[i],y1:item.values[i+1],fillcolor:bands[i],line:{color:'#ffffff',width:1},layer:'below'});});
  const points=selected.map((item,i)=>{
   const style=traceStyle(item,i);
   return {type:'scatter',mode:item.group?'markers':'markers+text',...style,x:keys.map((_,j)=>j+(i-(selected.length-1)/2)*Math.min(.12,.5/selected.length)),y:keys.map(key=>Number.isFinite(item.record[key])?item.record[key]:null),marker:{...style.marker,size:10,symbol:fundUniverseGroupStyles[item.group]?.symbol||['circle','diamond','triangle-up','square','x'][i%5],line:{color:'#ffffff',width:1}},text:keys.map(key=>!item.group&&Number.isFinite(item.record[key])?valueText(item.record[key],family):''),textfont:{size:11},textposition:'top center',cliponaxis:false,hovertemplate:'%{y:.2f}'+(family.pct?' %':'')+'<extra>%{fullData.name}</extra>'};
  });
  const extent=[...points.flatMap(trace=>trace.y).filter(Number.isFinite),...ranges.flatMap(item=>item.values||[])],min=extent.length?Math.min(...extent):0,max=extent.length?Math.max(...extent):1,pad=Math.max((max-min)*.15,Math.abs(max)*.03,.05);
  plot(range,points,{...shared,shapes,xaxis:{tickmode:'array',tickvals:keys.map((_,i)=>i),ticktext:labels,range:[-.6,keys.length-.4],zeroline:false,showgrid:false},yaxis:{...shared.yaxis,range:[min-pad,max+pad]},annotations:ranges.map((item,i)=>({x:i,y:1.04,yref:'paper',text:`n=${item.count}${item.count<5?' · sin rango':''}`,showarrow:false,captureevents:true,hovertext:item.values?item.values.map((value,j)=>['P5','P25','P50','P75','P95'][j]+': '+valueText(value,family)).join('<br>'):'Se necesitan al menos 5 peers válidos para mostrar el rango.',font:{size:11,color:'#52687a'}}))});
  const mismatch=selected.some(item=>normalizeHeaderLabel(item.record.category||'')!==normalizeHeaderLabel(category)||currency&&String(item.record.currency||'').trim().toUpperCase()!==currency);
  host.querySelector('#universeExtraStatus').textContent=`Peers: ${category||'categoría sin informar'}${currency?' · '+currency:''}. Se aplican los filtros de gestora.${!currency?' La divisa del origen no está informada: verifica la homogeneidad de monedas antes de interpretar el rango.':''}${mismatch?' Hay fondos seleccionados de otra categoría o divisa: sus puntos no son directamente comparables con este rango.':''}`;
  host.querySelector('#universeExtraMethod').textContent='Bandas numéricas P5–P25–P50–P75–P95, con al menos 5 peers válidos por horizonte; se excluyen los ISIN representados y los duplicados. n indica la muestra de cada horizonte. No son intervalos de confianza. Los datos ausentes se dejan en blanco. Valores del ranking cargado: se conserva su fecha de corte y convención de rentabilidad; no se recalculan con precios. No se estima un periodo desde inicio común sin ese dato en la fuente.'+(family===core.families.score?' El eje de calidad utiliza el score técnico del Excel, no las estrellas.':'');
 }
 document.addEventListener('DOMContentLoaded',init);
 return {render,empty};
})();
