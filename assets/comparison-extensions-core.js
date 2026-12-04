(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ComparisonExtensionsCore=api;})(globalThis,()=>{
 'use strict';
 const families={
  ret:{label:'Rentabilidad',pct:true,keys:['ret1','ret3','ret5','ret10']},
  risk:{label:'Volatilidad',pct:true,keys:['risk1','risk3','risk5','risk10']},
  dd:{label:'Caída máxima',pct:true,keys:['dd1','dd3','dd5','dd10']},
  ter:{label:'TER',pct:true,keys:['ter']},aum:{label:'Patrimonio (unidad del Excel)',pct:false,keys:['aum']},score:{label:'Calidad · score técnico',pct:false,keys:['score']}
 };
 function quantile(sorted,p){if(!sorted.length)return null;const at=(sorted.length-1)*p,lo=Math.floor(at),hi=Math.ceil(at);return sorted[lo]+(sorted[hi]-sorted[lo])*(at-lo);}
 function ranges(records,keys,excluded=[]){
  const omit=new Set(excluded.map(value=>String(value||'').trim().toUpperCase())),seen=new Set(),peers=records.filter(record=>{const id=String(record.isin||'').trim().toUpperCase();if(!id||seen.has(id)||omit.has(id))return false;seen.add(id);return true;});
  return keys.map(key=>{const values=peers.map(record=>record[key]).filter(Number.isFinite).sort((a,b)=>a-b);return {key,count:values.length,values:values.length>=5?[.05,.25,.5,.75,.95].map(p=>quantile(values,p)):null};});
 }
 function dateKey(value){
  if(typeof value==='string')return validDate(value.slice(0,10))?value.slice(0,10):'';
  if(!(value instanceof Date)||!Number.isFinite(+value))return '';
  return `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`;
 }
 function validDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;const date=new Date(value+'T12:00:00Z');return Number.isFinite(+date)&&date.toISOString().slice(0,10)===value;}
 function sinceDate(series,requested){
  if(!validDate(requested))return {value:null,reason:'Fecha no válida'};
  const points=series.map(point=>({date:dateKey(point.date),price:point.price})).filter(point=>point.date&&Number.isFinite(point.price)&&point.price>0).sort((a,b)=>a.date.localeCompare(b.date));
  if(points.length<2)return {value:null,reason:'Histórico insuficiente'};
  const last=points.at(-1);
  if(requested>last.date)return {value:null,reason:`Último dato anterior al inicio (${last.date})`};
  let base=null;for(const point of points){if(point.date>requested)break;base=point;}
  if(!base)return {value:null,reason:'No hay cierre en la fecha inicial ni anterior'};
  return {value:last.price/base.price-1,base:base.date,end:last.date,reason:''};
 }
 return {families,quantile,ranges,dateKey,validDate,sinceDate};
});
