const AggregateReview=(()=>{
    const sheet='Revisión de fondos';
    const metrics=[['score','Score técnico'],['ter','TER (%)'],['ret1','Retorno 1A (%)'],['ret3','Retorno 3A (%)'],['ret5','Retorno 5A (%)'],['risk1','Riesgo 1A (%)'],['risk3','Riesgo 3A (%)'],['risk5','Riesgo 5A (%)'],['dd1','Caída máxima 1A (%)'],['dd3','Caída máxima 3A (%)'],['dd5','Caída máxima 5A (%)']];
    const fields=[['reference','Clase de referencia'],['to','ISIN propuesto'],['decision','Decisión'],['note','Motivo / nota'],['category','Categoría manual'],['bucket','Bloque manual'],['excluded','Excluido'],['score','Score efectivo manual'],['ter','TER efectivo manual (%)'],...metrics.map(([key,label])=>['origin.'+key,label+' del origen']),['date','Actualizado UTC']];
    let saved=new Map(),drafts=new Map(),conflicts=new Set(),file='',feedback='',saving=false;
    const equal=(a,b)=>fields.every(([key])=>key==='date'||(a?.[key]??null)===(b?.[key]??null));
    const get=isin=>drafts.get(isin)??saved.get(isin);
    function read(book){
        const source=findSheet(book,[sheet]);
        return new Map((source?sheetRows(book,source):[]).filter(row=>isLikelyIsin(row.isin)).map(row=>[
            normalizeIsin(row.isin),Object.fromEntries(fields.map(([key,label])=>[key,row[label.toLowerCase()]??null]))
        ]));
    }
    function apply(result){
        const review=get(result.position.isin);
        if(!review)return result;
        const proxy=review.reference&&fundUniverseState?.isinIndex?.get(review.reference);
        const overrides=Object.fromEntries(metrics.flatMap(([key])=>{
            const value=review['origin.'+key];
            return value==='Sin dato'?[[key,null]]:Number.isFinite(value)?[[key,value]]:[];
        }));
        if(review.reference||Object.keys(overrides).length){
            const base=proxy?aggregateReferenceRecord(result,proxy):result.originalRecord||{isin:result.position.isin,name:result.position.name};
            const originSource=review.reference?{mode:'proxy',proxyIsin:review.reference,proxyName:proxy?.name||review.reference,missing:!proxy}:base.originSource;
            result.originOverride={...base,originSource};
            if(Object.keys(overrides).length){
                result.originOverride.manualOverrides=overrides;
                for(const [key,value] of Object.entries(overrides))result.originOverride[key]=value??NaN;
            }
        }
        const target=review.to&&fundUniverseState?.isinIndex?.get(review.to);
        result.currentRecord=target||result.originOverride||result.originalRecord;
        result.selectedRecommendation=review.to||'';
        result.reviewDecision=review.decision||'';
        result.reviewNote=review.note||'';
        result.manualCategory=review.category||result.currentRecord?.category||result.approvedMatch?.record?.categoryName||'';
        result.manualBucket=review.bucket||'';
        result.manualScore=review.score??NaN;
        result.manualTer=review.ter??NaN;
        result.included=review.excluded!=='Sí';
        return result;
    }
    function restore(){
        aggregateScoringResults=aggregateScoringResults.map(row=>createAggregateResultState(row.position,row.universeMatch,row.approvedMatch));
        aggregateRecommendationCache.clear();
        renderAggregateScoringResults();
    }
    function activate(book,name){
        if(name!==file){if(file)drafts.clear();conflicts.clear();feedback='';}
        const next=read(book);
        for(const [isin,draft] of drafts){
            if(equal(draft,next.get(isin))){drafts.delete(isin);conflicts.delete(isin);}
            else if(!equal(saved.get(isin),next.get(isin)))conflicts.add(isin);
        }
        saved=next;file=name;restore();
        if(typeof GdcModel!=='undefined'&&PortfolioWorkspace.scope==='model')GdcModel.render();
    }
    function capture(){
        for(const row of aggregateScoringResults){
            const isin=row.position.isin;
            const baseCategory=row.currentRecord?.category||row.approvedMatch?.record?.categoryName||'';
            const review={reference:row.originOverride?.originSource?.proxyIsin||null,to:row.selectedRecommendation||null,decision:row.reviewDecision||null,note:row.reviewNote||null,
                category:row.manualCategory!==baseCategory?row.manualCategory||null:null,bucket:row.manualBucket||null,excluded:row.included===false?'Sí':null,
                score:Number.isFinite(row.manualScore)?row.manualScore:null,ter:Number.isFinite(row.manualTer)?row.manualTer:null};
            for(const [key,value] of Object.entries(row.originOverride?.manualOverrides||{}))review['origin.'+key]=value??'Sin dato';
            if(equal(review,saved.get(isin))){drafts.delete(isin);conflicts.delete(isin);}
            else if(!equal(review,drafts.get(isin))){
                drafts.set(isin,{...review,date:new Date().toISOString()});
                feedback='';
            }
        }
        render();
    }
    function render(){
        const button=document.getElementById('aggregateReviewSave');
        if(!button)return;
        button.disabled=!file||saving||!drafts.size||Boolean(conflicts.size);
        document.getElementById('aggregateReviewDiscard').hidden=!conflicts.size;
        const held=new Set(aggregatePositionsState.aggregated.map(row=>row.isin));
        const incorporated=held.size?[...saved].filter(([isin,review])=>review.to&&review.decision==='replace'&&!held.has(isin)&&held.has(review.to)).length:0;
        document.getElementById('aggregateReviewStatus').textContent=[
            file?(drafts.size?drafts.size+' fichas con cambios pendientes.':[...saved.values()].filter(row=>!equal(row,null)).length+' fichas conservadas en '+file+'.'):'Carga posicionesGDC desde Carga Datos.',
            incorporated?incorporated+' propuestas anteriores con destino presente y origen fuera de Posis.':'',
            conflicts.size?'Cambios de otro gestor en '+[...conflicts].join(', ')+'. Recupera esas fichas desde el Excel.':'',feedback
        ].filter(Boolean).join(' ');
    }
    async function save(){
        if(saving||!drafts.size||conflicts.size)return;
        saving=true;feedback='';render();
        try{
            const pending=new Map(drafts);
            feedback=await SharedData.save('aggregateMaster',original=>{
                const rows=read(original);
                for(const [isin,review] of pending){
                    if(!equal(rows.get(isin),saved.get(isin)))throw Error('La revisión de '+isin+' ha cambiado. Recarga el Excel.');
                    rows.set(isin,review);
                }
                const grid=[['ISIN',...fields.map(([,label])=>label)],...[...rows].map(([isin,row])=>[isin,...fields.map(([key])=>row[key]??null)])];
                return {Sheets:{[sheet]:XLSX.utils.aoa_to_sheet(grid)}};
            },[{name:sheet,keys:['ISIN']}]);
        }catch(error){feedback=error.message;}finally{saving=false;render();}
    }
    function editNote(index){
        const row=findAggregateResult(index);
        if(!row)return;
        const note=prompt('Motivo de la decisión o nota de revisión',row.reviewNote||'');
        if(note===null)return;
        row.reviewNote=note.trim();invalidatePortfolioReports();renderAggregateScoringResults();
    }
    function summary(isin){
        const row=get(isin);
        if(!row||equal(row,null))return '';
        const decision=row.decision==='replace'?'Sustituir por '+row.to:row.decision==='keep'?'Mantener':'En revisión';
        const overrides=metrics.flatMap(([key,label])=>row['origin.'+key]==null?[]:[label+' '+row['origin.'+key]]);
        if(row.ter!=null)overrides.push('TER efectivo '+row.ter+' %');
        if(row.score!=null)overrides.push('Score efectivo '+row.score);
        const detail=[decision,row.reference?'Clase de referencia '+row.reference:'',...overrides,row.note,String(row.date||'').slice(0,10)].filter(Boolean).join(' · ');
        return '<details><summary>Revisión de Posiciones agregadas</summary><small>'+escapeHtml(detail)+'</small></details>';
    }
    window.addEventListener('load',()=>{
        const host=document.getElementById('workspaceAggregate');
        if(!host||!window.APP_CONFIDENTIAL)return;
        host.insertAdjacentHTML('afterbegin','<div class="workspace-tools"><button type="button" id="aggregateReviewSave">Guardar revisión en Excel</button><button type="button" id="aggregateReviewDiscard" hidden>Recuperar fichas en conflicto del Excel</button><span id="aggregateReviewStatus" role="status"></span></div>');
        document.getElementById('aggregateReviewSave').onclick=save;
        document.getElementById('aggregateReviewDiscard').onclick=()=>{
            for(const isin of conflicts)drafts.delete(isin);
            conflicts.clear();restore();
        };
        render();
    });
    return {activate,apply,capture,metrics,editNote,summary};
})();
