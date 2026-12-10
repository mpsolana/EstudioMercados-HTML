const BloombergPositions=(()=>{
    const normalize=value=>String(value??'').trim().toUpperCase();
    const valid=value=>/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(value);
    const fields=[
        ['week','C','1 sem.'],['month','D','1 mes'],['quarter','E','3 meses'],
        ['ytd','F','YTD'],['prior','G','Año anterior'],['year','H','12 meses'],['price','O','Precio BBG']
    ];
    function sheets(book){
        const find=name=>book.SheetNames.find(sheet=>SharedDataCore.key(sheet)===name);
        const input=find('posis'),values=find('posis valores');
        if(!input||!values||normalize(book.Sheets[input].A3?.v)!=='ISIN'||normalize(book.Sheets[values].A3?.v)!=='ISIN'){
            throw Error('Se necesitan las hojas «posis» y «posis valores», con la cabecera ISIN en A3.');
        }
        return {input,values};
    }
    function ids(sheet){
        return Object.keys(sheet).filter(address=>/^A\d+$/.test(address)).map(address=>({
            row:Number(address.slice(1)),isin:normalize(sheet[address].v)
        })).filter(item=>item.row>3&&valid(item.isin)).sort((a,b)=>a.row-b.row);
    }
    function read(book,file){
        const names=sheets(book),values=book.Sheets[names.values],metrics=new Map();
        const priorYear=String(values.G3?.v||'').match(/\b(?:19|20)\d{2}\b/)?.[0];
        for(const {row,isin} of ids(values)){
            const previous=metrics.get(isin)||{};
            for(const [key,column] of fields){
                const cell=values[column+row],value=cell?.v;
                if(cell?.t!=='n'||!Number.isFinite(value)||previous[key]===null)continue;
                previous[key]=previous[key]===undefined||previous[key]===value?value:null;
            }
            metrics.set(isin,previous);
        }
        return {file,priorYear,metrics,queued:new Set(ids(book.Sheets[names.input]).map(item=>item.isin))};
    }
    function additions(book,requested){
        const {input,values}=sheets(book),sheet=book.Sheets[input],entries=ids(sheet);
        const known=new Set([...entries,...ids(book.Sheets[values])].map(item=>item.isin));
        const pending=[...new Set(requested.map(normalize))].filter(isin=>valid(isin)&&!known.has(isin));
        const first=(entries.at(-1)?.row||3)+1;
        const cells=pending.map((value,index)=>{
            const row=first+index,address='A'+row,cell=sheet[address];
            if(cell?.f||cell?.v!==undefined&&cell.v!==null&&cell.v!==''){
                throw Error(`La celda ${input}!${address} está ocupada. Revisa las filas bajo el último ISIN antes de añadir más.`);
            }
            if(row>1048576)throw Error('La hoja «posis» no tiene filas disponibles.');
            return {address,value};
        });
        return {name:input,cells};
    }
    return {read,additions,fields,valid};
})();
