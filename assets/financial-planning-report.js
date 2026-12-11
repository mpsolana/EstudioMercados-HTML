(function(root){
    const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const pct=value=>Number.isFinite(value)?`${(value*100).toFixed(1)}%`:'—';
    const eur=value=>Number.isFinite(value)?`${(Math.round(value)||0).toLocaleString('es-ES')} €`:'No informado';
    const table=(headers,rows)=>`<table><thead><tr>${headers.map(h=>`<th>${e(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${e(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const rating=score=>Number.isFinite(score)&&score>=0&&score<=4?(typeof QualityCore!=='undefined'?QualityCore.rating(score):Math.floor(score)+1):null;
    const stars=count=>count?'★'.repeat(count)+'☆'.repeat(5-count):'Sin clasificación';
    const note=(plan,key)=>plan[key]?`<p>${e(plan[key]).replace(/\n/g,'<br>')}</p>`:'';
    function plot({title,labels,series,kind='line',highlight=-1,nonnegative=false}){
        if(typeof document==='undefined'||!document.createElement)return '';
        const canvas=document.createElement('canvas');canvas.width=980;canvas.height=350;const ctx=canvas.getContext?.('2d');if(!ctx)return '';
        const w=canvas.width,h=canvas.height,l=85,r=30,t=50,b=58,all=series.flatMap(item=>item.values).filter(Number.isFinite);
        if(!all.length)return '';
        let lo=kind==='bar'?Math.min(0,...all):Math.min(...all),hi=kind==='bar'?Math.max(0,...all):Math.max(...all);if(hi===lo)hi=lo+1;if(kind==='line'){const pad=(hi-lo)*.08;lo-=pad;hi+=pad;}if(nonnegative)lo=Math.max(0,lo);const y=value=>t+(hi-value)/(hi-lo)*(h-t-b),x=index=>l+index/Math.max(1,labels.length-1)*(w-l-r);
        ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.fillStyle='#174d79';ctx.font='bold 17px Arial';ctx.fillText(title,l,27);
        ctx.strokeStyle='#d9e3eb';ctx.fillStyle='#596b7a';ctx.font='12px Arial';for(let i=0;i<=4;i++){const value=lo+(hi-lo)*i/4;const yy=y(value);ctx.beginPath();ctx.moveTo(l,yy);ctx.lineTo(w-r,yy);ctx.stroke();ctx.fillText(Number(value).toLocaleString('es-ES',{maximumFractionDigits:1}),8,yy+4);}
        if(kind==='bar')series.forEach((line,j)=>line.values.forEach((value,i)=>{if(!Number.isFinite(value))return;const gap=(w-l-r)/Math.max(1,labels.length),bar=Math.min(24,gap/Math.max(2,series.length+1));ctx.fillStyle=i===highlight?'#e59b2d':line.color;ctx.fillRect(x(i)-series.length*bar/2+j*bar,Math.min(y(value),y(0)),bar*.9,Math.abs(y(value)-y(0)));}));
        else series.forEach(line=>{ctx.strokeStyle=line.color;ctx.lineWidth=2.5;ctx.beginPath();line.values.forEach((value,i)=>{if(!Number.isFinite(value))return;if(i===0)ctx.moveTo(x(i),y(value));else ctx.lineTo(x(i),y(value));});ctx.stroke();});
        if(highlight>=0){ctx.strokeStyle='#e59b2d';ctx.setLineDash([5,4]);ctx.beginPath();ctx.moveTo(x(highlight),t);ctx.lineTo(x(highlight),h-b);ctx.stroke();ctx.setLineDash([]);}
        ctx.fillStyle='#536b7e';ctx.font='11px Arial';const step=Math.max(1,Math.ceil(labels.length/10));labels.forEach((label,i)=>{if(i%step===0||i===labels.length-1)ctx.fillText(String(label),x(i)-12,h-34);});
        series.forEach((line,i)=>{ctx.fillStyle=line.color;ctx.fillRect(l+i*230,h-17,12,8);ctx.fillStyle='#24364a';ctx.fillText(line.name,l+18+i*230,h-9);});
        return `<figure><img src="${canvas.toDataURL('image/png')}" alt="${e(title)}"></figure>`;
    }
    function pie(title,entries){
        if(typeof document==='undefined'||!document.createElement)return '';
        const valid=entries.filter(item=>Number.isFinite(item.weight)&&item.weight>0).sort((a,b)=>b.weight-a.weight),shown=valid.slice(0,10),rest=valid.slice(10).reduce((sum,item)=>sum+item.weight,0);
        if(rest>0)shown.push({category:`Otros (${valid.length-10})`,weight:rest});if(!shown.length)return '';
        const canvas=document.createElement('canvas');canvas.width=950;canvas.height=Math.max(320,85+shown.length*24);const ctx=canvas.getContext?.('2d');if(!ctx)return '';
        const colors=['#075aa3','#1488c7','#69b7e6','#043e76','#36a7b9','#6585b4','#7ccbd0','#142d65','#9bb8d1','#4a6f94','#c4d5e3'];
        const total=shown.reduce((sum,item)=>sum+item.weight,0),centerX=190,centerY=canvas.height/2+10,radius=Math.min(125,canvas.height/2-35);
        ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#174d79';ctx.font='bold 18px Arial';ctx.fillText(title,34,28);
        let angle=-Math.PI/2;shown.forEach((item,i)=>{const next=angle+2*Math.PI*item.weight/total;ctx.beginPath();ctx.moveTo(centerX,centerY);ctx.arc(centerX,centerY,radius,angle,next);ctx.closePath();ctx.fillStyle=colors[i%colors.length];ctx.fill();angle=next;});
        ctx.beginPath();ctx.arc(centerX,centerY,radius*.53,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();ctx.fillStyle='#203448';ctx.font='bold 17px Arial';ctx.textAlign='center';ctx.fillText('100%',centerX,centerY+6);ctx.textAlign='left';
        shown.forEach((item,i)=>{const y=67+i*24;ctx.fillStyle=colors[i%colors.length];ctx.fillRect(385,y-10,15,12);ctx.fillStyle='#24364a';ctx.font='13px Arial';const name=String(item.category);ctx.fillText(name.length>54?name.slice(0,51)+'…':name,410,y);ctx.textAlign='right';ctx.fillText(`${item.weight.toFixed(1)}%`,917,y);ctx.textAlign='left';});
        return `<figure><img src="${canvas.toDataURL('image/png')}" alt="${e(title)}"></figure>`;
    }
    function rollingPlot(periods){
        if(typeof document==='undefined'||!document.createElement)return '';
        const shown=periods.filter(item=>item.count>=12);if(!shown.length)return '';
        const canvas=document.createElement('canvas');canvas.width=980;canvas.height=390;const ctx=canvas.getContext?.('2d');if(!ctx)return '';
        const l=80,r=28,t=48,b=72,w=canvas.width,h=canvas.height,low=Math.min(0,...shown.map(item=>item.min*100)),high=Math.max(0,...shown.map(item=>item.max*100)),span=Math.max(1,high-low),y=value=>t+(high-value)/span*(h-t-b);
        ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.fillStyle='#174d79';ctx.font='bold 18px Arial';ctx.fillText('Rentabilidades rolling según horizonte',l,26);
        ctx.font='12px Arial';for(let i=0;i<=5;i++){const value=low+span*i/5,yy=y(value);ctx.strokeStyle='#dce5ec';ctx.beginPath();ctx.moveTo(l,yy);ctx.lineTo(w-r,yy);ctx.stroke();ctx.fillStyle='#526b7f';ctx.fillText(`${value.toFixed(1)}%`,15,yy+4);}
        shown.forEach((item,i)=>{const x=l+(i+.5)*(w-l-r)/shown.length,width=Math.min(62,(w-l-r)/shown.length*.45),top=y(item.max*100),bottom=y(item.min*100),mid=y(item.mean*100);ctx.fillStyle='#a9d5ee';ctx.fillRect(x-width/2,top,width,Math.max(2,bottom-top));ctx.strokeStyle='#075aa3';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x-width/2-5,mid);ctx.lineTo(x+width/2+5,mid);ctx.stroke();ctx.fillStyle='#168051';ctx.font='bold 12px Arial';ctx.textAlign='center';ctx.fillText(`${(item.max*100).toFixed(1)}%`,x,Math.max(t+12,top-8));ctx.fillStyle='#b24d43';ctx.fillText(`${(item.min*100).toFixed(1)}%`,x,Math.min(h-b+19,bottom+15));ctx.fillStyle='#075aa3';ctx.fillText(`${(item.mean*100).toFixed(1)}%`,x+width/2+30,mid+4);ctx.fillStyle='#344e62';ctx.fillText(item.label,x,h-33);});ctx.textAlign='left';ctx.fillStyle='#536b7e';ctx.fillText('Rango mínimo–máximo; trazo azul = media. Desde 1 año: retorno anualizado.',l,h-8);
        return `<figure><img src="${canvas.toDataURL('image/png')}" alt="Rangos de rentabilidades rolling por plazo"></figure>`;
    }
    function qualityPlot(record,group,peer){
        if(typeof document==='undefined'||!document.createElement||!group)return '';
        const points=[...group.records.values()].filter(item=>Number.isFinite(item.ter)&&Number.isFinite(item.score)&&item.ter>=0&&item.score>=0&&item.score<=4);
        if(!points.length)return '';
        const canvas=document.createElement('canvas');canvas.width=980;canvas.height=350;const ctx=canvas.getContext?.('2d');if(!ctx)return '';
        const l=85,r=35,t=45,b=65,w=canvas.width,h=canvas.height,maxTer=Math.max(.5,record.ter,...points.map(item=>item.ter))*1.08;
        const x=value=>l+value/maxTer*(w-l-r),y=value=>t+(5-value)/4*(h-t-b);
        ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.fillStyle='#174d79';ctx.font='bold 17px Arial';ctx.fillText('Calidad frente a TER · categoría Morningstar',l,27);
        ctx.strokeStyle='#dce5ec';ctx.font='12px Arial';ctx.fillStyle='#5a7184';for(let i=1;i<=5;i++){const yy=y(i);ctx.beginPath();ctx.moveTo(l,yy);ctx.lineTo(w-r,yy);ctx.stroke();ctx.fillText(i+'★',l-25,yy+4);}for(let i=0;i<=5;i++){const xx=x(maxTer*i/5);ctx.beginPath();ctx.moveTo(xx,t);ctx.lineTo(xx,h-b);ctx.stroke();ctx.fillText(`${(maxTer*i/5).toFixed(1)}%`,xx-15,h-b+19);}
        for(const item of points){ctx.beginPath();ctx.arc(x(item.ter),y(rating(item.score)),4,0,Math.PI*2);ctx.fillStyle='rgba(137,165,185,.36)';ctx.fill();}
        if(Number.isFinite(peer?.meanTer)&&rating(peer?.meanScore)){ctx.fillStyle='#4e6476';ctx.beginPath();ctx.moveTo(x(peer.meanTer),y(rating(peer.meanScore))-8);ctx.lineTo(x(peer.meanTer)+8,y(rating(peer.meanScore)));ctx.lineTo(x(peer.meanTer),y(rating(peer.meanScore))+8);ctx.lineTo(x(peer.meanTer)-8,y(rating(peer.meanScore)));ctx.fill();}
        ctx.beginPath();ctx.arc(x(record.ter),y(rating(record.score)),8,0,Math.PI*2);ctx.fillStyle='#075aa3';ctx.fill();ctx.fillStyle='#075aa3';ctx.font='bold 12px Arial';ctx.fillText('Fondo',Math.min(w-r-46,x(record.ter)+12),y(rating(record.score))-9);
        ctx.fillStyle='#536b7e';ctx.font='12px Arial';ctx.fillText('TER (%)',w/2,h-12);ctx.fillText('Calidad',10,t-8);ctx.fillText('● Peers    ◆ Media peers    ● Fondo',l,h-12);
        return `<figure><img src="${canvas.toDataURL('image/png')}" alt="Calidad frente a TER de ${e(record.name||record.isin)}"></figure>`;
    }
    function statement(headers,rows){
        return `<table class="planning-statement"><thead><tr>${headers.map(h=>`<th>${e(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(([style,...cells])=>`<tr${style?` class="planning-${style}"`:''}>${cells.map(cell=>`<td>${e(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    }
    function balance(plan){
        const financial=(plan.investableAssets||0)+(plan.otherFinancialAssets||0);
        const assets=financial+(plan.nonfinancialAssets||0),liabilities=plan.liabilities||0,net=assets-liabilities;
        const partial=[plan.otherFinancialAssets,plan.nonfinancialAssets,plan.liabilities].some(value=>!Number.isFinite(value));
        const share=value=>assets&&Number.isFinite(value)?pct(value/assets):'—';
        const income=plan.netLaborIncome+plan.netOtherIncome;
        return `<h2>2. Balance de situación</h2>${statement(['Partida','Importe','% de activos'],[
            ['group','Activo','',''],
            ['','Patrimonio invertible',eur(plan.investableAssets),share(plan.investableAssets)],
            ['','Otros activos financieros',eur(plan.otherFinancialAssets),share(plan.otherFinancialAssets)],
            ['subtotal','Total activos financieros',eur(financial),share(financial)],
            ['','Activos no financieros',eur(plan.nonfinancialAssets),share(plan.nonfinancialAssets)],
            ['total','Total activo informado',eur(assets),share(assets)],
            ['group','Patrimonio neto y pasivo','',''],
            ['subtotal','Total pasivo (deudas)',eur(plan.liabilities),share(plan.liabilities)],
            ['','Patrimonio neto'+(partial?' parcial':''),eur(net),share(net)],
            ['total','Total patrimonio neto y pasivo informado',eur(assets),share(assets)]
        ])}${note(plan,'balanceNotes')}<p class="note">Solo el patrimonio invertible alimenta la simulación. El patrimonio neto es parcial cuando faltan partidas.</p>
        <h2>3. Cuenta de pérdidas y ganancias y flujo de caja</h2>${statement(['Partida','Importe anual','% de ingresos'],[
            ['group','Ingresos y gastos actuales','',''],
            ['','Ingresos netos del trabajo',eur(plan.netLaborIncome),income?pct(plan.netLaborIncome/income):'—'],
            ['','Otros ingresos netos',eur(plan.netOtherIncome),income?pct(plan.netOtherIncome/income):'—'],
            ['subtotal','Total ingresos netos',eur(income),income?'100%':'—'],
            ['','Gastos anuales',eur(-plan.annualSpending),income?pct(-plan.annualSpending/income):'—'],
            ['total','Flujo neto antes de objetivos y ventas',eur(income-plan.annualSpending),income?pct((income-plan.annualSpending)/income):'—'],
            ['group','Jubilación','',''],
            ['','Pensión neta prevista (euros de hoy)',eur(plan.netPension),'—']
        ])}${note(plan,'pnlNotes')}<p class="note">El sueldo, los otros ingresos y la pensión se introducen netos. El impuesto estimado sobre ventas se recoge en la proyección.</p>`;
    }
    function depletionDate(plan,projection){
        const first=projection.centralDepletion;
        if(!first)return 'Sin agotamiento hasta el horizonte';
        const date=new Date(plan.asOf||plan.reviewDate);
        if(!Number.isFinite(+date))return `Año ${first.year} del plan`;
        const monthEnd=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+first.month+1,0));
        return `${monthEnd.getUTCFullYear()} · año ${first.year} del plan`;
    }
    function objectives(plan,projection){
        const items=projection.objectives||[];
        if(!items.length)return '';
        return `<h3>Cobertura por objetivo de retirada</h3>${table(['Objetivo','Escenario central','Trayectorias que lo financian'],items.map(item=>[
            plan.goals[item.index].name,item.central?'Cumplido':'No se cubre íntegramente',pct(item.probability)
        ]))}<p class="note">Un objetivo se considera financiado si se cubren todos sus pagos. Se prioriza el gasto recurrente y, para retiradas que coinciden en el mismo mes, se aplica el orden del formulario. Los aportes se tratan como entradas previstas.</p>`;
    }
    function projectionPlot(projection){
        return plot({title:'Patrimonio invertible · distribución simulada',nonnegative:true,labels:projection.table.map(item=>item.age),
            series:[['P10','p10','#65829b'],['Mediana','median','#075aa3'],['P90','p90','#3995b0']].map(([name,key,color])=>({name,color,values:projection.table.map(item=>item[key])}))});
    }
    function depletion(plan,projection){const rows=projection.yearly,ret=rows.findIndex(row=>row.age>plan.retirementAge),ages=rows.map(row=>row.age);return `<h3>Consumo del ahorro y prestaciones</h3>${plot({title:'Patrimonio invertible final por edad (€)',labels:ages,series:[{name:'Patrimonio final',color:'#075aa3',values:rows.map(row=>row.ending)}],kind:'bar',highlight:ret})}${plot({title:'Flujo neto después de objetivos e impuestos (€)',labels:ages,series:[{name:'Flujo neto anual',color:'#65b8e5',values:rows.map(row=>row.income-row.spending+row.goals-row.tax)}],kind:'bar',highlight:ret})}<p class="note">La línea naranja marca el primer año con pensión (${e(plan.retirementAge)} años). Ambas series corresponden al escenario central; la pensión está incluida en ingresos desde la jubilación.</p>`;}
    function history(plan,analytics){const allocation=analytics.allocation(plan.modelSnapshot),products=analytics.productAllocation(plan.modelSnapshot),items=analytics.holdings(plan.modelSnapshot),historical=analytics.portfolio(plan.modelSnapshot,plan.priceSeries),currencies=[...new Set(items.map(item=>item.currency).filter(Boolean))];
        let html=`<h2>6. Distribución de activos</h2><div class="planning-pies">${pie('Asignación por categorías',allocation)}${pie('Asignación por productos',products)}</div>${table(['Categoría','Peso'],allocation.map(item=>[item.category,`${item.weight.toFixed(2)}%`]))}${table(['Producto','Identificador','Peso'],products.map(item=>[item.category,item.id,`${item.weight.toFixed(2)}%`]))}`;
        if(historical.reason)return html+`<p class="note">Análisis histórico pendiente: ${e(historical.reason)}</p>`;
        if(plan.modelSource==='maestro'&&!plan.pricesInBase)return html+'<p class="note">Confirma que los históricos del Maestro están expresados en EUR para analizar la cartera agregada.</p>';
        if(plan.modelSource==='committee'&&!plan.pricesInBase)return html+'<p class="note">No consta la moneda homogénea de los históricos del comité. Se omite la agregación.</p>';
        if(!plan.pricesInBase)return html+'<p class="note">Históricos en distintas divisas o divisa sin verificar. Convierte a EUR antes de agregarlos.</p>';
        const periods=analytics.periods(historical.returns),metrics=analytics.metrics(historical.values,historical.returns),unit=plan.pricesInBase?'EUR':currencies[0]||'moneda de cotización';
        html+=`<h2>7. Comportamiento histórico de la cartera propuesta</h2><p>Histórico común ${e(historical.dates[0])} a ${e(historical.dates.at(-1))}; ${e(unit)}; pesos fijos rebalanceados mensualmente. No representa la rentabilidad real del cliente.</p>`;
        html+=table(['Métrica','Resultado'],[['Retorno anualizado',pct(metrics.cagr)],['Volatilidad anualizada',pct(metrics.volatility)],['Máxima caída',pct(metrics.drawdown)]]);
        html+=plot({title:`Evolución histórica de la cartera · base 100 (${unit})`,labels:historical.dates,series:[{name:'Cartera',color:'#075aa3',values:historical.values}]});
        html+=table(['Plazo','Mínimo','Media','Máximo','Periodos > 0','Ventanas'],periods.map(item=>[item.label,pct(item.min),pct(item.mean),pct(item.max),item.count>=12?pct(item.positive):'Muestra insuficiente',item.count]));
        html+=rollingPlot(periods);
        html+='<p class="note">1, 3 y 6 meses: rentabilidad acumulada. Desde 1 año: anualizada. «Periodos > 0» es frecuencia histórica de ventanas solapadas, no probabilidad prospectiva; se omite con menos de 12 ventanas. No incorpora costes ni impuestos adicionales.</p>';return html;
    }
    function products(plan,analytics,records){const items=analytics.holdings(plan.modelSnapshot),byIsin=new Map((records||[]).map(record=>[String(record.isin||'').toUpperCase(),record])),peers=typeof PeerValue!=='undefined'&&records?.length?PeerValue.index(records):null;let html='<h2>8. Productos y calidad frente a peers</h2>';
        for(const item of items){const record=byIsin.get(item.id),series=analytics.monthEnds(plan.priceSeries?.[item.id]?.data||plan.priceSeries?.[item.id]),dates=[...series.keys()].sort(),values=dates.map(date=>series.get(date)),returns=values.slice(1).map((value,i)=>value/values[i]-1),metrics=returns.length>=12?analytics.metrics(values,returns):null;
            html+=`<h3>${e(record?.name||item.name)} · ${e(item.id)}</h3><p>${e(item.category)} · peso ${pct(item.weight)}${item.currency?' · '+e(item.currency):''}</p>`;
            html+=metrics?table(['Histórico propio','Resultado'],[['Periodo',`${dates[0]} a ${dates.at(-1)}`],['Rentabilidad anualizada',pct(metrics.cagr)],['Volatilidad anualizada',pct(metrics.volatility)],['Máxima caída',pct(metrics.drawdown)]]):'<p class="note">Histórico insuficiente para rentabilidad, volatilidad y drawdown.</p>';
            if(metrics)html+=plot({title:`Evolución · ${item.id} · base inicial 100`,labels:dates,series:[{name:item.name,color:'#075aa3',values:values.map(value=>value/values[0]*100)}]});
            if(record){const peer=peers?PeerValue.compare(record,peers):null;html+=table(['Ranking por ISIN exacto','Fondo','Referencia peers'],[['Categoría',record.category||'—',record.category||'—'],['Calidad',stars(rating(record.score)),stars(rating(peer?.meanScore))],['TER',Number.isFinite(record.ter)?`${record.ter.toFixed(2)}%`:'—',Number.isFinite(peer?.meanTer)?`${peer.meanTer.toFixed(2)}%`:'—'],['Peers comparables',peer?.count??'—','—']]);
                if(rating(record.score)&&Number.isFinite(record.ter)&&record.ter>=0)html+=qualityPlot(record,peers?.get(String(record.category||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ')),peer);
                html+='<p class="note">Las estrellas muestran la calidad en la escala interna de 1 a 5. La referencia de la categoría aplica la misma escala a la media de los peers. El TER procede del ranking importado.</p>';
            }else if(/^[A-Z]{2}[A-Z0-9]{10}$/.test(item.id))html+='<p class="note">ISIN no encontrado en el ranking cargado. Calidad y TER pendientes; no se asignan peers por aproximación.</p>';
            else html+='<p class="note">Ticker o índice: información histórica de precio disponible arriba; no se le atribuye score de fondos ni TER sin fuente verificable.</p>';
        }return html+(items.length?'':'<p>Selecciona una cartera para analizar productos.</p>')+note(plan,'productNotes');}
    root.FinancialPlanningReport={balance,depletion,depletionDate,objectives,projectionPlot,history,products,note};
})(globalThis);
