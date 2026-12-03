const PortfolioLoading=(()=>{
    let active=false,dialog,labelNow='',started=0,range=null;
    const pending=new Set();
    function track(promise){pending.add(promise);promise.then(()=>pending.delete(promise),()=>pending.delete(promise));return promise;}
    async function settled(){while(pending.size)await Promise.all([...pending]);}
    function update(percent,label){
        if(!active)return;
        percent=Number.isFinite(percent)?percent:0;
        if(range)percent=range.from+(range.to-range.from)*percent/100;
        percent=Math.max(Math.round(percent),dialog.querySelector('progress').value||0);
        if(label!==labelNow){labelNow=label;const li=document.createElement('li');li.textContent=label;dialog.querySelector('ol').append(li);while(dialog.querySelector('ol').children.length>6)dialog.querySelector('ol').firstChild.remove();}
        dialog.querySelector('progress').value=percent;dialog.querySelector('p').textContent=label;dialog.querySelector('strong').textContent=`${percent}%`;
    }
    async function phase(percent,label){
        if(!active)return;
        update(percent,label);
        await new Promise(resolve=>setTimeout(resolve,20));
    }
    async function withRange(from,to,task){const previous=range;range=previous?{from:previous.from+(previous.to-previous.from)*from/100,to:previous.from+(previous.to-previous.from)*to/100}:{from,to};try{return await task();}finally{range=previous;}}
    async function run(task,options={}){
        if(active)return await task();
        active=true;
        if(!dialog){dialog=document.createElement('dialog');dialog.style.cssText='width:min(520px,90vw);border:1px solid #94a3b8;padding:24px;color:#173b63;background:white';dialog.innerHTML='<h2>Preparando datos y análisis</h2><p role="status" aria-live="polite"></p><progress aria-label="Progreso de carga" max="100" style="width:90%"></progress> <strong></strong>';dialog.addEventListener('cancel',e=>e.preventDefault());document.body.append(dialog);}
        if(!dialog.querySelector('ol'))dialog.insertAdjacentHTML('beforeend','<small data-loading-elapsed></small><ol style="margin:12px 0 0;padding-left:18px;font-size:12px;line-height:1.6;color:#536a7d" aria-label="Operaciones de esta carga"></ol>');
        dialog.querySelector('ol').replaceChildren();dialog.querySelector('[data-loading-elapsed]').textContent='';labelNow='';started=Date.now();
        dialog.querySelector('h2').textContent=options.title||'Preparando datos y análisis';dialog.querySelector('progress').value=0;
        const timer=setInterval(()=>{dialog.querySelector('[data-loading-elapsed]').textContent=`Tiempo transcurrido: ${Math.floor((Date.now()-started)/1000)} s · ${labelNow}`;},1000);
        dialog.showModal();
        try{await phase(5,options.start||'Leyendo y validando el archivo…');const result=await task();await settled();await phase(95,'Terminando gráficos y vistas secundarias…');await FinancialVisuals.settled();await phase(100,typeof options.done==='function'?options.done(result):options.done||'Carga completa');return result;}
        finally{clearInterval(timer);active=false;dialog.close();}
    }
    return {run,phase,update,withRange,track,settled,get active(){return active;}};
})();
