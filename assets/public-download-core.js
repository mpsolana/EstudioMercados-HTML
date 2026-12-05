(function(root){
 function sample(points,frequency){
  if(!['daily','weekly','monthly','quarterly','annual'].includes(frequency))throw Error('Frecuencia no válida.');
  const days=new Map();for(const point of points||[]){const date=new Date(point.date);if(Number.isFinite(+date)&&Number.isFinite(point.price)&&point.price>0)days.set(date.toISOString().slice(0,10),{date,price:point.price});}
  const sorted=[...days.values()].sort((a,b)=>a.date-b.date);if(frequency==='daily')return sorted;
  const buckets=new Map();for(const point of sorted){const d=point.date,y=d.getUTCFullYear(),m=d.getUTCMonth();let key;
   if(frequency==='weekly'){const monday=new Date(Date.UTC(y,m,d.getUTCDate()));monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);key=monday.toISOString().slice(0,10);}
   else key=frequency==='monthly'?`${y}-${m}`:frequency==='quarterly'?`${y}-${Math.floor(m/3)}`:String(y);
   buckets.set(key,point);
  }return [...buckets.values()];
 }
 const api={sample};if(typeof module!=='undefined')module.exports=api;else root.PublicDownloadCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
