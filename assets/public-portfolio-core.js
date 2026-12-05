(function(root){
 function entries(rows,name='Cartera'){
  const parsed=rows.filter(row=>String(row.ticker||'').trim()||String(row.weight??'').trim()).map(row=>({ticker:String(row.ticker||'').trim().toUpperCase(),weight:typeof row.weight==='string'&&row.weight.trim()===''?NaN:Number(row.weight)}));
  if(!parsed.length||parsed.length>50)throw Error(name+': introduce entre 1 y 50 posiciones.');
  if(parsed.some(row=>!/^[A-Z0-9^=._-]{1,60}$/.test(row.ticker)||!Number.isFinite(row.weight)||row.weight<0||row.weight>100))throw Error(name+': revisa los tickers y pesos (0–100).');
  if(new Set(parsed.map(row=>row.ticker)).size!==parsed.length)throw Error(name+': hay tickers repetidos.');
  const total=parsed.reduce((sum,row)=>sum+row.weight,0);if(Math.abs(total-100)>.001)throw Error(name+': los pesos suman '+total.toFixed(2)+' %. Ajusta los pesos o pulsa Normalizar.');
  return parsed.filter(row=>row.weight>0).map(row=>({...row,weight:row.weight/100}));
 }
 function currencyUnit(currency){if(currency==='GBp'||currency==='GBX')return {currency:'GBP',scale:.01};if(!/^[A-Z]{3}$/.test(currency||''))throw Error('Divisa de cotización no disponible o no compatible.');return {currency,scale:1};}
 function convert(series,currency,base,fx=[]){
  const unit=currencyUnit(currency);if(!/^[A-Z]{3}$/.test(base))throw Error('Moneda base no válida.');
  return series.map(point=>{const date=new Date(point.date);let rate=1;if(unit.currency!==base){let left=0,right=fx.length-1,index=-1;while(left<=right){const mid=(left+right)>>1;if(+new Date(fx[mid].date)<=+date){index=mid;left=mid+1;}else right=mid-1;}if(index<0||(+date-+new Date(fx[index].date))/86400000>7||!(fx[index].price>0))throw Error('Falta cambio '+unit.currency+base+' para '+date.toISOString().slice(0,10)+'. No se omite la posición.');rate=fx[index].price;}return {date,price:point.price*unit.scale*rate};});
 }
 const api={entries,currencyUnit,convert};if(typeof module!=='undefined')module.exports=api;else root.PublicPortfolioCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
