(function(root){
 'use strict';
 const MAX_BYTES=50*1024*1024,MAX_POINTS=1500000;
 function validate(input){
  if(!input||input.format!=='gp-public-prices'||input.version!==1||!Array.isArray(input.series)||!input.series.length||input.series.length>2000)throw Error('Archivo de precios GP APP no válido (formato o versión).');
  const series=new Map();let total=0;
  for(const entry of input.series){
   if(!entry||typeof entry.ticker!=='string'||!/^[A-Za-z0-9^=._-]{1,60}$/.test(entry.ticker)||series.has(entry.ticker.toUpperCase()))throw Error('Ticker inválido o duplicado.');
   if(typeof entry.currency!=='string'||!(/^[A-Z]{3}$/.test(entry.currency)||entry.currency==='GBp'))throw Error('Falta la divisa o unidad monetaria válida del histórico '+entry.ticker+'.');
   if(!['adjusted-close','close'].includes(entry.priceType)||!Array.isArray(entry.points)||entry.points.length<2)throw Error('Histórico incompleto de '+entry.ticker+'.');
   total+=entry.points.length;if(total>MAX_POINTS)throw Error('El archivo supera el límite de observaciones.');
   let previous='';
   const data=entry.points.map(point=>{
    if(!Array.isArray(point)||point.length!==2||typeof point[0]!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(point[0])||point[0]<=previous||typeof point[1]!=='number'||!Number.isFinite(point[1])||point[1]<=0)throw Error('Fecha, orden o precio inválido en '+entry.ticker+'.');
    const date=new Date(point[0]+'T00:00:00Z');if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==point[0])throw Error('Fecha inválida.');previous=point[0];return {date,price:point[1]};
   });
   const ticker=entry.ticker.toUpperCase();
   series.set(ticker,{data,metadata:{currency:entry.currency,priceType:entry.priceType,name:String(entry.name||ticker).slice(0,200),source:'Archivo público GP APP',retrievedAt:typeof input.createdAt==='string'?input.createdAt.slice(0,40):'',start:entry.points[0][0],end:previous}});
  }
  return series;
 }
 function parse(text){if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BYTES)throw Error('Archivo demasiado grande (máximo 50 MB).');return validate(JSON.parse(text));}
 const api={validate,parse,MAX_BYTES};if(typeof module!=='undefined')module.exports=api;else root.PriceExchangeCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
