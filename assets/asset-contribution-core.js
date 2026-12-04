(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./finance-core.js'),require('./horizon-core.js'));else root.AssetContributionCore=factory(root.FinanceCore,root.HorizonCore);})(globalThis,(Finance,Horizon)=>{
    'use strict';
    function covariance(a,b){const ma=Finance.mean(a),mb=Finance.mean(b);return a.length>1?a.reduce((sum,value,i)=>sum+(value-ma)*(b[i]-mb),0)/(a.length-1):NaN;}
    function drawdown(series){let peak=0,start=0,end=0,value=0;for(let i=1;i<series.length;i++){if(series[i].price>=series[peak].price)peak=i;const dd=series[i].price/series[peak].price-1;if(dd<value){value=dd;start=peak;end=i;}}return {value,start,end};}
    function analyze({keys,weights,returns,dates,series,settings={},frequency='M',horizons,labels={},riskFreeAnnual=0}){
        if(!keys?.length||!series?.length)throw Error('Carga una cartera con precios para calcular las contribuciones.');
        const n=series.length-1,annual=Finance.annualPeriods[frequency]||12;
        if(!Number.isFinite(riskFreeAnnual)||riskFreeAnnual<=-1)throw Error('La tasa libre de riesgo debe ser numérica y mayor que −100 %.');
        if(dates.length!==series.length||keys.some(key=>returns[key]?.length!==n))throw Error('Las contribuciones requieren el mismo histórico común que la cartera.');
        const normalized=Finance.normalizeWeights(keys.map(ticker=>({ticker,weight:weights[ticker]}))),components={};
        const path=Finance.portfolioPath(normalized,dates,returns,settings,components);
        if(series.some((point,i)=>!(Number.isFinite(point.price)&&point.price>0)||i&&Math.abs(point.price/series[i-1].price-1-path[i-1])>1e-8))throw Error('La atribución no coincide con el backtest. Revisa fechas, pesos y rebalanceo.');
        const sigma=Finance.stdev(path),volatility=sigma*Math.sqrt(annual),dd=drawdown(series);
        const available=horizons.map(h=>({...h,stats:Horizon.horizon(series,h.months,frequency)})).filter(h=>h.stats?.count);
        const cost=components.costs.some(value=>value!==0),items=normalized.map(entry=>({key:entry.ticker,label:labels[entry.ticker]||entry.ticker,weight:entry.weight,returns:returns[entry.ticker],components:components.assets[entry.ticker]}));
        if(cost)items.push({key:'__costs__',label:'Costes de rebalanceo',weight:null,returns:null,components:components.costs});
        const rows=items.map(item=>{
            // Monetary P&L prefixes link period contributions exactly across every rolling window.
            const prefix=[0];for(let i=0;i<n;i++)prefix.push(prefix[i]+series[i].price*item.components[i]);
            const risk=sigma>0?covariance(item.components,path)/sigma*Math.sqrt(annual):sigma===0?0:NaN;
            const ownSeries=item.returns?Horizon.fromReturns(item.returns):null;
            const horizonRows=available.map(h=>{
                const exponent=h.stats.periods>=annual?annual/h.stats.periods:1;
                const contribution=Finance.mean(h.stats.samples.map(sample=>{
                    const total=sample.total,display=exponent===1?total:Math.expm1(Math.log1p(total)*exponent);
                    const factor=Math.abs(total)>1e-10?display/total:exponent;
                    return (prefix[sample.end]-prefix[sample.start])/series[sample.start].price*factor;
                }));
                return {months:h.months,mean:ownSeries?Horizon.horizon(ownSeries,h.months,frequency).meanAnn:NaN,contribution};
            });
            return {key:item.key,label:item.label,weight:item.weight,volatility:item.returns?Finance.stdev(item.returns)*Math.sqrt(annual):NaN,sharpe:item.returns?Finance.sharpe(item.returns,frequency,riskFreeAnnual):NaN,maxDrawdown:ownSeries?drawdown(ownSeries).value:NaN,riskContribution:risk,riskShare:volatility>0?risk/volatility:NaN,drawdownContribution:(prefix[dd.end]-prefix[dd.start])/series[dd.start].price,horizons:horizonRows};
        });
        return {rows,volatility,sharpe:Finance.sharpe(path,frequency,riskFreeAnnual),riskFreeAnnual,maxDrawdown:dd.value,drawdownFrom:dd.value<0?dates[dd.start]:null,drawdownTo:dd.value<0?dates[dd.end]:null,from:dates[0],to:dates.at(-1),frequency,cost,horizons:available.map(h=>({months:h.months,label:h.label,count:h.stats.count,annualized:h.stats.periods>=annual,mean:h.stats.meanAnn}))};
    }
    return {analyze,drawdown,covariance};
});
