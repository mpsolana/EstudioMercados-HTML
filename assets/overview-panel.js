const OverviewPanel=(()=>{
    const dirtyViews=new Set();
    function markDirty(view=state.categoryView){dirtyViews.add(view);state.categoryDirty=true;state.sourceSaveStatus='Cambios pendientes de guardar en origen.';const status=document.querySelector('[data-category-save-status]');if(status)status.textContent=state.sourceSaveStatus;}
    function categorySaved(view,message){if(view)dirtyViews.delete(view);else dirtyViews.clear();state.categoryDirty=dirtyViews.size>0;state.sourceSaveStatus=message;}
    const state={positions:[],clients:[],categories:new Map(),yahooTickers:new Map(),yahooSeries:new Map(),yahooLoading:false,cashOverrides:new Map(),balanceLinks:{},balances:[],balanceFile:'',balanceDate:null,positionsDate:null,positionsDateSource:'',balanceDateSource:'',fxRates:{},fxSource:{},includeCash:true,bands:{muy_conservador:[0,15],prudente:[15,30],equilibrado:[30,50],decidido:[50,75],muy_arriesgado:[75,100]},houseFunds:new Map(),positionsFile:'',controlFile:'',categoryFile:'',categoryDirty:false,tab:'summary',categoryView:'mapping',selected:'',selectedFund:'',search:'',fundSort:'amount',fundType:'all',fundProduct:'all',fundCategory:'all',validityType:'all',validityStatus:'all',levelSort:'base',levelDescending:true};
    const esc=value=>escapeHtml(OverviewCore.repairText(value));
    const money=value=>Number.isFinite(value)?new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(value):'—';
    const pct=value=>Number.isFinite(value)?`${value.toFixed(2)}%`:'—';
    const date=value=>value instanceof Date&&Number.isFinite(+value)?value.toLocaleDateString('es-ES'):'—';
    const inputDate=value=>value instanceof Date&&Number.isFinite(+value)?`${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`:'';
    const toDate=value=>parseExcelDate(value);
    function extractValuationDate(value){
        if(typeof value==='string'){
            const text=value.trim(),spanish=text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
            if(spanish){
                const [,day,month,year]=spanish.map(Number),result=new Date(year,month-1,day,12);
                return result.getDate()===day&&result.getMonth()===month-1?result:null;
            }
            if(/^\d{4}-\d{2}-\d{2}$/.test(text)){
                const result=new Date(text+'T12:00:00');
                return inputDate(result)===text?result:null;
            }
        }
        return toDate(value);
    }
    const fxSheetName='Tipos de cambio';
    const fxHeaders=['Fecha','Divisa','Unidades por EUR','Fuente'];
    const fxHistory=new Map();
    function fxDateKey(value,date1904=false){
        if(typeof value==='number'){
            const parsed=XLSX.SSF.parse_date_code(value,{date1904});
            return parsed?inputDate(new Date(parsed.y,parsed.m-1,parsed.d,12)):'';
        }
        return inputDate(extractValuationDate(value));
    }
    function readFxSheet(workbook){
        const name=findSheet(workbook,[fxSheetName]);
        const items=new Map();
        if(!name)return items;
        const [headers=[],...rows]=XLSX.utils.sheet_to_json(workbook.Sheets[name],{header:1,raw:true,defval:null,range:0});
        const columns=fxHeaders.map(header=>headers.findIndex(item=>OverviewCore.key(item)===OverviewCore.key(header)));
        if(columns.some(index=>index<0))throw Error('Tipos de cambio: usa las columnas Fecha, Divisa, Unidades por EUR y Fuente.');
        for(const [index,row] of rows.entries()){
            const [dateValue,code,amount,origin]=columns.map(column=>row[column]);
            if([dateValue,code,amount,origin].every(value=>value==null||String(value).trim()===''))continue;
            const day=fxDateKey(dateValue,Boolean(workbook.Workbook?.WBProps?.date1904)),currency=String(code??'').trim().toUpperCase();
            const rate=exposure(amount),source=String(origin??'').trim();
            if(!day||!/^[A-Z]{3}$/.test(currency)||currency==='EUR'||!Number.isFinite(rate)||rate<=0||!source)throw Error(`Tipos de cambio, fila ${index+2}: indica fecha, divisa distinta de EUR, tipo positivo y fuente.`);
            const key=`${day}|${currency}`;
            if(items.has(key))throw Error(`Tipos de cambio: hay dos filas para ${currency} el ${day}.`);
            items.set(key,{day,currency,rate,source});
        }
        return items;
    }
    function applyValuationRates(){
        if(!window.APP_EXCEL_ONLY)return;
        const day=inputDate(state.balanceDate);
        state.fxRates={};state.fxSource={};
        if(!day)return;
        for(const currency of new Set(state.balances.map(row=>row.currency))){
            const item=fxHistory.get(`${day}|${currency}`);
            if(item){state.fxRates[currency]=item.rate;state.fxSource[currency]=item.source;}
        }
    }
    function saveValuationRate(field,root){
        const day=inputDate(state.balanceDate),currency=field.dataset.fx??field.dataset.fxSource;
        const rateField=root.querySelector(`[data-fx="${currency}"]`),sourceField=root.querySelector(`[data-fx-source="${currency}"]`);
        const rate=rateField.valueAsNumber,source=sourceField.value.trim();
        if(!day||!Number.isFinite(rate)||rate<=0||!source){
            rateField.dataset.fxPending='true';
            root.querySelector('.overview-status').textContent='Indica la fecha de saldos, un tipo positivo y su fuente.';
            return false;
        }
        delete rateField.dataset.fxPending;
        const key=`${day}|${currency}`,previous=fxHistory.get(key);
        if(previous?.rate!==rate||previous?.source!==source){
            fxHistory.set(key,{day,currency,rate,source});
            markDirty('fx');applyValuationRates();
        }
        root.querySelector('.overview-status').textContent='';
        root.querySelector('[data-fx-summary]').textContent=cashResult().unresolved.length?'Hay saldos sin convertir para esta fecha.':'Todos los saldos en divisa convertidos.';
        return true;
    }
    function todayValuation(){const now=new Date();now.setHours(12,0,0,0);return now;}
    const fileDate=name=>{const match=String(name||'').match(/(?:^|\D)(\d{2})(\d{2})(20\d{2})(?:\D|$)/);if(!match)return null;const date=new Date(+match[3],+match[2]-1,+match[1]);return date.getFullYear()===+match[3]&&date.getMonth()===+match[2]-1&&date.getDate()===+match[1]?date:null;};
    const plusMonths=(value,months)=>{const start=toDate(value);if(!start||!Number.isFinite(months)||months<=0)return null;const first=new Date(start.getFullYear(),start.getMonth()+months,1),lastDay=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();return new Date(first.getFullYear(),first.getMonth(),Math.min(start.getDate(),lastDay));};
    const accountList=value=>String(value||'').split(/[;,\n]+/).map(item=>item.trim()).filter(Boolean);
    const calendarDays=(from,to)=>Math.round((Date.UTC(to.getFullYear(),to.getMonth(),to.getDate())-Date.UTC(from.getFullYear(),from.getMonth(),from.getDate()))/86400000);
    const modelsByOrg=()=>Object.fromEntries(['GDC','GICI'].map(org=>[org,GdcModel.state.mode===org?GdcModel.state.models:GdcModel.state.scopes[org]?.models||[]]));
    const categoryType=value=>{const text=OverviewCore.key(value);return text==='rv'||text==='renta variable'?'RV':text==='rf'||text==='renta fija'?'RF':text==='otros'?'Otros':'';};
    const categoryColumns=['TIPO PRODUCTO','ISIN','INSTRUMENTO','Tipo Activo','TIPO ACTIVO +','TIPO ACTIVO VS BENCH','DIVISA','HEDGE','ESTRATEGIA DE INVERSIÓN','EUR EXPO','USD EXPO','OTROS EXPO','eur+usd'];
    const exposure=value=>value===null||value===undefined||String(value).trim()===''?NaN:parseRankingNumber(value);
    function automaticCategory(fund){
        const suggested=categorySuggestion(fund);
        if(suggested)return {...suggested,source:'Universo + mapeo modelo'};
        const position=state.positions.find(row=>row.isin===fund.isin),asset=OverviewCore.key(position?.assetType),product=OverviewCore.key(position?.productType);
        const pooled=/fund|fondo|etf|plan|iic/.test(product);
        if(asset.startsWith('acciones ')||asset==='accion individual'||!pooled&&/^(equities|equity|stocks?|shares?)(\s|$)/.test(asset))return {isin:fund.isin,type:'RV',assetType:'RENTA VARIABLE',generic:'RV directa',source:'Tipo de activo en posiciones'};
        if(!pooled&&(product==='renta fija'||/^(fixed income|direct bonds?|bonds?)(\s|$)/.test(product)||asset.startsWith('deuda ')||asset.startsWith('bonos y obligaciones')||asset.startsWith('renta fija ')||/^(fixed income|direct bonds?|bonds?)(\s|$)/.test(asset)))return {isin:fund.isin,type:'RF',assetType:'RENTA FIJA',generic:'RF directa',source:'Tipo de activo en posiciones'};
        return null;
    }
    function effectiveCategories(){
        const known=new Map(state.categories);
        for(const position of state.positions)if(!known.get(position.isin)?.generic){
            const suggestion=automaticCategory(position);
            if(suggestion)known.set(position.isin,{...known.get(position.isin),...suggestion,productType:known.get(position.isin)?.productType||position.productType,instrument:known.get(position.isin)?.instrument||position.name});
        }
        return known;
    }
    function capturePositions(rows,fileName){
        state.cashOverrides.clear();state.selectedFund='';
        const parsed=(rows||[]).filter(row=>!OverviewCore.blockedPosition(row)).map(row=>({
            isin:normalizeIsin(OverviewCore.field(row,[...OverviewCore.positionColumns.isin,'Ticker'])),
            account:String(OverviewCore.field(row,OverviewCore.positionColumns.account)||'').trim(),
            accountLabel:String(looseRowValue(row,['ACCOUNT','Cliente'])||'').trim(),
            name:String(OverviewCore.field(row,[...OverviewCore.positionColumns.instrument,'Nombre'])||'').trim(),
            amount:parseRankingNumber(OverviewCore.field(row,[...OverviewCore.positionColumns.eur,'Counter Value','Contravalor','Valor efectivo','Market Value'])),
            productType:String(OverviewCore.field(row,OverviewCore.positionColumns.product)||'').trim(),
            assetType:String(OverviewCore.field(row,OverviewCore.positionColumns.asset)||'').trim()
        })).filter(row=>row.isin&&row.account);
        const net=new Map();
        for(const row of parsed){
            const key=`${OverviewCore.id(row.account)}|${row.isin}`,prior=net.get(key);
            if(!prior){net.set(key,{...row,amount:Number.isFinite(row.amount)?row.amount:NaN});continue;}
            prior.amount=Number.isFinite(prior.amount)&&Number.isFinite(row.amount)?prior.amount+row.amount:NaN;
            if(!prior.name&&row.name)prior.name=row.name;
        }
        state.positions=[...net.values()].filter(row=>!Number.isFinite(row.amount)||row.amount>0.005);
        state.positionsFile=fileName;const dates=[...new Set((rows||[]).map(row=>inputDate(extractValuationDate(looseRowValue(row,['VALUATION DATE','POSITION DATE','FECHA VALORACIÓN','FECHA DE VALORACIÓN'])))).filter(Boolean))];
        const named=fileDate(fileName);
        state.positionsDate=dates.length===1?new Date(dates[0]+'T12:00:00'):dates.length?null:named||todayValuation();
        state.positionsDateSource=dates.length===1?'Excel de posiciones':dates.length?'Pendiente: fechas distintas':named?'Nombre del archivo':'Hoy (por defecto)';render();loadYahooSeries();
    }
    function controlRows(workbook){
        const sheet=findSheet(workbook,['Control DNI & TEST']);
        if(!sheet)throw new Error('Falta la hoja Control DNI & TEST. No se han cargado clientes.');
        const range=XLSX.utils.decode_range(workbook.Sheets[sheet]['!ref']);range.s.c=0;range.s.r=0;
        const grid=XLSX.utils.sheet_to_json(workbook.Sheets[sheet],{header:1,defval:null,raw:true,range});
        const header=grid[2]||[];
        if(!String(header[2]||'').toUpperCase().includes('CUENTA')||!String(header[49]||'').toUpperCase().includes('PERFIL'))throw new Error('El formato del control ha cambiado: revisa las columnas CUENTA y PERFIL GESTION ID.');
        const docs=[['Titular',6,7],['Cotitular',10,11],['Apoderado',14,15],['Representante 1',18,19],['Representante 2',22,23],['Autorizado 1',26,27],['Autorizado 2',30,31],['Autorizado 3',34,35]];
        return grid.slice(3).map(row=>{
            const account=String(row[2]||'').trim(),code=String(row[60]||'').trim();
            if(!account&&!code)return null;
            return {account,code,name:String(row[1]||code||account).trim(),organization:String(row[55]||'').trim().toUpperCase(),profile:String(row[49]||'').trim(),commission:exposure(row[57]),reportedAum:parseRankingNumber(row[63]),qualitative:[['Estado',row[3]],['Resultado test',row[48]],['Condiciones',row[59]],['Control tarifas',row[56]],['Grupo familiar',row[53]],['Empleado',row[62]]].filter(([,value])=>value!==null&&value!==undefined&&String(value).trim()!==''),
                documents:docs.filter(([role,documentIndex,expiryIndex])=>role==='Titular'||row[documentIndex-1]||row[documentIndex]||row[expiryIndex]).map(([role,documentIndex,expiryIndex])=>({role,name:String(role==='Titular'?row[1]||'':row[documentIndex-1]||'').trim(),present:Boolean(row[documentIndex]),expiry:toDate(row[expiryIndex])})),
                valueAccounts:accountList(row[41]),cashAccounts:accountList(row[40]),contractDate:toDate(row[5]),
                kycExpiry:plusMonths(row[43],Number(row[45])),suitabilityExpiry:toDate(row[46]),esgExpiry:toDate(row[50]),birthday:toDate(row[64])};
        }).filter(Boolean);
    }
    async function importControl(file){
        if(!file)return;
        const clients=controlRows(await readWorkbook(file));
        state.clients=clients;state.controlFile=file.name;state.cashOverrides.clear();render();
    }
    async function importCategories(file){
        if(!file)return;
        const book=await readWorkbook(file),result=loadCategoriesWorkbook(book,file.name);
        if(window.APP_CONFIDENTIAL&&typeof SharedData!=='undefined')await SharedData.register('categories',file,book);
        return result;
    }
    async function importBalances(file){
        if(!file)return;
        const workbook=await readWorkbook(file);
        const rows=bestRowsByDetectedHeader(workbook,OverviewCore.balanceHeaders);
        if(!rows.length)throw new Error('Saldos: faltan las columnas de cuenta transaccional, divisa o saldo.');
        const balances=OverviewCore.parseBalanceRows(rows,exposure);
        if(!balances.length)throw new Error('Saldos: no se encontraron registros válidos de cuenta, subcuenta, divisa y saldo.');
        state.balances=balances;state.balanceFile=file.name;
        const currencies=[...new Set(state.balances.filter(row=>row.amount!==0&&row.currency!=='EUR').map(row=>row.currency))];
        const dates=state.balances.map(row=>extractValuationDate(row.date)).filter(Boolean);
        const named=fileDate(file.name);
        state.balanceDate=dates.length?(dates.every(value=>value.toDateString()===dates[0].toDateString())?dates[0]:null):named||todayValuation();
        state.balanceDateSource=dates.length?(state.balanceDate?'Excel de saldos':'Pendiente: fechas distintas'):named?'Nombre del archivo':'Hoy (por defecto)';
        const asOf=dates.length?new Date(Math.min(...dates.map(Number))):new Date();
        const start=new Date(asOf);start.setDate(start.getDate()-14);
        const end=new Date(asOf);end.setDate(end.getDate()+2);
        if(window.APP_EXCEL_ONLY){applyValuationRates();render();return;}
        await Promise.all(currencies.filter(currency=>!Number.isFinite(state.fxRates[currency])).map(async currency=>{
            try{
                const prices=await MarketData.prices(`EUR${currency}=X`,start.toISOString().slice(0,10),end.toISOString().slice(0,10));
                const available=prices.filter(point=>point.date<=asOf),last=available.at(-1);
                if(!last)throw new Error('Sin precio anterior a la fecha de saldo');
                state.fxRates[currency]=last.price;state.fxSource[currency]=`Yahoo · ${last.date.toLocaleDateString('es-ES')}`;
            }catch(error){state.fxSource[currency]=`Pendiente: ${error.message}`;}
        }));
        render();
    }
    function loadCategoriesWorkbook(workbook,fileName){
        const rates=readFxSheet(workbook);
        const sheet=findSheet(workbook,['Categorización','Categorizacion']);
        if(!sheet)throw new Error('Falta la hoja Categorización con una columna ISIN.');
        const rows=sheetRowsFromHeader(workbook,sheet),next=new Map();
        for(const row of rows){
            const isin=normalizeIsin(looseRowValue(row,['ISIN']));
            if(!isin)continue;
            const generic=String(row['TIPO ACTIVO +']??looseRowValue(row,['Categoría genérica','Categoria generica','Categoría','Categoria'])??'').trim();
            const assetType=String(row['Tipo Activo']??row['TIPO ACTIVO']??looseRowValue(row,['Tipo','RV/RF'])??'').trim();
            next.set(isin,{isin,generic,benchCategory:String(looseRowValue(row,['TIPO ACTIVO VS BENCH'])||'').trim(),type:categoryType(assetType),assetType:assetType||'',productType:String(looseRowValue(row,['TIPO PRODUCTO'])||'').trim(),instrument:String(looseRowValue(row,['INSTRUMENTO','Nombre'])||'').trim(),currency:String(looseRowValue(row,['DIVISA'])||'').trim(),hedge:String(looseRowValue(row,['HEDGE'])||'').trim(),strategy:String(looseRowValue(row,['ESTRATEGIA DE INVERSIÓN','ESTRATEGIA DE INVERSION'])||'').trim(),eurExpo:exposure(looseRowValue(row,['EUR EXPO'])),usdExpo:exposure(looseRowValue(row,['USD EXPO'])),otherExpo:exposure(looseRowValue(row,['OTROS EXPO','OTROS EXP','OTROS EX']))});
        }
        fxHistory.clear();for(const [key,item] of rates)fxHistory.set(key,item);applyValuationRates();
        state.categories=next;state.categoryFile=fileName;state.categoryDirty=false;state.sourceSaveStatus='';dirtyViews.clear();
        const yahooSheet=findSheet(workbook,['Yahoo tickers','Tickers Yahoo']);
        state.yahooTickers=new Map(yahooSheet?sheetRowsFromHeader(workbook,yahooSheet).map(row=>[normalizeIsin(looseRowValue(row,['ISIN'])),String(looseRowValue(row,['Ticker Yahoo','Ticker YF'])||'').trim().toUpperCase()]).filter(([isin,ticker])=>isin&&ticker):[]);
        state.yahooSeries.clear();
        const rfSheet=findSheet(workbook,['Renta fija','RF']);
        if(rfSheet){
            const rows=sheetRowsFromHeader(workbook,rfSheet),entries=rows.map(row=>{const kind=OverviewCore.key(looseRowValue(row,['Tipo'])),identifier=OverviewCore.id(looseRowValue(row,['Identificador','ISIN','Ticker'])),key=`${kind==='indice'||kind==='benchmark'?'B':'F'}:${identifier}`;return [key,{duration:exposure(looseRowValue(row,['Duracion modificada (anos)','Duración modificada (años)','Duración'])),ytm:exposure(looseRowValue(row,['YTM (%)','YTM']))}];}).filter(([key])=>/^[BF]:[A-Z0-9]+$/.test(key));
            GdcModel.mergeRfMetrics(entries,{replace:true});render();
        }
        else render();
        const bandSheet=findSheet(workbook,['Limites RV','Límites RV']);
        if(bandSheet){state.bands={muy_conservador:[0,15],prudente:[15,30],equilibrado:[30,50],decidido:[50,75],muy_arriesgado:[75,100]};for(const row of sheetRowsFromHeader(workbook,bandSheet)){
            const profile=ModelPortfolioCore.profile(looseRowValue(row,['Perfil','PERFILES DE']));
            const low=exposure(looseRowValue(row,['Banda inferior','Min RV'])),high=exposure(looseRowValue(row,['Banda superior','Max RV']));
            if(profile&&Number.isFinite(low)&&Number.isFinite(high)&&low>=0&&high<=100&&low<high)state.bands[profile]=[low,high];
        }}
        const linksSheet=findSheet(workbook,['Correspondencias efectivo']);
        if(linksSheet){state.balanceLinks={};for(const row of sheetRowsFromHeader(workbook,linksSheet)){
            const source=OverviewCore.id(looseRowValue(row,['Cuenta efectivo'])),target=OverviewCore.id(looseRowValue(row,['Cuenta valores']));
            if(source&&target)state.balanceLinks[source]=target;
        }}
        const houseSheet=findSheet(workbook,['Fondos Santalucia','Fondos de la casa']);
        if(houseSheet){state.houseFunds=new Map();for(const row of sheetRowsFromHeader(workbook,houseSheet)){
            const isin=normalizeIsin(looseRowValue(row,['ISIN']));if(!isin)continue;
            const flag=OverviewCore.key(looseRowValue(row,['Es fondo casa','Fondo casa']));
            state.houseFunds.set(isin,{house:['si','sí','1','true'].includes(flag)?true:['no','0','false'].includes(flag)?false:null,ter:exposure(looseRowValue(row,['TER (%)','TER']))});
        }}
        render();
        loadYahooSeries();
    }
    function exportMarketCatalog({returnWorkbook=false}={}){
        if(!state.categories.size)throw Error('Carga el Excel de Categorización antes de exportar el catálogo.');
        const workbook=XLSX.utils.book_new(),rows=[...state.categories].sort(([a],[b])=>a.localeCompare(b));
        const categories=[['ISIN','INSTRUMENTO','Tipo Activo','TIPO ACTIVO +'],...rows.map(([isin,row])=>[isin,row.instrument||isin,row.assetType||row.type||'',row.generic||''])];
        const tickers=[['ISIN','Ticker Yahoo'],...[...state.yahooTickers].filter(([,ticker])=>ticker).sort(([a],[b])=>a.localeCompare(b))];
        XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet(categories),'Categorización');XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet(tickers),'Yahoo tickers');
        if(returnWorkbook)return workbook;XLSX.writeFile(workbook,'Catalogo de mercados.xlsx');
    }
    function exportCategories({returnWorkbook=false}={}){
        if(!window.XLSX)throw new Error('No se ha cargado XLSX.');
        const workbook=XLSX.utils.book_new(),known=effectiveCategories();
        for(const position of state.positions)if(!known.has(position.isin))known.set(position.isin,{isin:position.isin,generic:'',type:''});
        const grid=[categoryColumns,...[...known.values()].sort((a,b)=>a.isin.localeCompare(b.isin)).map(row=>{const source=state.positions.find(p=>p.isin===row.isin),mix=OverviewCore.exposureMix(row);return [row.productType||source?.productType||'',row.isin,row.instrument||source?.name||'',row.assetType||({RV:'RENTA VARIABLE',RF:'RENTA FIJA',Otros:'OTROS'}[row.type]||''),row.generic||'',row.benchCategory||'',row.currency||'',row.hedge||'',row.strategy||'',Number.isFinite(row.eurExpo)?row.eurExpo:'',Number.isFinite(row.usdExpo)?row.usdExpo:'',Number.isFinite(row.otherExpo)?row.otherExpo:'',mix?row.eurExpo+row.usdExpo:''];})];
        const sheet=XLSX.utils.aoa_to_sheet(grid);sheet['!autofilter']={ref:`A1:M${grid.length}`};sheet['!cols']=[20,17,44,18,20,22,10,10,25,11,11,12,11].map(wch=>({wch}));
        XLSX.utils.book_append_sheet(workbook,sheet,'Categorización');
        const yahooRows=[['ISIN','Instrumento','Ticker Yahoo'],...[...known.values()].sort((a,b)=>a.isin.localeCompare(b.isin)).map(row=>[row.isin,row.instrument||state.positions.find(item=>item.isin===row.isin)?.name||'',state.yahooTickers.get(row.isin)||''])];
        const yahooSheet=XLSX.utils.aoa_to_sheet(yahooRows);yahooSheet['!autofilter']={ref:`A1:C${yahooRows.length}`};yahooSheet['!cols']=[22,48,22].map(wch=>({wch}));XLSX.utils.book_append_sheet(workbook,yahooSheet,'Yahoo tickers');
        const rfRows=[['Tipo','Identificador','Nombre','Duracion modificada (anos)','YTM (%)'],...[...rfInventory(data())].sort(([a],[b])=>a.localeCompare(b)).map(([key,fund])=>{const item=GdcModel.state.rfMetrics[key]||{},identifier=key.slice(2),name=fund?.name||GdcModel.state.fundNames[identifier]||GdcModel.state.benchmarkMeta[identifier]?.name||fundUniverseState?.isinIndex?.get(identifier)?.name||'';return [key.startsWith('B:')?'INDICE':'FONDO',identifier,name,Number.isFinite(item.duration)?item.duration:'',Number.isFinite(item.ytm)?item.ytm:''];})];
        const rfSheet=XLSX.utils.aoa_to_sheet(rfRows);rfSheet['!autofilter']={ref:`A1:E${rfRows.length}`};rfSheet['!cols']=[14,22,44,27,14].map(wch=>({wch}));XLSX.utils.book_append_sheet(workbook,rfSheet,'Renta fija');
        const bands=[['Perfil','Banda inferior','Banda superior','Max RV'],...Object.entries(state.bands).map(([profile,[low,high]])=>[profile.replaceAll('_',' ').toUpperCase(),low,high,high])];
        XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet(bands),'Limites RV');
        const houseInventory=new Map([...state.houseFunds.keys()].map(isin=>[isin,{isin,name:known.get(isin)?.instrument||'',productType:known.get(isin)?.productType||''}]));
        for(const fund of data().funds)houseInventory.set(fund.isin,fund);
        const house=[['ISIN','Instrumento','Es fondo casa','TER (%)'],...[...houseInventory.values()].sort((a,b)=>a.isin.localeCompare(b.isin)).map(fund=>{const item=houseInfo(fund);return [fund.isin,fund.name,item.house===true?'SI':item.house===false?'NO':'REVISAR',Number.isFinite(item.ter)?item.ter:''];})];
        XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet(house),'Fondos Santalucia');
        const savedLinks={...state.balanceLinks,...OverviewCore.matchBalanceAccounts(state.positions,state.balances,state.balanceLinks,state.clients).links};
        const links=[['Cuenta efectivo','Cuenta valores'],...Object.entries(savedLinks).sort(([a],[b])=>a.localeCompare(b))];
        XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet(links),'Correspondencias efectivo');
        const rates=[...fxHistory.values()].sort((a,b)=>a.day.localeCompare(b.day)||a.currency.localeCompare(b.currency));
        XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet([fxHeaders,...rates.map(({day,currency,rate,source})=>[day,currency,rate,source])]),fxSheetName);
        if(returnWorkbook)return workbook;
        XLSX.writeFile(workbook,'Categorizacion_carteras.xlsx');
        if(!window.APP_CONFIDENTIAL)state.categoryDirty=false;render();
    }
    function saveCategory(form,{commit=true}={}){
        const isin=normalizeIsin(form.dataset.isin),generic=form.querySelector('[name="generic"]').value.trim(),type=form.querySelector('[name="type"]').value;
        if(!isin||!generic||!['RV','RF','Otros'].includes(type))throw new Error('Indica categoría genérica y tipo RV, RF u Otros.');
        const prior=state.categories.get(isin)||{},source=state.positions.find(row=>row.isin===isin),read=name=>form.querySelector(`[name="${name}"]`)?.value.trim()||'';
        const record={...prior,isin,generic,benchCategory:read('benchCategory'),type,assetType:{RV:'RENTA VARIABLE',RF:'RENTA FIJA',Otros:'OTROS'}[type],productType:read('productType')||source?.productType||'',instrument:read('instrument')||source?.name||'',currency:read('currency'),hedge:read('hedge'),strategy:read('strategy'),eurExpo:exposure(read('eurExpo')),usdExpo:exposure(read('usdExpo')),otherExpo:exposure(read('otherExpo'))};
        if(!commit)return record;state.categories.set(isin,record);markDirty('mapping');render();
    }
    function categorySuggestion(fund){
        const record=fundUniverseState?.isinIndex?.get(fund.isin);
        if(!record?.category)return null;
        const candidates=new Map();
        for(const models of Object.values(modelsByOrg()))for(const portfolio of models)for(const row of portfolio.rows){
            if((row.subcategories||[]).some(category=>OverviewCore.key(category)===OverviewCore.key(record.category))&&['RV','RF','Otros'].includes(row.assetType))candidates.set(OverviewCore.key(row.generic),{isin:fund.isin,generic:row.generic,type:row.assetType,assetType:{RV:'RENTA VARIABLE',RF:'RENTA FIJA',Otros:'OTROS'}[row.assetType]});
        }
        return candidates.size===1?[...candidates.values()][0]:null;
    }
    function acceptSuggestions(){
        const suggestions=data().funds.filter(fund=>!state.categories.get(fund.isin)?.generic).map(categorySuggestion).filter(Boolean);
        for(const suggestion of suggestions)state.categories.set(suggestion.isin,{...state.categories.get(suggestion.isin),...suggestion});
        if(suggestions.length)markDirty('mapping');
        render();
    }
    function houseInfo(fund){
        const saved=state.houseFunds.get(fund.isin),name=OverviewCore.key(fund.name).replace(/[^a-z]/g,''),recognized=/santa?lucia/.test(name);
        const record=fundUniverseState?.isinIndex?.get(fund.isin);
        const direct=/accion individual|bono directo|etf|plan de pensiones/.test(OverviewCore.key(fund.productType));
        return {house:typeof saved?.house==='boolean'?saved.house:recognized?true:direct?false:null,ter:Number.isFinite(saved?.ter)?saved.ter:Number.isFinite(record?.ter)?record.ter:NaN};
    }
    function needsTer(fund){
        const product=OverviewCore.key(fund.productType||fund.classification?.productType),asset=OverviewCore.key(fund.assetType);
        return /etf|fondo|fund|plan/.test(product)||!/accion individual|bono directo|accion directa|deuda directa|direct bond|direct equity|stock|share/.test(product)&&!/^acciones (internacionales|nacionales)|^deuda |^bonos y obligaciones|^equities|^equity|^stocks|^shares|^direct bond/.test(asset);
    }
    function canEditTer(fund){
        const position=state.positions.find(item=>item.isin===fund.isin);
        const product=OverviewCore.key(fund.productType||fund.classification?.productType);
        const asset=OverviewCore.key(position?.assetType||fund.assetType||fund.classification?.assetType);
        if(/accion individual|bono directo|accion directa|deuda directa|direct bond|direct equity|stock|share/.test(product))return false;
        if(/^(acciones|equities|equity|stocks|shares|bonos y obligaciones|deuda|direct bond)\b/.test(asset)&&!/fondo|fund|iic|plan/.test(product))return false;
        return /\b(etf|fondos?|funds?|plan|iic)\b/.test(product+' '+asset)||fundUniverseState?.isinIndex?.has(fund.isin)===true;
    }
    function cashResult(){
        const converted=OverviewCore.convertBalances(state.balances,state.fxRates);
        const matching=OverviewCore.matchBalanceAccounts(state.positions,state.balances,state.balanceLinks,state.clients),amounts={};
        for(const [source,target] of Object.entries(matching.links))if(Object.prototype.hasOwnProperty.call(converted.amounts,source))amounts[target]=(amounts[target]||0)+converted.amounts[source];
        for(const item of converted.unresolved){const target=matching.links[OverviewCore.id(item.account)];if(target)amounts[target]=NaN;}
        return {...converted,...matching,amounts:{...amounts,...Object.fromEntries([...state.cashOverrides].map(([account,value])=>[OverviewCore.id(account),value]))}};
    }
    async function loadYahooSeries(){
        if(window.APP_EXCEL_ONLY)return;
        if(state.yahooLoading)return;
        const active=[...new Set(state.positions.map(row=>row.isin))].map(isin=>[isin,state.yahooTickers.get(isin)]).filter(([,ticker])=>ticker&&!state.yahooSeries.has(ticker));
        if(!active.length){renderYahooChart();return;}
        state.yahooLoading=true;render();
        const start=new Date();start.setFullYear(start.getFullYear()-10);const from=start.toISOString().slice(0,10),to=new Date().toISOString().slice(0,10);
        for(let i=0;i<active.length;i+=6)await Promise.all(active.slice(i,i+6).map(async([,ticker])=>{
            try{state.yahooSeries.set(ticker,await MarketData.prices(ticker,from,to));}catch{state.yahooSeries.set(ticker,[]);}
        }));
        state.yahooLoading=false;render();
    }
    function renderYahooChart(){
        const chart=document.getElementById('overviewYahooChart');if(!chart||state.tab!=='categories'||state.categoryView!=='yahoo'||!window.Plotly)return;
        const funds=data().funds.filter(fund=>state.yahooTickers.has(fund.isin));
        const traces=funds.map(fund=>{const ticker=state.yahooTickers.get(fund.isin),series=state.yahooSeries.get(ticker)||[],first=series[0]?.price;
            return first>0?{type:'scatter',mode:'lines',name:`${fund.name} (${fund.isin})`,x:series.map(point=>point.date),y:series.map(point=>point.price/first*100)}:null;
        }).filter(Boolean);
        if(traces.length)FinancialVisuals.newPlot(chart,traces,{title:'Evolución de activos en cartera · base 100',yaxis:{title:'Base 100'},hovermode:'x unified',height:440,margin:{t:55,l:60,r:20,b:70},legend:{orientation:'h',y:-.25}},{responsive:true});
    }
    function data(){
        const cash=cashResult(),positions=state.positions.map(row=>({...row,house:houseInfo(row).house}));
        const valuationAligned=!state.balances.length||Boolean(state.positionsDate&&state.balanceDate&&state.positionsDate.toDateString()===state.balanceDate.toDateString());
        return {...OverviewCore.analyze({positions,clients:state.clients,categories:[...effectiveCategories().values()],cashByAccount:cash.amounts,modelsByOrg:modelsByOrg(),rfMetrics:GdcModel.state.rfMetrics,bandsByProfile:state.bands,valuationAligned}),cashUnresolved:cash.unresolved,balanceMatch:cash};
    }
    const badge=value=>`<span class="overview-badge overview-${['dentro','vigente'].includes(value)?'ok':['caducado','excede máximo','bajo mínimo'].includes(value)?'bad':'warn'}">${esc(value)}</span>`;
    function commissionRate(row){
        const raw=row.client?.commission;
        return Number.isFinite(raw)&&raw>=0?(raw<=1?raw:raw/100):NaN;
    }
    function economics(result){
        const integrated=result.accounts.reduce((sum,row)=>sum+row.base,0);
        let feeBase=0,management=0,missingFees=0;
        for(const row of result.accounts){
            const rate=commissionRate(row);
            if(Number.isFinite(rate)){feeBase+=row.base;management+=row.base*rate;}
            else missingFees++;
        }
        let houseAum=0,houseTerBase=0,houseTerCost=0,unreviewed=0;
        for(const fund of result.funds){
            const item=houseInfo(fund);
            if(item.house===true){houseAum+=fund.amount;if(Number.isFinite(item.ter)){houseTerBase+=fund.amount;houseTerCost+=fund.amount*item.ter/100;}}
            else if(item.house===null)unreviewed+=fund.amount;
        }
        return {integrated,feeBase,management,missingFees,weightedFee:feeBase>0?management/feeBase*100:NaN,houseAum,houseTerBase,houseTerCost,houseTer:houseTerBase>0?houseTerCost/houseTerBase*100:NaN,unreviewed};
    }
    function currencyWithCash(row,includeCash=state.includeCash){
        const exposure={...row.currencyExposure};
        if(!includeCash||!row.cashKnown)return exposure;
        const matching=OverviewCore.matchBalanceAccounts(state.positions,state.balances,state.balanceLinks,state.clients);
        const accounts=new Set(row.accountNumbers||[OverviewCore.id(row.account)]),sources=new Set(Object.entries(matching.links).filter(([,target])=>accounts.has(target)).map(([source])=>source));
        const booked=state.balances.filter(item=>sources.has(OverviewCore.id(item.account)));
        if([...accounts].some(account=>state.cashOverrides.has(account))||!booked.length){exposure.eur+=row.cash;return exposure;}
        for(const item of booked){const amount=item.amount/(item.currency==='EUR'?1:state.fxRates[item.currency]);if(!Number.isFinite(amount))continue;const bucket=item.currency==='EUR'?'eur':item.currency==='USD'?'usd':'other';exposure[bucket]+=amount;}
        return exposure;
    }
    function levels(result){
        const rows=result.accounts.map(row=>{
            const base=row.base,rf=row.positions.filter(item=>item.classification?.type==='RF').reduce((sum,item)=>sum+item.amount,0);
            const exposure=currencyWithCash(row,true),known=exposure.eur+exposure.usd+exposure.other;
            let terCost=0,terMissing=0;
            for(const item of row.positions){
                if(!(item.amount>0))continue;
                if(!needsTer(item))continue;
                const ter=houseInfo(item).ter;
                if(Number.isFinite(ter))terCost+=item.amount*ter/100;else terMissing+=item.amount;
            }
            const raw=row.client?.commission,management=Number.isFinite(raw)?raw<=1?raw*100:raw:NaN;
            const ter=base>0&&terMissing<0.005?terCost/base*100:NaN;
            // Desglose provisional: el IVA se retira del importe bruto antes de restar la depositaría sin IVA.
            const implicit=Number.isFinite(ter)&&Number.isFinite(management)?ter+management/1.21-0.15:NaN;
            return {row,rf,exposure,known,ter,terMissing,management,implicit};
        });
        const sortValue=item=>{const {row,rf,exposure,known,ter,management,implicit}=item,base=row.base;
            return {account:row.client?.name||row.account,organization:row.organization,profile:row.client?.profile,test:row.client?.qualitative?.find(([label])=>label==='Resultado test')?.[1],base,rv:row.rvPct,rf:base>0?rf/base*100:NaN,cash:row.cashKnown&&base>0?row.cash/base*100:NaN,band:row.bandPosition,eur:base>0&&known>=base-.01?exposure.eur/base*100:NaN,usd:base>0&&known>=base-.01?exposure.usd/base*100:NaN,other:base>0&&known>=base-.01?exposure.other/base*100:NaN,duration:row.rf.duration,ytm:row.rf.ytm,ter,management,implicit,limit:row.limit}[state.levelSort];
        };
        rows.sort((a,b)=>{const x=sortValue(a),y=sortValue(b),missingX=x==null||typeof x==='number'&&!Number.isFinite(x),missingY=y==null||typeof y==='number'&&!Number.isFinite(y);if(missingX||missingY)return Number(missingX)-Number(missingY);const order=typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'es');return state.levelDescending?-order:order;});
        const cell=value=>`<td class="num">${pct(value)}</td>`;
        return `<div class="overview-metrics"><div><span>Carteras analizadas</span><strong>${result.accounts.length}</strong></div><div><span>Posición integrada</span><strong>${money(result.accounts.reduce((total,row)=>total+row.base,0))}</strong></div><div><span>Fuera de banda</span><strong>${result.accounts.filter(row=>['bajo mínimo','excede máximo'].includes(row.limit)).length}</strong></div><div><span>Por verificar</span><strong>${result.accounts.filter(row=>!['dentro','bajo mínimo','excede máximo'].includes(row.limit)).length}</strong></div></div><h3>Niveles por cliente</h3><p class="overview-context">Pesos sobre posición integrada conocida (posiciones + efectivo confirmado); si falta efectivo, son orientativos sobre invertido. Las divisas son exposición económica look-through, no divisa de cotización. YTM y duración se ponderan dentro de RF y exigen cobertura completa. TER ponderado sobre la posición integrada: los instrumentos directos no tienen TER; cualquier fondo sin TER deja el dato pendiente. Comisión implícita provisional = TER + comisión de gestión / 1,21 − 0,15 puntos porcentuales (depositaría); pendiente de confirmar la composición contractual de «Comisión Actual». No es una estimación de ingresos de la gestora.</p><div class="overview-scroll"><table><thead><tr><th><button type="button" data-level-sort="account" aria-label="Ordenar por Cuenta / cliente">Cuenta / cliente ${state.levelSort==='account'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="organization" aria-label="Ordenar por Entidad">Entidad ${state.levelSort==='organization'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="profile" aria-label="Ordenar por Perfil gestión">Perfil gestión ${state.levelSort==='profile'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="test" aria-label="Ordenar por Resultado test">Resultado test ${state.levelSort==='test'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="rv" aria-label="Ordenar por RV">RV ${state.levelSort==='rv'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="rf" aria-label="Ordenar por RF">RF ${state.levelSort==='rf'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="cash" aria-label="Ordenar por Cash">Cash ${state.levelSort==='cash'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="band" aria-label="Ordenar por Posición banda">Posición banda ${state.levelSort==='band'?(state.levelDescending?'▼':'▲'):''}</button></th><th>Rango RV / RF</th><th><button type="button" data-level-sort="eur" aria-label="Ordenar por EUR">EUR ${state.levelSort==='eur'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="usd" aria-label="Ordenar por USD">USD ${state.levelSort==='usd'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="other" aria-label="Ordenar por Otros">Otros ${state.levelSort==='other'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="duration" aria-label="Ordenar por Duración RF">Duración RF ${state.levelSort==='duration'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="ytm" aria-label="Ordenar por YTM RF">YTM RF ${state.levelSort==='ytm'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="ter" aria-label="Ordenar por TER">TER ${state.levelSort==='ter'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="management" aria-label="Ordenar por Comisión gestión">Comisión gestión ${state.levelSort==='management'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="implicit" aria-label="Ordenar por Comisión implícita*">Comisión implícita* ${state.levelSort==='implicit'?(state.levelDescending?'▼':'▲'):''}</button></th><th><button type="button" data-level-sort="limit" aria-label="Ordenar por Control RV">Control RV ${state.levelSort==='limit'?(state.levelDescending?'▼':'▲'):''}</button></th></tr></thead><tbody>${rows.map(({row,rf,exposure,known,ter,management,implicit})=>{const base=row.base,test=row.client?.qualitative?.find(([label])=>label==='Resultado test')?.[1];return `<tr><td><button class="overview-link" data-client="${esc(row.account)}">${esc(row.client?.code||row.account)}</button><br><small>${esc(row.client?.name||row.accountLabel||'Sin cruce')}</small></td><td>${esc(row.organization||'—')}</td><td>${esc(row.client?.profile||'—')}</td><td>${esc(test||'—')}</td>${cell(row.rvPct)}${cell(base>0?rf/base*100:NaN)}${cell(row.cashKnown&&base>0?row.cash/base*100:NaN)}<td>${bandVisual(row,true)}</td><td>${row.band?`${row.band[0]}–${row.band[1]}% RV / ${100-row.band[1]}–${100-row.band[0]}% RF*`:'—'}</td>${cell(base>0&&known>=base-.01?exposure.eur/base*100:NaN)}${cell(base>0&&known>=base-.01?exposure.usd/base*100:NaN)}${cell(base>0&&known>=base-.01?exposure.other/base*100:NaN)}<td class="num">${Number.isFinite(row.rf.duration)?row.rf.duration.toFixed(2):'—'}</td>${cell(row.rf.ytm)}${cell(ter)}${cell(management)}${cell(implicit)}<td>${badge(row.limit)}${row.limitReasons.length?`<br><small title="${esc(row.limitReasons.join('; '))}">${esc(row.limitReasons.join('; '))}</small>`:''}</td></tr>`;}).join('')||'<tr><td colspan="18">Carga posiciones para ver los niveles.</td></tr>'}</tbody></table></div><p class="overview-context">«Sin verificar» significa que falta un dato para acreditar el límite RV; el motivo concreto figura bajo el estado. * El rango RF es el complemento de la banda RV solo si la cartera se reparte exclusivamente entre RV y RF. Con efectivo u otros activos, no constituye un límite contractual de RF. Las cifras de divisa se ocultan si hay exposición sin clasificar.</p>`;
    }
    const reportCharts=['overviewAumChart','overviewTreemapChart','overviewAggregateAssetChart','overviewAggregateCurrencyChart','overviewNationalChart','overviewAssetTypeChart','overviewNationalHouseChart','overviewProductChart','overviewCategoryChart'];
    function reportTable(headers,rows,renderLast=esc){
        const weights={'Acción':2.1,'Cliente':1.45,'Cuenta':1.3,'Vencimiento':1.1,'Posición en banda':1.45};
        return `<table><colgroup>${headers.map(label=>`<col style="width:${(weights[label]||1)*10}%">`).join('')}</colgroup><thead><tr>${headers.map(label=>`<th>${esc(label)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map((value,index)=>`<td>${index===row.length-1?renderLast(value):esc(value)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${headers.length}">Sin incidencias en este bloque.</td></tr>`}</tbody></table>`;
    }
    function reportBand(row){
        if(!row.band||!Number.isFinite(row.bandPosition))return '—';
        const [low,high]=row.band,neutral=(low+high)/2,rv=Math.max(0,Math.min(100,row.rvPct));
        const canvas=document.createElement('canvas');canvas.width=216;canvas.height=42;
        const ctx=canvas.getContext('2d'),x=pct=>8+pct*2;
        ctx.fillStyle='#edf1f4';ctx.fillRect(8,15,200,12);
        ctx.fillStyle='#cbddea';ctx.fillRect(x(low),15,x(high)-x(low),12);
        ctx.strokeStyle='#a1b5c5';ctx.strokeRect(8,15,200,12);
        ctx.fillStyle='#4c5e6d';ctx.fillRect(x(neutral)-1,10,2,22);
        ctx.fillStyle='#205d88';ctx.fillRect(x(rv)-3,5,6,32);
        return `<img class="overview-pdf-band" src="${canvas.toDataURL()}" alt=""><br>${pct(row.bandPosition)}${row.limit==='sin verificar'?'*':''}`;
    }
    async function reportPieRows(pies){
        const rows=[];
        for(let i=0;i<pies.length;i+=2){
            const charts=await Promise.all(pies.slice(i,i+2).map(async url=>{
                const img=new Image();img.src=url;await img.decode();return img;
            }));
            const {width,height}=charts[0];
            const canvas=document.createElement('canvas');canvas.width=width*2;canvas.height=height;
            const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,height);
            charts.forEach((chart,index)=>ctx.drawImage(chart,charts.length===1?width/2:index*width,0));
            rows.push(`<figure><img src="${canvas.toDataURL()}" alt="Gráficas de distribución"></figure>`);
        }
        return rows;
    }
    function reportHouseReview(row,aligned){
        if(!(row.base>0))return {status:'Pendiente',action:'Revisar el valor de las posiciones y saldos'};
        const lower=100*row.house/row.base,upper=100*(row.house+row.houseUnreviewed)/row.base;
        if(!row.cashKnown||!aligned||row.missingAmount)return {status:lower>75?'Posible exceso':'Pendiente',action:'Conciliar efectivo, fechas y contravalores'};
        if(lower>75)return {status:'Supera 75 %',action:'Revisar concentración en fondos SLAM'};
        if(upper>75)return {status:'Pendiente',action:'Validar los fondos de la casa pendientes de clasificar'};
        return null;
    }
    function reportReview({accounts},aligned){
        const name=row=>row.client?.name||row.accountLabel||'Sin cruce';
        const rv=accounts.filter(row=>row.limit!=='dentro').map(row=>{
            const action=OverviewCore.rvAction(row);
            return [name(row),row.account,row.band?`${row.band[0]}–${row.band[1]} %`:'—',pct(row.rvPct),row.limit,
                action?`${action.direction} ${money(action.amount)} · objetivo ${pct(action.target)}`:`Verificar ${row.limitReasons.join(', ')||'datos de la cuenta'}`];
        });
        const house=accounts.flatMap(row=>{
            const review=reportHouseReview(row,aligned);
            return review?[[name(row),row.account,pct(row.base>0?row.house/row.base*100:NaN),review.status,review.action]]:[];
        });
        const priorities={'caducado':0,'próximo':1,'sin documento':2,'sin fecha':3};
        const notices=validityItems({accounts}).filter(item=>item.status!=='vigente').sort((a,b)=>(priorities[a.status]??4)-(priorities[b.status]??4)||(+a.expiry||Infinity)-(+b.expiry||Infinity));
        const count=group=>notices.filter(item=>item.group===group).length;
        const renewals=notices.map(({row,kind,status,expiry})=>[name(row),row.account,kind,date(expiry),status,
            status==='caducado'?'Renovar vencido':status==='próximo'?'Programar renovación':status==='sin documento'?'Solicitar documento':'Confirmar fecha']);
        return `<h2>2. Atención prioritaria</h2><h3>Límites de renta variable · ${rv.length}</h3>
        ${reportTable(['Cliente','Cuenta','Banda RV','RV actual','Estado','Acción'],rv)}
        <h3>Fondos SLAM · límite del 75 % · ${house.length}</h3>
        <p>La columna SLAM muestra el peso de los fondos ya identificados sobre el AUM integrado conocido.</p>
        ${reportTable(['Cliente','Cuenta','SLAM identificado','Estado','Acción'],house)}
        <h3>Vigencias y renovaciones · ${renewals.length}</h3><p>DNI y documentos ${count('dni')} · KYC ${count('kyc')} · Test de idoneidad ${count('idoneidad')} · Test ESG ${count('esg')}. Próximo: 30 días o menos.</p>
        ${reportTable(['Cliente','Cuenta','Control','Vencimiento','Estado','Acción'],renewals)}`;
    }
    async function summaryReport(button,root){
        if(PortfolioLoading.active)return;
        const status=root.querySelector('#overview-report-status'),snapshot=data();
        snapshot.accounts.sort((a,b)=>b.base-a.base);
        if(!snapshot.accounts.length){status.textContent='Carga las posiciones para generar el informe.';return;}
        const positionDate=date(state.positionsDate),balanceDate=date(state.balanceDate);
        const aligned=!state.balances.length||Boolean(state.positionsDate&&state.balanceDate&&inputDate(state.positionsDate)===inputDate(state.balanceDate));
        const includeCash=state.includeCash;
        button.disabled=true;status.textContent='';
        try{
            const success=await PortfolioLoading.run(async()=>{
                await PortfolioLoading.phase(10,'Preparando las métricas y las gráficas…');
                const charts=document.createElement('div');
                charts.style.cssText='position:fixed;left:-12000px;top:0;width:900px;pointer-events:none';
                reportCharts.forEach(id=>{const el=document.createElement('div');el.id='pdf-'+id;charts.append(el);});
                document.body.append(charts);
                const images=[],pies=[];
                try{
                    if(window.Plotly){
                        await draw(snapshot,{exportCharts:true,includeCash});
                        for(const target of charts.children)if(target.data?.some(trace=>trace.values?.length||trace.x?.length)){
                            const title=target.layout?.title?.text||'';
                            const pie=target.data.some(trace=>trace.type==='pie');
                            const url=await Plotly.toImage(target,{format:'png',width:pie?480:900,height:target.layout?.height||360,scale:1.5});
                            if(pie)pies.push(url);
                            else images.push(`<figure><img src="${url}" alt="${esc(title)}"></figure>`);
                        }
                    }
                }finally{
                    for(const target of charts.children)if(target.data)Plotly.purge(target);
                    charts.remove();
                }
                images.splice(2,0,...await reportPieRows(pies));
                const {accounts}=snapshot,econ=economics(snapshot),invested=accounts.reduce((sum,row)=>sum+row.invested,0),cash=accounts.reduce((sum,row)=>sum+(row.cashKnown?row.cash:0),0);
                const total=econ.integrated,missing=accounts.filter(row=>!row.cashKnown).length,unmatched=accounts.filter(row=>!row.client).length;
                const metrics=[['AUM integrado conocido',money(total)],['Invertido',money(invested)],['Efectivo conocido',money(cash)],['Fondos SLAM',pct(total>0?econ.houseAum/total*100:NaN)]];
                const weights=accounts.map(row=>[row.client?.name||row.accountLabel||'Sin cruce',row.account,row.organization||'Pendiente',money(row.invested),row.cashKnown?money(row.cash):'Pendiente',money(row.base),pct(total>0?row.base/total*100:NaN),pct(row.base>0?row.house/row.base*100:NaN),pct(commissionRate(row)*100),row]);
                const html=`<!doctype html><html lang="es"><head><meta charset="utf-8"></head><body><main class="report overview-management-report"><div class="cover"><p>Santalucía Gestión Patrimonial · uso interno</p><h1>Informe de gestión patrimonial</h1><p>Cuentas incluidas ${accounts.length} · posiciones ${positionDate} · saldos ${balanceDate}</p></div>
                <h2>1. Resumen ejecutivo</h2><div class="summary">${metrics.map(([label,value])=>`<div><span>${label}</span><strong>${value}</strong></div>`).join('')}</div>
                <p>AUM integrado conocido = invertido + efectivo confirmado. ${missing} clientes o cuentas con efectivo pendiente. ${unmatched} sin cruce con Control DNI.${!aligned?' Las fechas de posiciones y saldos están pendientes de conciliación.':''}</p>
                <p>Fondos SLAM identificados ${money(econ.houseAum)} · validación de fondos de la casa pendiente sobre ${money(econ.unreviewed)}.</p>
                ${reportReview(snapshot,aligned)}
                <h2>3. AUM y pesos por cliente</h2><p>El peso se calcula sobre el AUM integrado conocido. En la banda de RV, 0% marca el mínimo y 100% el máximo. * Posición orientativa pendiente de verificación.</p>
                ${reportTable(['Cliente','Cuenta','Entidad','Invertido','Efectivo','AUM conocido','Peso AUM','SLAM','Comisión de gestión','Posición en banda'],weights,reportBand)}
                <h2>4. Distribución y concentración</h2><p>${includeCash?'Las gráficas de composición y divisa incluyen el efectivo confirmado.':'Las gráficas de composición y divisa se muestran sobre el invertido.'}</p>${images.join('')||'<p>Sin datos para representar gráficas.</p>'}
                </main></body></html>`;
                return ReportDesign.downloadPdf(html,`Informe_panel_${inputDate(new Date())}.pdf`);
            },{title:'Generando informe del Panel',done:value=>value?'Informe preparado':'Informe no generado'});
            status.textContent=success?'Informe PDF descargado.':'No se ha podido generar el PDF.';
        }catch(error){status.textContent=error.message;}finally{button.disabled=false;}
    }
    function summary(result){
        const matched=result.accounts.length-result.noControl;
        const expired=result.accounts.filter(row=>row.documents.some(doc=>doc.status==='caducado')||[row.kyc,row.suitability,row.esg].includes('caducado')).length;
        const possible=result.accounts.filter(row=>row.limit==='sin verificar'&&row.band&&Number.isFinite(row.rvPct)&&row.rvPct>row.band[1]);
        const econ=economics(result),cashTotal=result.accounts.filter(row=>row.cashKnown).reduce((sum,row)=>sum+row.cash,0);
        const terComplete=econ.houseAum>0&&econ.houseTerBase>=econ.houseAum;
        const metrics=[['AUM invertido',money(result.invested)],['Efectivo conocido',money(cashTotal)],['Posición integrada conocida',money(econ.integrated)],['Activos distintos',result.funds.length],['Posiciones cliente-ISIN',result.accounts.reduce((sum,row)=>sum+row.positions.length,0)],['AUM fondos Santalucía',money(econ.houseAum)],['Comisión gestión ponderada',pct(econ.weightedFee)],['Gestión anual estimada',econ.missingFees?'Pendiente':money(econ.management)],['TER medio fondos casa',pct(econ.houseTer)],['Coste TER anual indicativo',terComplete?money(econ.houseTerCost):'Pendiente'],['Gestión + TER bruto*',econ.missingFees||econ.unreviewed||!terComplete?'Pendiente':money(econ.management+econ.houseTerCost)],['Cuentas conciliadas',`${matched}/${result.accounts.length}`],['Excesos verificados',result.breaches.filter(row=>row.limit==='excede máximo').length],['Posibles excesos',possible.length],['Vigencias caducadas',expired],['Sin clasificar',money(result.unclassified)]];
        const notices=[];
        if(result.noControl)notices.push(`${result.noControl} cuentas sin cruce único con el control de clientes.`);
        if(result.unknownCategories.length)notices.push(`${result.unknownCategories.length} activos sin categorización RV/RF válida.`);
        if(result.invalidAmounts)notices.push(`${result.invalidAmounts} posiciones sin contravalor EUR válido.`);
        const missingCash=result.accounts.filter(row=>!row.cashKnown).length;
        if(missingCash)notices.push(`${missingCash} cuentas sin efectivo confirmado: límites de RV pendientes.`);
        if(possible.length)notices.push(`${possible.length} cuentas superan provisionalmente el máximo de RV sobre posiciones invertidas; no son infracciones confirmadas.`);
        if(result.currencyExposure.unknown)notices.push(`${money(result.currencyExposure.unknown)} sin desglose de divisa look-through válido.`);
        if(result.cashUnresolved.length)notices.push(`${result.cashUnresolved.length} saldos en divisa sin cambio EUR válido; esas cuentas no incluyen efectivo en el control.`);
        if(state.balances.length&&result.balanceMatch.unmatchedPositions.length)notices.push(`${result.balanceMatch.unmatchedPositions.length} cuentas de posiciones sin cruce único con saldos; revisa Parametrización.`);
        if(state.balances.length&&(!state.positionsDate||!state.balanceDate||state.positionsDate.toDateString()!==state.balanceDate.toDateString()))notices.push('Fechas de posiciones y saldos distintas o no identificables: límites provisionales.');
        if(econ.missingFees)notices.push(`${econ.missingFees} cuentas sin comisión de gestión: el ingreso global no se estima.`);
        if(econ.unreviewed)notices.push(`${money(econ.unreviewed)} en activos pendientes de validar como fondos de la casa.`);
        const alerts=result.accounts.filter(row=>row.limit!=='dentro').sort((a,b)=>(b.limit==='excede máximo')-(a.limit==='excede máximo')||(b.bandPosition>100)-(a.bandPosition>100)||b.invested-a.invested);
        const house=result.funds.filter(fund=>houseInfo(fund).house!==false);
        return `<div class="overview-report-controls"><button type="button" data-overview-report>Descargar informe PDF</button><span id="overview-report-status" role="status"></span></div><div class="overview-metrics">${metrics.map(([label,value])=>`<div><span>${label}</span><strong>${value}</strong></div>`).join('')}</div><p class="overview-context">Comisión de gestión ponderada por posición integrada cubierta: ${money(econ.feeBase)} de ${money(econ.integrated)}. *Gestión + TER bruto suma dos importes de coste y puede duplicar componentes; no equivale a ingresos propios. El ingreso atribuible al TER requiere margen o retrocesión contractual. Importes anuales indicativos y sin impuestos.</p><p class="overview-warning">${notices.length?notices.map(esc).join(' '):'Importes y coberturas conciliados con los datos cargados.'}</p><div class="overview-chart-grid"><div id="overviewAumChart"></div><div id="overviewTreemapChart"></div></div><div class="overview-chart-grid overview-chart-grid-small"><div id="overviewAggregateAssetChart"></div><div id="overviewAggregateCurrencyChart"></div></div><div class="overview-chart-grid overview-chart-grid-small"><div id="overviewNationalChart"></div><div id="overviewAssetTypeChart"></div><div id="overviewNationalHouseChart"></div><div id="overviewProductChart"></div></div><div id="overviewCategoryChart" class="overview-chart-wide"></div><h3>Fondos de la casa · revisión</h3><p class="overview-context">Identificación por nombre o validación manual; comprueba los casos pendientes. Los cambios se guardan al descargar Categorización.</p><div class="overview-scroll overview-review"><table><thead><tr><th>ISIN</th><th>Instrumento</th><th>Tipo de activo</th><th>AUM</th><th>Fondo casa</th></tr></thead><tbody>${house.map(fund=>{const item=houseInfo(fund);return `<tr><td>${esc(fund.isin)}</td><td>${esc(fund.name)}</td><td>${esc(fund.classification?.assetType||fund.assetType||'—')}</td><td class="num">${money(fund.amount)}</td><td><select data-house="${esc(fund.isin)}"><option value="" ${item.house===null?'selected':''}>Revisar</option><option value="yes" ${item.house===true?'selected':''}>Sí</option><option value="no" ${item.house===false?'selected':''}>No</option></select></td></tr>`;}).join('')||'<tr><td colspan="5">Sin fondos identificados.</td></tr>'}</tbody></table></div><h3>Atención prioritaria</h3>${limitTable(alerts.slice(0,15))}`;
    }
    let parameterFocus=null;
    const unclassifiedPosition=position=>!position.classification?.generic||!['RV','RF','Otros'].includes(position.classification.type);
    function verificationActions(row){
        if(!row.limitReasons.length)return '';
        const button=(kind,label)=>`<button type="button" class="overview-link" data-fix-kind="${kind}" data-fix-account="${esc(row.account)}">${label}</button>`;
        return [
            row.unclassified>0?button('classification','Clasificar activos'):'',
            !row.cashKnown?button('cash','Corregir efectivo'):'',
            row.limitReasons.includes('fechas de posiciones y saldos sin conciliar')?button('dates','Revisar fechas'):'',
        ].filter(Boolean).join('<br>');
    }
    function openVerification(action,root){
        const {fixKind:kind,fixAccount:account,fixIsin:isin}=action.dataset;
        if(kind==='dates'){
            switchSection('carga');
            const input=document.querySelector(action.dataset.fixAccount?'[data-valuation-date="positions"]':'[data-fx]')||document.querySelector('[data-valuation-date="positions"]');
            input?.scrollIntoView({block:'center'});input?.focus({preventScroll:true});
            return;
        }
        parameterFocus={kind,account,isin};state.tab='parameters';render();
        const target=root.querySelector('[data-parameter-focus]')||root.querySelector('.overview-parameter-section');
        target?.scrollIntoView({block:'center'});
        target?.querySelector('select,input,button')?.focus({preventScroll:true});
    }
    function positionSimulator(row){
        if(row.missingAmount||row.unclassified>0||!(row.invested>0))return '<section class="overview-rv-simulator"><h4>Simulador de traspaso entre RV y RF</h4><p>Completa la clasificación y los contravalores de las posiciones para calcular el traspaso.</p></section>';
        const amounts=Object.fromEntries(['RV','RF'].map(type=>[type,row.positions.reduce((total,item)=>total+(item.classification?.type===type?item.amount:0),0)]));
        const current=amounts.RV/row.invested*100;
        return `<section class="overview-rv-simulator" data-rv-simulator data-rv="${amounts.RV}" data-rf="${amounts.RF}" data-invested="${row.invested}"><h4>Simulador de traspaso entre RV y RF</h4><div><span>RV actual sobre posiciones <strong>${pct(current)}</strong></span><label>RV deseada (%) <input type="number" min="0" max="100" step="any" data-rv-target value="${current.toFixed(2)}"></label><output data-rv-result role="status">Situación actual</output></div><p class="overview-context">Base: ${money(row.invested)} en posiciones. El efectivo y las posiciones clasificadas como Otros quedan fuera del traspaso. El cálculo mantiene constante el valor invertido.</p></section>`;
    }
    function updatePositionSimulator(input){
        const simulator=input.closest('[data-rv-simulator]'),output=simulator.querySelector('[data-rv-result]');
        const {rv,rf,invested}=Object.fromEntries(Object.entries(simulator.dataset).map(([key,value])=>[key,Number(value)]));
        const target=input.valueAsNumber;
        if(!Number.isFinite(target)||target<0||target>100){output.textContent='Introduce un objetivo entre 0 % y 100 %.';return;}
        const amount=target/100*invested-rv;
        const euro=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',minimumFractionDigits:2});
        if(Math.abs(amount)<.005){output.textContent='Sin traspaso';return;}
        if(amount>rf+.005){output.textContent=`RF insuficiente. Máximo alcanzable: ${pct((rv+rf)/invested*100)} de RV.`;return;}
        output.textContent=`${amount>0?'De RF a RV':'De RV a RF'} · ${euro.format(Math.abs(amount))}`;
    }
    function rvActionCell(row){
        const action=OverviewCore.rvAction(row);
        if(!action)return verificationActions(row)||'<span title="Faltan datos para cuantificar un traspaso">Pendiente de verificar</span>';
        if(action.amount===0)return 'Sin cambio';
        const amount=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',minimumFractionDigits:2,maximumFractionDigits:2}).format(action.amount);
        return `<strong>${esc(action.direction)} ${amount}</strong><br><small>Objetivo RV ${pct(action.target)}</small>`;
    }
    function limitTable(rows){
        return `<div class="overview-scroll"><table><thead><tr><th>Cuenta</th><th>Cliente</th><th>Entidad / perfil</th><th>RV</th><th>Banda</th><th>Posición en banda</th><th>Estado</th><th>Motivo pendiente</th><th>Acción</th></tr></thead><tbody>${rows.map(row=>`<tr><td><button class="overview-link" data-client="${esc(row.account)}">${esc(row.account)}</button></td><td>${esc(row.client?.name||'Sin cruce')}</td><td>${esc(row.organization||'—')} · ${esc(row.client?.profile||'—')}</td><td class="num">${pct(row.rvPct)}${!row.cashKnown?'<br><small>sobre invertido</small>':''}</td><td class="num">${row.band?`${row.band[0]}–${row.band[1]}%`:'—'}</td><td class="num">${Number.isFinite(row.bandPosition)?`${pct(row.bandPosition)}${row.limit==='sin verificar'?'*':''}`:'—'}</td><td>${badge(row.limit)}</td><td>${esc(row.limitReasons.join('; ')||'—')}</td><td class="num">${rvActionCell(row)}</td></tr>`).join('')||'<tr><td colspan="9">Sin cuentas para mostrar.</td></tr>'}</tbody></table></div><p class="overview-context">* Posición orientativa mientras falte efectivo, clasificación completa o fechas conciliadas. Sin efectivo se divide por capital invertido; no acredita el cumplimiento. Para incumplimientos verificados, el importe asume un traspaso entre RV y no RV sin alterar el valor total. El objetivo queda a 2 puntos porcentuales del límite infringido (o en el punto medio si la banda es más estrecha). Verifica valoración y costes antes de operar. El campo «EFECTIVO INVERSIS» del control recibido contiene IBAN, no saldo.</p>`;
    }
    function rfComparison(row){
        const completeModel=row.model?.rows?.every(item=>Array.isArray(item.currentPositions)&&Array.isArray(item.proposedPositions)),model=completeModel?GdcModel.rfProfile(row.model):null,items=[['Cliente',row.rf],['Benchmark',model?.benchmark],['Cartera modelo',model?.portfolio]];
        return `<h4>Renta fija · YTM y duración modificada</h4><div class="overview-scroll"><table><thead><tr><th>Referencia</th><th>YTM media ponderada</th><th>Duración (años)</th><th>Cobertura RF</th><th>Δ YTM vs cliente</th><th>Δ duración vs cliente</th></tr></thead><tbody>${items.map(([label,item])=>`<tr><td>${label}</td><td class="num">${pct(item?.ytm)}</td><td class="num">${Number.isFinite(item?.duration)?item.duration.toFixed(2):'—'}</td><td class="num">${pct((item?.coverage??NaN)*100)}</td><td class="num">${Number.isFinite(item?.ytm)&&Number.isFinite(row.rf.ytm)?`${(row.rf.ytm-item.ytm).toFixed(2)} pp`:'—'}</td><td class="num">${Number.isFinite(item?.duration)&&Number.isFinite(row.rf.duration)?`${(row.rf.duration-item.duration).toFixed(2)} años`:'—'}</td></tr>`).join('')}</tbody></table></div><p class="overview-context">Medias ponderadas dentro de la manga RF. Solo se muestran con cobertura completa; el benchmark y el modelo usan los datos de GDC/GICI. La media de YTM no es la TIR de los flujos de la cartera ni rentabilidad garantizada; la duración aproxima sensibilidad lineal a tipos.</p>`;
    }
    function clientPositions(row){
        const order={RF:0,RV:1,Otros:2},sorted=[...row.positions].sort((a,b)=>(order[a.classification?.type]??3)-(order[b.classification?.type]??3)||b.amount-a.amount),max=Math.max(0,...sorted.map(item=>item.amount||0));
        const groups=new Map();for(const item of sorted){const type=item.classification?.type||'Sin clasificar';if(!groups.has(type))groups.set(type,[]);groups.get(type).push(item);}
        const base=state.includeCash&&row.cashKnown?row.base:row.invested;
        return `<h4>Posiciones por tipo de activo</h4><div class="overview-scroll"><table data-bloomberg-table><thead><tr><th>Tipo activo / ISIN</th><th>Instrumento</th><th>Categoría</th><th>Contravalor EUR</th><th>Peso ${state.includeCash?'integrado':'invertido'}</th><th>Divisa</th></tr></thead><tbody>${[...groups].map(([type,items])=>`<tr class="overview-group"><th colspan="3">${esc({RF:'RENTA FIJA',RV:'RENTA VARIABLE',Otros:'OTROS'}[type]||type)}</th><th class="num">${money(items.reduce((sum,item)=>sum+item.amount,0))}</th><th class="num">${pct(base?items.reduce((sum,item)=>sum+item.amount,0)/base*100:NaN)}</th><th></th></tr>${items.map(pos=>{const weight=base>0?pos.amount/base*100:NaN,heat=max>0?Math.min(100,pos.amount/max*100):0;return `<tr><td>${esc(pos.isin)}</td><td>${esc(pos.name)}</td><td>${esc(pos.classification?.generic||'Pendiente')}${unclassifiedPosition(pos)?`<br><button type="button" class="overview-link" data-fix-kind="classification" data-fix-account="${esc(row.account)}" data-fix-isin="${esc(pos.isin)}" aria-label="Clasificar ${esc(pos.isin)}">Clasificar</button>`:''}</td><td class="num overview-value-bar" style="--heat:${heat.toFixed(1)}%">${money(pos.amount)}</td><td class="num overview-value-bar" style="--heat:${Number.isFinite(weight)?Math.min(100,weight):0}%">${pct(weight)}</td><td>${esc(pos.classification?.currency||'—')}</td></tr>`;}).join('')}`).join('')}${state.includeCash&&row.cashKnown?`<tr class="overview-group"><th colspan="3">EFECTIVO</th><th class="num">${money(row.cash)}</th><th class="num">${pct(base?row.cash/base*100:NaN)}</th><th>EUR equivalente</th></tr>`:''}<tr class="overview-total"><th colspan="3">Total ${state.includeCash&&row.cashKnown?'integrado':'invertido'}</th><th class="num">${money(base)}</th><th class="num">${pct(base>0?100:NaN)}</th><th></th></tr></tbody></table></div>`;
    }
    function clientContext(row){
        const client=row.client;if(!client)return '';
        const today=new Date(),birth=client.birthday,contract=client.contractDate;
        const next=birth?new Date(today.getFullYear(),birth.getMonth(),birth.getDate()):null;
        if(next&&calendarDays(today,next)<0)next.setFullYear(next.getFullYear()+1);
        const age=birth?today.getFullYear()-birth.getFullYear()-(today.getMonth()<birth.getMonth()||today.getMonth()===birth.getMonth()&&today.getDate()<birth.getDate()?1:0):null;
        const tenure=contract&&calendarDays(contract,today)>=0?`${Math.floor((today.getFullYear()-contract.getFullYear())*12+today.getMonth()-contract.getMonth()-(today.getDate()<contract.getDate()?1:0))} meses`:null;
        const linked=OverviewCore.matchBalanceAccounts(state.positions,state.balances,state.balanceLinks,state.clients).links,accounts=new Set(row.accountNumbers||[OverviewCore.id(row.account)]);
        const cash=[...new Set(state.balances.filter(item=>accounts.has(linked[OverviewCore.id(item.account)])).map(item=>item.account))];
        const value=[...accounts].map(account=>state.positions.find(item=>OverviewCore.id(item.account)===account)?.account||account);
        return `<div class="overview-client-qual"><h4>Contrato, cuentas e intervinientes</h4><dl><div><dt>Nacimiento y edad</dt><dd>${date(birth)}${age!==null?` · ${age} años`:''}${next?` · cumpleaños en ${calendarDays(today,next)} días`:''}</dd></div><div><dt>Contrato GDC</dt><dd>${date(contract)}${tenure?` · ${esc(tenure)} con nosotros`:''}</dd></div><div><dt>Cuentas de valores</dt><dd>${value.map(esc).join(' · ')||'Pendiente'}</dd></div><div><dt>Cuentas de efectivo conciliadas</dt><dd>${cash.map(esc).join(' · ')||'Pendiente'}</dd></div></dl><h4>Intervinientes</h4><div class="overview-scroll"><table><thead><tr><th>Rol</th><th>Nombre</th><th>Vencimiento documento</th><th>Estado</th></tr></thead><tbody>${row.documents.map(item=>`<tr><td>${esc(item.role)}</td><td>${esc(item.name||'—')}</td><td>${date(item.expiry)}</td><td>${badge(item.status)}</td></tr>`).join('')}</tbody></table></div></div>`;
    }
    function clientCashDetail(row){
        const accounts=new Set(row.accountNumbers||[OverviewCore.id(row.account)]);
        const valueRows=[...accounts].map(account=>{
            const positions=state.positions.filter(item=>OverviewCore.id(item.account)===account);
            const aum=positions.reduce((sum,item)=>sum+(Number.isFinite(item.amount)?item.amount:0),0);
            return `<tr><td>${esc(positions[0]?.account||account)}</td><td>${esc(positions[0]?.accountLabel||row.client?.name||'—')}</td><td class="num">${money(aum)}</td><td class="num">${positions.length}</td></tr>`;
        }).join('');
        const values=`<h4>Cuentas de valores conciliadas</h4><div class="overview-scroll"><table><thead><tr><th>Cuenta de valores</th><th>Titular</th><th>AUM invertido</th><th>Posiciones</th></tr></thead><tbody>${valueRows}</tbody></table></div>`;
        if(!state.balances.length)return values;
        const links=OverviewCore.matchBalanceAccounts(state.positions,state.balances,state.balanceLinks,state.clients).links;
        const balances=state.balances.filter(item=>accounts.has(links[OverviewCore.id(item.account)]));
        if(!balances.length)return values+'<p class="overview-context">No hay cuentas de efectivo conciliadas para este cliente.</p>';
        const rows=balances.map(item=>{
            const rate=item.currency==='EUR'?1:state.fxRates[item.currency];
            const eur=Number.isFinite(rate)&&rate>0?item.amount/rate:NaN;
            return `<tr><td>${esc(item.account)}</td><td>${esc(item.subaccount)}</td><td>${esc(item.description||'—')}</td><td>${esc(item.currency)}</td><td class="num">${new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2}).format(item.amount)} ${esc(item.currency)}</td><td class="num">${Number.isFinite(eur)?new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',minimumFractionDigits:2,maximumFractionDigits:2}).format(eur):'Tipo pendiente'}</td></tr>`;
        }).join('');
        return values+`<h4>Cuentas de efectivo conciliadas · detalle por divisa</h4><div class="overview-scroll"><table><thead><tr><th>Cuenta efectivo</th><th>Subcuenta</th><th>Titular</th><th>Divisa</th><th>Saldo local</th><th>Contravalor EUR</th></tr></thead><tbody>${rows}</tbody></table></div><p class="overview-context">El contravalor usa el tipo EUR/divisa de Parametrización; los tipos pendientes no se incluyen en el total confirmado.</p>`;
    }
    function comparison(row){
if(!row.model)return '<p class="overview-warning">Sin modelo GDC/GICI del perfil de gestión indicado en Control DNI. Comprueba la entidad, el perfil y la carga del comité mensual; no se estima la comparación.</p>';
        const base=state.includeCash&&row.cashKnown?row.base:row.invested;
        const actual=new Map();
        for(const [name,amount] of row.benchmarkAllocations)actual.set(OverviewCore.key(name),(actual.get(OverviewCore.key(name))||0)+(base>0?amount/base*100:0));
        if(state.includeCash&&row.cashKnown&&row.cash>0)actual.set('efectivo',(actual.get('efectivo')||0)+row.cash/base*100);
        const categories=[...new Set([...row.model.rows.map(item=>item.generic),...row.benchmarkAllocations.keys(),...(state.includeCash&&row.cashKnown&&row.cash>0?['Efectivo']:[])])];
        const modelRows=categories.map(name=>row.model.rows.find(item=>OverviewCore.key(item.generic)===OverviewCore.key(name)));
        const missing=row.positions.filter(item=>!item.classification?.benchCategory&&item.amount>0).reduce((sum,item)=>sum+item.amount,0);
        return `<p class="overview-context">Modelo vivo ${esc(row.organization)} · ${esc(row.model.name)} · perfil de gestión ${esc(row.client?.profile||'pendiente')} (Control DNI). Pesos actuales del comité GDC/GICI, no del Excel de posiciones. El cliente se agrupa por «TIPO ACTIVO VS BENCH»; «TIPO ACTIVO +» se reserva para el desglose de cartera.</p>${missing?`<p class="overview-warning">${money(missing)} sin mapeo frente al benchmark. Las diferencias por categoría son parciales.</p>`:''}<div class="overview-chart-grid"><div id="overviewCompareChart"></div><div id="overviewDeviationChart"></div></div><div class="overview-scroll"><table><thead><tr><th>Categoría</th><th>Cliente</th><th>Benchmark</th><th>Modelo</th><th>Vs benchmark</th><th>Vs modelo</th></tr></thead><tbody>${categories.map((name,i)=>{const current=actual.get(OverviewCore.key(name))||0,benchmark=modelRows[i]?.weight,model=modelRows[i]?.portfolioWeight;return `<tr><td>${esc(name)}</td><td class="num">${pct(current)}</td><td class="num">${pct(benchmark)}</td><td class="num">${pct(model)}</td><td class="num">${Number.isFinite(benchmark)?`${(current-benchmark)>=0?'+':''}${(current-benchmark).toFixed(2)} pp`:'—'}</td><td class="num">${Number.isFinite(model)?`${(current-model)>=0?'+':''}${(current-model).toFixed(2)} pp`:'—'}</td></tr>`;}).join('')}</tbody></table></div>`;
    }
    function bandVisual(row,compact=false){
        if(!row?.band)return '<span class="overview-context">Banda pendiente</span>';
        const [low,high]=row.band,neutral=(low+high)/2,rv=row.rvPct;
        const bar=`<div class="overview-band-track" role="img" aria-label="RV ${esc(pct(rv))}, banda ${low} a ${high}%, neutral ${neutral}%"><span class="overview-band-allowed" style="left:${low}%;width:${high-low}%"></span><i class="overview-band-neutral" style="left:${neutral}%"></i>${Number.isFinite(rv)?`<i class="overview-band-current" style="left:${Math.max(0,Math.min(100,rv))}%"></i>`:''}</div>`;
        if(compact)return `<div class="overview-band-mini">${bar}<small>${pct(row.bandPosition)} en banda</small></div>`;
        return `<section class="overview-band-visual"><div><h4>Posición en la banda de riesgo</h4>${badge(row.limit)}</div><dl><div><dt>RV actual</dt><dd>${pct(rv)}</dd></div><div><dt>Banda permitida</dt><dd>${low}–${high}%</dd></div><div><dt>Punto neutral</dt><dd>${pct(neutral)}</dd></div><div><dt>Posición dentro de banda</dt><dd>${pct(row.bandPosition)}</dd></div></dl>${bar}<div class="overview-band-labels" aria-hidden="true">${[[low,'Mín.','min'],[high,'Máx.','max'],[neutral,'Neutral','neutral'],[rv,'Actual','actual']].filter(([value])=>Number.isFinite(value)).map(([value,label,kind])=>{const left=Math.max(0,Math.min(100,value));return `<span class="${kind} ${left>82?'edge-right':left<18?'edge-left':''}" style="left:${left}%">${label} ${pct(value)}</span>`;}).join('')}</div><div class="overview-band-legend"><span>0% RV</span><span>100% RV</span></div><p class="overview-context">La banda coloreada es el rango permitido. 0% de posición en banda corresponde al mínimo y 100% al máximo; fuera del rango puede ser negativa o superior a 100%. ${row.limitReasons.length?esc(row.limitReasons.join('; ')):''}</p></section>`;
    }
    function clients(result){
        const rows=result.accounts;
        const selected=rows.find(row=>row.account===state.selected)||rows[0];if(selected)state.selected=selected.account;
        return `<details class="overview-client-picker"><summary><span><small>Cuenta / cliente</small><strong>${esc(selected?.client?.name||selected?.account||'Selecciona una cuenta')}</strong><span>${esc(selected?.account||'')} · ${rows.length} cuentas disponibles</span></span><span aria-hidden="true">⌄</span></summary><div class="overview-picker-menu"><label>Buscar cuenta o cliente<input type="search" data-client-search placeholder="Nombre o número de cuenta" autocomplete="off"></label><div class="overview-picker-options">${rows.map(row=>`<button type="button" data-client="${esc(row.account)}" data-search-text="${esc(OverviewCore.id(row.account+' '+(row.client?.name||row.accountLabel||'')))}" aria-pressed="${row.account===state.selected}"><span><strong>${esc(row.client?.name||row.accountLabel||'Sin cruce')}</strong><small>${esc(row.account)} · ${esc(row.client?.profile||'Perfil pendiente')}</small></span><span>${money(row.base)}</span></button>`).join('')}</div><p data-client-empty hidden>Sin cuentas coincidentes.</p></div></details><div class="overview-layout overview-client-layout"><div class="overview-detail">${selected?`<h3>${esc(selected.client?.name||selected.account)}</h3><button type="button" class="overview-link" data-open-planning="${esc(selected.account)}">Abrir planificación financiera</button><p>${esc(selected.account)} · ${esc(selected.organization||'Entidad pendiente')} · ${esc(selected.client?.profile||'Perfil pendiente')}</p><div class="overview-metrics compact"><div><span>Posiciones</span><strong>${money(selected.invested)}</strong></div><div><span>Efectivo confirmado</span><strong>${selected.cashKnown?money(selected.cash):'Pendiente'}</strong></div><div><span>RV${selected.cashKnown?'':' estimada'}</span><strong>${pct(selected.rvPct)}</strong></div><div><span>Cobertura clasificación</span><strong>${pct(selected.coverage*100)}</strong></div></div>${selected.limitReasons.length?`<p class="overview-warning">Límite RV ${esc(selected.limit)}: ${esc(selected.limitReasons.join('; '))}. <span class="overview-verification-actions">${verificationActions(selected)}</span></p>`:''}${Number.isFinite(selected.client?.reportedAum)?`<p class="overview-context">AUM del control: ${money(selected.client.reportedAum)} · diferencia frente a posiciones + efectivo: ${money(selected.client.reportedAum-selected.base)}. Comprueba fecha y perímetro antes de conciliar.</p>`:''}${bandVisual(selected)}${positionSimulator(selected)}<div class="overview-chart-grid overview-chart-grid-small overview-client-charts"><div id="overviewAssetDonut"></div><div id="overviewCurrencyDonut"></div><div id="overviewGenericDonut"></div><div class="overview-house-card"><div id="overviewHouseDonut"></div><div data-house-threshold></div></div></div>${comparison(selected)}${rfComparison(selected)}${clientPositions(selected)}`:'Selecciona una cuenta.'}</div></div>`;
    }
    function filteredFunds(result,search=state.search){
        return result.funds.filter(row=>(!search||OverviewCore.id(`${row.isin} ${row.name}`).includes(OverviewCore.id(search)))&&(state.fundType==='all'||(row.classification?.type||'Pendiente')===state.fundType)&&(state.fundProduct==='all'||(row.classification?.productType||row.productType||'Pendiente')===state.fundProduct)&&(state.fundCategory==='all'||(row.classification?.generic||'Pendiente')===state.fundCategory)).sort((a,b)=>state.fundSort==='accounts'?b.accounts.size-a.accounts.size||b.amount-a.amount:b.amount-a.amount||b.accounts.size-a.accounts.size);
    }
    const fundTableHeaders=['ISIN','Fondo / activo','Categoría','Tipo','Producto','AUM en posiciones','Cuentas'];
    function fundTableRow(fund){
        return [fund.isin,fund.name,fund.classification?.generic||'Pendiente',fund.classification?.type||'Pendiente',fund.classification?.productType||fund.productType||'—',fund.amount,fund.accounts.size];
    }
    function exportFundPositions(rows){
        const total=rows.reduce((sum,row)=>sum+row.amount,0),accounts=new Set(rows.flatMap(row=>[...row.accounts]));
        const sheet=XLSX.utils.aoa_to_sheet([fundTableHeaders,...rows.map(fundTableRow),[`Total filtrado · ${rows.length} activos`,null,null,null,null,total,accounts.size]]);
        sheet['!autofilter']={ref:`A1:G${rows.length+1}`};
        sheet['!cols']=[18,48,30,16,24,24,14].map(wch=>({wch}));
        for(let i=2;i<=rows.length+2;i++)if(sheet['F'+i])sheet['F'+i].z='#,##0.00 "€"';
        const workbook=XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook,sheet,'Fondos y AUM');
        XLSX.writeFile(workbook,`Posiciones-fondos-${inputDate(new Date())}.xlsx`);
    }
    function funds(result){
        const rows=filteredFunds(result);
        const categories=[...new Set(result.funds.map(row=>row.classification?.generic||'Pendiente'))].sort(),productTypes=[...new Set(result.funds.map(row=>row.classification?.productType||row.productType||'Pendiente'))].sort(),max=Math.max(0,...rows.map(row=>row.amount)),total=rows.reduce((sum,row)=>sum+row.amount,0),accounts=new Set(rows.flatMap(row=>[...row.accounts]));
        const highlights=`<div class="overview-metrics overview-fund-metrics"><div><span>AUM del filtro</span><strong>${money(total)}</strong></div><div><span>Activos</span><strong>${rows.length}</strong></div><div><span>Cuentas únicas</span><strong>${accounts.size}</strong></div></div><section class="overview-fund-highlights"><h3>Principales posiciones por AUM</h3><div>${[...rows].sort((a,b)=>b.amount-a.amount).slice(0,5).map((fund,index)=>`<button type="button" data-fund="${esc(fund.isin)}"><span class="overview-rank">${String(index+1).padStart(2,'0')}</span><strong>${esc(fund.name)}</strong><small>${esc(fund.isin)} · ${fund.accounts.size} cuentas</small><b>${money(fund.amount)}</b><span class="overview-rank-bar"><i style="width:${max>0?fund.amount/max*100:0}%"></i></span></button>`).join('')}</div></section>`;
        return `<div class="overview-report-controls"><button type="button" data-export-funds>Descargar posiciones en Excel</button></div>${highlights}<div class="overview-filters"><label>Buscar ISIN o fondo<input data-search value="${esc(state.search)}" placeholder="ISIN o nombre"></label><label>Tipo de activo<select data-fund-type><option value="all">Todos</option>${['RF','RV','Otros','Pendiente'].map(type=>`<option value="${type}" ${state.fundType===type?'selected':''}>${type}</option>`).join('')}</select></label><label>Tipo de producto<select data-fund-product><option value="all">Todos</option>${productTypes.map(type=>`<option value="${esc(type)}" ${state.fundProduct===type?'selected':''}>${esc(type)}</option>`).join('')}</select></label><label>Categoría<select data-fund-category><option value="all">Todas</option>${categories.map(category=>`<option value="${esc(category)}" ${state.fundCategory===category?'selected':''}>${esc(category)}</option>`).join('')}</select></label><label>Ordenar<select data-fund-sort><option value="amount" ${state.fundSort==='amount'?'selected':''}>AUM mayor a menor</option><option value="accounts" ${state.fundSort==='accounts'?'selected':''}>Cuentas mayor a menor</option></select></label></div><div class="overview-scroll"><table data-bloomberg-table><thead><tr>${fundTableHeaders.map((label,i)=>`<th${i>=5?' class="num"':''}>${esc(label)}</th>`).join('')}</tr></thead><tbody>${rows.slice(0,400).map(fund=>{const [isin,name,category,type,product,amount,accounts]=fundTableRow(fund);return `<tr><td><button class="overview-link" data-fund="${esc(isin)}" title="Ver cuentas con y sin este fondo">${esc(isin)}</button></td><td>${esc(name)}</td><td>${esc(category)}</td><td>${esc(type)}</td><td>${esc(product)}</td><td class="num overview-value-bar" style="--heat:${max>0?(amount/max*100).toFixed(1):0}%">${money(amount)}</td><td class="num">${accounts}</td></tr>`;}).join('')}<tr class="overview-total"><th colspan="5">Total filtrado · ${rows.length} activos</th><th class="num">${money(total)}</th><th class="num">${accounts.size} cuentas únicas</th></tr></tbody></table></div><p class="overview-context">Pulsa un ISIN para ver quién lo tiene y qué peso ocupa en cada cuenta. Se muestran hasta 400 activos; el total incluye todos los que cumplen los filtros. AUM = contravalor de posiciones, no saldo del control.</p>`;
    }
    function validityItems(result){
        return result.accounts.filter(row=>row.client).flatMap(row=>[
            ...row.documents.map(doc=>({row,group:'dni',kind:`DNI ${doc.role}`,status:doc.status,expiry:doc.expiry})),
            ...[['kyc','KYC',row.kyc,row.client.kycExpiry],['idoneidad','Test idoneidad',row.suitability,row.client.suitabilityExpiry],['esg','Test ESG',row.esg,row.client.esgExpiry]].map(([group,kind,status,expiry])=>({row,group,kind,status,expiry}))
        ]);
    }
    function vigencias(result){
        const rows=validityItems(result);
        const birthdays=result.accounts.filter(row=>row.client?.birthday).map(row=>{const birth=row.client.birthday,now=new Date(),next=new Date(now.getFullYear(),birth.getMonth(),birth.getDate());if(next<new Date(now.getFullYear(),now.getMonth(),now.getDate()))next.setFullYear(next.getFullYear()+1);return {row,next,days:Math.ceil((next-now)/86400000)};}).filter(item=>item.days>=0&&item.days<=30).sort((a,b)=>a.days-b.days);
        const groups=[['dni','DNI y documentos'],['kyc','KYC'],['idoneidad','Test de idoneidad'],['esg','Test ESG']];
        const visible=rows.filter(item=>(state.validityType==='all'||item.group===state.validityType)&&(state.validityStatus==='all'?item.status!=='vigente':item.status===state.validityStatus));
        return `<h3>Documentos y renovaciones</h3><p class="overview-context">“Próximo” significa 30 días o menos. Las fechas ausentes se mantienen pendientes; no se importan números de DNI.</p><div class="overview-filters"><label>Tipo de control<select data-validity-type><option value="all">Todos</option>${groups.map(([key,label])=>`<option value="${key}" ${state.validityType===key?'selected':''}>${label}</option>`).join('')}</select></label><label>Estado<select data-validity-status>${[['all','Incidencias'],['caducado','Caducado'],['próximo','Próximo'],['sin fecha','Sin fecha'],['sin documento','Sin documento'],['vigente','Vigente']].map(([key,label])=>`<option value="${key}" ${state.validityStatus===key?'selected':''}>${label}</option>`).join('')}</select></label></div>${groups.filter(([key])=>state.validityType==='all'||state.validityType===key).map(([key,label])=>{const section=visible.filter(item=>item.group===key);return `<section class="overview-validity-group"><h4>${label} · ${section.length}</h4><div class="overview-scroll"><table><thead><tr><th>Cuenta</th><th>Cliente</th><th>Control</th><th>Vencimiento</th><th>Estado</th></tr></thead><tbody>${section.map(item=>`<tr><td>${esc(item.row.account)}</td><td>${esc(item.row.client.name)}</td><td>${esc(item.kind)}</td><td>${date(item.expiry)}</td><td>${badge(item.status)}</td></tr>`).join('')||'<tr><td colspan="5">Sin registros con este filtro.</td></tr>'}</tbody></table></div></section>`;}).join('')}<h3>Cumpleaños próximos 30 días</h3><div class="overview-scroll"><table><thead><tr><th>Cuenta</th><th>Cliente</th><th>Fecha</th><th>Días</th></tr></thead><tbody>${birthdays.map(item=>`<tr><td>${esc(item.row.account)}</td><td>${esc(item.row.client.name)}</td><td>${date(item.next)}</td><td>${item.days}</td></tr>`).join('')||'<tr><td colspan="4">Sin cumpleaños próximos.</td></tr>'}</tbody></table></div>`;
    }
    function categories(result){
        if(window.APP_EXCEL_ONLY&&state.categoryView==='yahoo')state.categoryView='mapping';
        let nav=`<nav class="overview-subtabs" aria-label="Categorización">${[['mapping','Clasificación'],['rf','YTM y duración'],['bands','Límites RV'],['house','Fondos Santalucía'],['yahoo','Activos en cartera']].filter(([key])=>!window.APP_EXCEL_ONLY||key!=='yahoo').map(([key,label])=>`<button data-category-view="${key}" aria-current="${state.categoryView===key?'page':'false'}">${label}</button>`).join('')}</nav>`;
        if(state.categoryView==='house'){
            const identified=result.funds.filter(fund=>houseInfo(fund).house===true);
            nav+=`<h4>Fondos de la casa identificados · ${identified.length}</h4><div class="overview-scroll"><table><thead><tr><th>ISIN</th><th>Instrumento</th><th>AUM</th></tr></thead><tbody>${identified.map(fund=>`<tr><td>${esc(fund.isin)}</td><td>${esc(fund.name)}</td><td class="num">${money(fund.amount)}</td></tr>`).join('')||'<tr><td colspan="3">Sin fondos identificados.</td></tr>'}</tbody></table></div>`;
        }
        if(state.categoryView==='yahoo')return nav+`<p class="overview-context">Los ISIN activos proceden de Posiciones. Al importar Categorización se cargan los históricos Yahoo de los tickers mapeados; la hoja «Yahoo tickers» del Excel exportado conserva el catálogo. El ticker no demuestra equivalencia económica con la clase ISIN.</p><button type="button" data-load-yahoo-assets> Actualizar evolución</button><p id="overviewYahooStatus" role="status">${state.yahooLoading?'Descargando históricos...':`${result.funds.filter(fund=>state.yahooSeries.get(state.yahooTickers.get(fund.isin))?.length>1).length} históricos disponibles de ${result.funds.length} ISIN activos.`}</p><div class="overview-scroll"><table><thead><tr><th>ISIN</th><th>Instrumento</th><th>Categoría</th><th>Ticker Yahoo</th></tr></thead><tbody>${result.funds.map(fund=>`<tr><td>${esc(fund.isin)}</td><td>${esc(fund.name)}</td><td>${esc(fund.classification?.generic||'Pendiente')}</td><td><input data-yahoo-isin="${esc(fund.isin)}" value="${esc(state.yahooTickers.get(fund.isin)||'')}" placeholder="Ticker Yahoo" aria-label="Ticker Yahoo de ${esc(fund.isin)}"></td></tr>`).join('')||'<tr><td colspan="4">Carga posiciones para poblar el catálogo.</td></tr>'}</tbody></table></div><div id="overviewYahooChart" class="overview-chart-wide"></div>`;
        if(state.categoryView==='rf')return nav+rfDatabase(result);
        if(state.categoryView==='bands')return nav+`<p class="overview-context">Banda aplicable al perfil de gestión contratado. Los cambios se exportan en la hoja «Limites RV» y se recuperan al importar el Excel actualizado.</p><div class="overview-scroll"><table><thead><tr><th>Perfil</th><th>Mínimo RV (%)</th><th>Máximo RV (%)</th></tr></thead><tbody>${Object.entries(state.bands).map(([profile,[low,high]])=>`<tr><td>${esc(profile.replaceAll('_',' ').toUpperCase())}</td><td><input class="overview-rf-input" type="number" min="0" max="100" step="0.01" data-band="${profile}" data-band-index="0" value="${low}"></td><td><input class="overview-rf-input" type="number" min="0" max="100" step="0.01" data-band="${profile}" data-band-index="1" value="${high}"></td></tr>`).join('')}</tbody></table></div>`;
        if(state.categoryView==='house')return nav+`<p class="overview-context">Se proponen nombres que contienen Santalucía, Santalucia o Santlucia, aunque no aparezca al principio. Comprueba la lista y corrige los casos dudosos. El TER procede del universo por ISIN o de este campo manual; no equivale necesariamente a un ingreso de la gestora.</p><div class="overview-scroll"><table><thead><tr><th>ISIN</th><th>Fondo / activo</th><th>AUM</th><th>Fondo de la casa</th><th>TER (%)</th><th>Origen TER</th></tr></thead><tbody>${result.funds.map(fund=>{const item=houseInfo(fund),manual=state.houseFunds.get(fund.isin);return `<tr><td>${esc(fund.isin)}</td><td>${esc(fund.name)}</td><td class="num">${money(fund.amount)}</td><td><select data-house="${esc(fund.isin)}"><option value="" ${item.house===null?'selected':''}>Revisar</option><option value="yes" ${item.house===true?'selected':''}>Sí</option><option value="no" ${item.house===false?'selected':''}>No</option></select></td><td><input class="overview-rf-input" type="number" min="0" step="0.01" data-house-ter="${esc(fund.isin)}" value="${Number.isFinite(item.ter)?item.ter:''}"></td><td>${Number.isFinite(manual?.ter)?'Manual':Number.isFinite(item.ter)?'Universo':'Pendiente'}</td></tr>`;}).join('')}</tbody></table></div>`;
        const active=new Map(result.funds.map(fund=>[fund.isin,fund]));
        const known=[...effectiveCategories()].map(([isin,row])=>active.get(isin)||{isin,name:row.instrument||'',amount:NaN});
        for(const fund of result.funds)if(!known.some(item=>item.isin===fund.isin))known.push(fund);
        known.sort((a,b)=>a.isin.localeCompare(b.isin));
        const mapped=effectiveCategories();
        const generic=[...new Set(Object.values(modelsByOrg()).flatMap(models=>models.flatMap(model=>model.rows.map(row=>row.generic))))].sort();
        return `${nav}<p class="overview-context">Se aplica automáticamente la hoja Categorización importada, y después los cruces únicos con universo/modelo o acciones y deuda directa inequívocas. Los fondos sin cruce permanecen pendientes. EUR/USD/Otros deben sumar 1 o 100; la divisa de cotización no sustituye al look-through. El catálogo conserva también los activos que ya no están en posiciones.</p><div class="workspace-tools"><label>Buscar activo <input type="search" data-catalog-search placeholder="ISIN o nombre"></label><form data-add-asset><label>Añadir ISIN <input name="isin" required placeholder="ISIN del activo"></label><label>Nombre <input name="instrument" required></label><button type="submit">Añadir activo</button></form></div><div class="overview-scroll"><table><thead><tr><th>ISIN / activo</th><th>AUM</th><th>Clasificación y look-through</th></tr></thead><tbody>${known.map(fund=>{const mapping=mapped.get(fund.isin),field=(name,label,value,width='')=>`<label>${label}<input name="${name}" value="${esc(value??'')}" ${width?`style="width:${width}"`:''}></label>`;return `<tr data-catalog-row="${esc(OverviewCore.id(`${fund.isin} ${fund.name}`))}"><td><strong>${esc(fund.isin)}</strong><br><small>${esc(fund.name)}</small>${mapping?.source?`<br><small>Automática: ${esc(mapping.source)}</small>`:''}</td><td class="num">${money(fund.amount)}</td><td><form class="overview-map-form" data-isin="${esc(fund.isin)}">${field('productType','Tipo producto',mapping?.productType||state.positions.find(p=>p.isin===fund.isin)?.productType,'130px')}${field('instrument','Instrumento',mapping?.instrument||fund.name,'190px')}${field('generic','Tipo activo +',mapping?.generic,'135px')}${field('benchCategory','Tipo activo vs bench',mapping?.benchCategory,'150px')}<label>Tipo activo<select name="type"><option value="">Pendiente</option>${['RV','RF','Otros'].map(type=>`<option ${mapping?.type===type?'selected':''}>${type}</option>`).join('')}</select></label>${field('currency','Divisa',mapping?.currency,'65px')}${field('hedge','Hedge',mapping?.hedge,'55px')}${field('strategy','Estrategia',mapping?.strategy,'115px')}${[['eurExpo','EUR'],['usdExpo','USD'],['otherExpo','Otros']].map(([name,label])=>field(name,label,Number.isFinite(mapping?.[name])?mapping[name]:'','58px')).join('')}<button type="submit" title="Guardar clasificación y exposición"><i class="fa-solid fa-check" aria-hidden="true"></i> Guardar</button></form></td></tr>`;}).join('')}</tbody></table></div><datalist id="overviewGenericList">${generic.map(name=>`<option value="${esc(name)}">`).join('')}</datalist>`;
    }
    function rfInventory(result){
        const entries=new Map(Object.keys(GdcModel.state.rfMetrics).map(key=>[key,null]));
        for(const fund of result.funds.filter(item=>item.classification?.type==='RF'))entries.set(`F:${fund.isin}`,fund);
        for(const models of Object.values(modelsByOrg()))for(const portfolio of models)for(const row of portfolio.rows.filter(item=>item.assetType==='RF')){
            for(const ticker of GdcModel.benchmarkTickers(row).slice(0,1))if(ticker)entries.set(`B:${ticker.toUpperCase()}`,null);
            for(const item of [...(row.currentPositions||[]),...(row.proposedPositions||[])])if(item.isin&&!entries.has(`F:${item.isin.toUpperCase()}`))entries.set(`F:${item.isin.toUpperCase()}`,null);
        }
        return entries;
    }
    function rfDatabase(result){
        const rows=[...rfInventory(result)].sort(([a],[b])=>a.localeCompare(b));
        return `<p class="overview-context">Base compartida con GDC/GICI y con la hoja «Renta fija» del Excel de categorización. YTM en % anual; duración modificada en años. El Excel mensual GDC/GICI también conserva estos datos.</p><div class="overview-scroll"><table><thead><tr><th>Tipo</th><th>ISIN / índice</th><th>Instrumento</th><th>AUM en posiciones</th><th>Duración modificada (años)</th><th>YTM anual (%)</th></tr></thead><tbody>${rows.map(([key,fund])=>{const metric=GdcModel.state.rfMetrics[key]||{},id=key.slice(2),name=fund?.name||GdcModel.state.fundNames[id]||GdcModel.state.benchmarkMeta[id]?.name||fundUniverseState?.isinIndex?.get(id)?.name||'';return `<tr><td>${key.startsWith('B:')?'Índice':'Fondo'}</td><td>${esc(id)}</td><td>${esc(name)}</td><td class="num">${fund?money(fund.amount):'—'}</td><td><input class="overview-rf-input" type="number" min="0" step="0.01" data-overview-rf="${esc(key)}" data-rf-field="duration" value="${Number.isFinite(metric.duration)?metric.duration:''}" aria-label="Duración ${esc(id)}"></td><td><input class="overview-rf-input" type="number" step="0.01" data-overview-rf="${esc(key)}" data-rf-field="ytm" value="${Number.isFinite(metric.ytm)?metric.ytm:''}" aria-label="YTM ${esc(id)}"></td></tr>`;}).join('')||'<tr><td colspan="6">Carga posiciones y carteras modelo para poblar la base RF.</td></tr>'}</tbody></table></div>`;
    }
    function exportBalanceLinks(){
        const links={...state.balanceLinks,...OverviewCore.matchBalanceAccounts(state.positions,state.balances,state.balanceLinks,state.clients).links};
        const blob=new Blob([JSON.stringify({version:1,links},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob);
        const a=Object.assign(document.createElement('a'),{href:url,download:'Cruces_efectivo.json'});a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }
    async function importBalanceLinks(file){
        if(!file)return;const parsed=JSON.parse(await file.text());
        if(parsed.version!==1||!parsed.links||Array.isArray(parsed.links)||typeof parsed.links!=='object'||Object.entries(parsed.links).length>20000)throw new Error('Archivo de cruces no válido.');
        const next={};for(const [source,target] of Object.entries(parsed.links)){
            if(typeof target!=='string'||!OverviewCore.id(source)||!OverviewCore.id(target))throw new Error('Los cruces deben contener identificadores de cuenta válidos.');
            next[OverviewCore.id(source)]=OverviewCore.id(target);
        }
        state.balanceLinks={...state.balanceLinks,...next};render();
    }
    function pendingAssets(result,focused){
        const filter=focused?new Set(parameterFocus.isin?[parameterFocus.isin]:focused.positions.map(item=>item.isin)):null;
        const funds=filter?result.funds.filter(fund=>filter.has(fund.isin)):result.funds;
        const input=(name,label,value,attrs='')=>`<label>${label}<input name="${name}" value="${esc(Number.isFinite(value)||typeof value==='string'?value:'')}" ${attrs}></label>`;
        const groups=[
            {id:'classification',title:'Categorización',sheet:'Categorización',select:fund=>unclassifiedPosition(fund)||(!focused&&!OverviewCore.exposureMix(fund.classification)),fields:fund=>{
                const mapping=fund.classification||{};
                return `<label>Tipo de activo<select name="type"><option value="">Pendiente</option>${['RV','RF','Otros'].map(type=>`<option value="${type}" ${mapping.type===type?'selected':''}>${type}</option>`).join('')}</select></label>${input('generic','Categoría (tipo activo +)',mapping.generic||'')}${[['eurExpo','EUR'],['usdExpo','USD'],['otherExpo','Otras']].map(([key,label])=>input(key,'Exposición '+label,mapping[key],'type="number" min="0" max="100" step="any"')).join('')}`;
            },help:'Las tres exposiciones deben sumar 1 o 100 si se informan.'},
            {id:'rf',title:'YTM y duración',sheet:'Renta fija',select:fund=>fund.classification?.type==='RF'&&['duration','ytm'].some(key=>!Number.isFinite(GdcModel.state.rfMetrics[`F:${fund.isin}`]?.[key])),fields:fund=>{
                const metric=GdcModel.state.rfMetrics[`F:${fund.isin}`]||{};
                return input('duration','Duración RF (años)',metric.duration,'type="number" min="0" step="any"')+input('ytm','YTM RF anual (%)',metric.ytm,'type="number" step="any"');
            },help:'Solo renta fija. YTM en porcentaje anual (4 equivale a 4 %).'},
            {id:'ter',title:'TER',sheet:'Fondos Santalucia',select:fund=>canEditTer(fund)&&!Number.isFinite(houseInfo(fund).ter),fields:fund=>input('ter','TER anual (%)',houseInfo(fund).ter,'type="number" min="0" step="any"'),help:'Fondos y otros vehículos que publican TER. Introduce el porcentaje anual.'}
        ];
        if(!window.APP_EXCEL_ONLY)groups.push({id:'yahoo',title:'Tickers Yahoo',sheet:'Yahoo tickers',select:fund=>!state.yahooTickers.get(fund.isin),fields:fund=>input('ticker','Ticker Yahoo',state.yahooTickers.get(fund.isin)||'')});
        return groups.filter(group=>!focused||group.id==='classification').map(group=>{
            const rows=funds.filter(group.select);
            const forms=rows.map((fund,index)=>`<form data-pending-asset="${esc(fund.isin)}" ${focused&&index===0?'data-parameter-focus':''}><header><strong>${esc(fund.isin)} · ${esc(fund.name)}</strong><small>${money(fund.amount)}</small></header><div class="overview-pending-fields">${group.fields(fund)}</div><button type="submit">${window.APP_CONFIDENTIAL?'Guardar activo':'Aplicar activo'}</button></form>`).join('');
            return `<section class="overview-parameter-section"><h3>${group.title} · ${rows.length}</h3><p class="overview-context">Hoja «${group.sheet}». ${group.help||''}</p><div class="overview-pending-assets">${forms||'<p>Sin activos pendientes.</p>'}</div></section>`;
        }).join('');
    }
    function preparePendingForm(form){
        const isin=form.dataset.pendingAsset,fund=data().funds.find(item=>item.isin===isin);if(!fund)throw Error('El activo ya no está en posiciones.');
        const read=name=>form.elements.namedItem(name)?.value.trim()||'',number=name=>{const raw=read(name),value=raw===''?NaN:Number(raw.replace(',','.'));if(raw!==''&&!Number.isFinite(value))throw Error(`Valor numérico no válido en ${name} (${isin}).`);return value;};
        const changed=name=>form.elements.namedItem(name)?.dataset.pendingDirty==='true',mapping={...(effectiveCategories().get(isin)||{isin,instrument:fund.name,productType:fund.productType||''})};
        const type=read('type')||fund.classification?.type,generic=read('generic')||fund.classification?.generic,duration=number('duration'),ytm=number('ytm'),ter=number('ter'),ticker=read('ticker').toUpperCase();
        if((changed('type')||changed('generic'))&&(!read('type')||!read('generic')))throw Error(`Completa tipo y categoría de ${isin}.`);
        if((changed('duration')||changed('ytm'))&&type!=='RF')throw Error(`Selecciona RF para introducir duración o YTM en ${isin}.`);
        if(changed('ter')&&!canEditTer(fund))throw Error(`Este activo no requiere TER (${isin}).`);
        if(duration<0||ter<0)throw Error(`La duración y el TER no pueden ser negativos (${isin}).`);
        if(ticker&&!/^[A-Z0-9^=._-]+$/.test(ticker))throw Error(`Ticker Yahoo no válido (${isin}).`);
        const exposures=['eurExpo','usdExpo','otherExpo'];
        if(exposures.some(changed)){for(const key of exposures)mapping[key]=number(key);if(exposures.some(key=>Number.isFinite(mapping[key]))&&!OverviewCore.exposureMix(mapping))throw Error(`Completa EUR, USD y Otras para ${isin}: deben sumar 1 o 100.`);}
        if(changed('type')||changed('generic'))Object.assign(mapping,{type,generic,assetType:{RF:'RENTA FIJA',RV:'RENTA VARIABLE',Otros:'OTROS'}[type]});
        return ()=>{
            if(changed('type')||changed('generic')||exposures.some(changed)){state.categories.set(isin,mapping);markDirty('mapping');}
            if(changed('duration')||changed('ytm')){const prior=GdcModel.state.rfMetrics[`F:${isin}`]||{};GdcModel.mergeRfMetrics([[`F:${isin}`,{duration:changed('duration')?(Number.isFinite(duration)?duration:null):prior.duration,ytm:changed('ytm')?(Number.isFinite(ytm)?ytm:null):prior.ytm}]],{replace:true});markDirty('rf');}
            if(changed('ter')){state.houseFunds.set(isin,{...state.houseFunds.get(isin),ter});markDirty('house');}
            if(changed('ticker')){if(ticker)state.yahooTickers.set(isin,ticker);else state.yahooTickers.delete(isin);markDirty('yahoo');}
        };
    }
    function flushCategoryForms(root){
        const pending=[...root.querySelectorAll('[data-pending-asset][data-dirty=true]')].map(preparePendingForm);
        const mappings=[...root.querySelectorAll('.overview-map-form[data-dirty=true]')].map(form=>saveCategory(form,{commit:false}));
        for(const commit of pending)commit();for(const record of mappings){state.categories.set(record.isin,record);markDirty('mapping');}
    }
    async function persistCategories(view,root){
        try{flushCategoryForms(root);for(const field of root.querySelectorAll('[data-house-ter],[data-overview-rf],[data-yahoo-isin],[data-band]'))if(!field.checkValidity())throw Error('Corrige el campo marcado antes de guardar.');
            state.sourceSaveStatus=await SharedData.saveCategoryView(view);render();
        }catch(error){state.sourceSaveStatus=error.name==='AbortError'?'Guardado cancelado; origen sin modificar.':error.message;const status=root.querySelector('[data-category-save-status]');if(status)status.textContent=state.sourceSaveStatus;const general=root.querySelector('#overviewStatus');if(general)general.textContent=state.sourceSaveStatus;}
    }
    function focusedCash(row,result){
        const accounts=new Set(row.accountNumbers);
        const accountOptions=result.balanceMatch.unmatchedBalances.map(id=>{
            const balance=state.balances.find(item=>OverviewCore.id(item.account)===id);
            return `<option value="${esc(id)}">${esc(balance?.account||id)} · ${esc(balance?.description||'')}</option>`;
        }).join('');
        const matches=[...accounts].filter(account=>result.balanceMatch.unmatchedPositions.includes(account));
        const value=state.cashOverrides.get(row.account);
        return `<section class="overview-parameter-section" data-parameter-focus><h3>Efectivo de ${esc(row.client?.name||row.account)}</h3><p class="overview-context">Cuenta ${esc(row.account)}. Enlaza la subcuenta de saldos correspondiente o confirma el importe en EUR para esta sesión.</p>${accountOptions?matches.map(account=>`<label>Asignar saldo a ${esc(account)} <select data-balance-link="${esc(account)}"><option value="">Seleccionar cuenta</option>${accountOptions}</select></label>`).join(''):''}<label>Efectivo confirmado (€) <input data-cash="${esc(row.account)}" type="number" min="0" step="0.01" value="${Number.isFinite(value)?value:''}" placeholder="${row.cashKnown?esc(row.cash):'Pendiente'}"></label>${result.cashUnresolved.length?'<button type="button" class="overview-link" data-fix-kind="dates">Revisar fechas y tipos de cambio</button>':''}</section>`;
    }
    function parameters(result){
        const focus=parameterFocus&&result.accounts.find(row=>row.account===parameterFocus.account);
        if(focus){
            const heading=`<p class="overview-context">Cuenta seleccionada: ${esc(focus.client?.name||focus.account)} · ${esc(focus.account)} <button type="button" class="overview-link" data-clear-parameter-focus>Ver todas las parametrizaciones</button></p>`;
            return heading+(parameterFocus.kind==='cash'?focusedCash(focus,result):pendingAssets(result,focus));
        }
        const unmatched=result.balanceMatch.unmatchedPositions,balances=result.balanceMatch.unmatchedBalances;
        const eurBalances=OverviewCore.convertBalances(state.balances,state.fxRates).amounts;
        const cashAccounts=[...new Set(state.balances.map(item=>OverviewCore.id(item.account)))];
        const positionAum=new Map();for(const item of state.positions){const key=OverviewCore.id(item.account);positionAum.set(key,(positionAum.get(key)||0)+(Number.isFinite(item.amount)?item.amount:0));}
        const cashRows=cashAccounts.map(account=>{const sample=state.balances.find(item=>OverviewCore.id(item.account)===account),linked=result.balanceMatch.links[account];return `<tr><td>${esc(sample?.account||account)}</td><td>${esc(sample?.description||'—')}</td><td class="num">${money(eurBalances[account])}</td><td>${linked?`<select data-balance-source="${esc(account)}"><option value="">Cruce automático</option>${[...positionAum.keys()].map(target=>`<option value="${esc(target)}" ${target===linked?'selected':''}>${esc(target)} · ${esc(state.positions.find(item=>OverviewCore.id(item.account)===target)?.accountLabel||'')}</option>`).join('')}</select>`:'Sin asignar'}</td><td class="num">${linked?money(positionAum.get(linked)):'—'}</td></tr>`;}).join('');
        const rows=unmatched.map(account=>{const pos=state.positions.find(item=>OverviewCore.id(item.account)===account),candidates=balances.map(source=>state.balances.find(item=>OverviewCore.id(item.account)===source)).filter(Boolean).sort((a,b)=>Number(OverviewCore.id(b.description)===OverviewCore.id(pos?.accountLabel))-Number(OverviewCore.id(a.description)===OverviewCore.id(pos?.accountLabel)));return `<tr><td>${esc(pos?.accountLabel||account)}</td><td>${esc(account)} · ${money(positionAum.get(account))}</td><td><select data-balance-link="${esc(account)}"><option value="">Seleccionar cuenta</option>${candidates.map(item=>`<option value="${esc(OverviewCore.id(item.account))}">${esc(item.account)} · ${esc(item.description)} · ${money(eurBalances[OverviewCore.id(item.account)])}</option>`).join('')}</select></td></tr>`;}).join('');
        const control=OverviewCore.clientIndex(state.clients);const unlinked=balances.map(source=>{const item=state.balances.find(row=>OverviewCore.id(row.account)===source);return `<tr><td>${esc(item?.account||source)} · ${money(eurBalances[source])}</td><td>${esc(item?.description||'—')}</td><td><select data-balance-source="${esc(source)}"><option value="">Sin asignar</option>${[...positionAum].map(([account,aum])=>`<option value="${esc(account)}">${esc(control.get(account)?.name||state.positions.find(row=>OverviewCore.id(row.account)===account)?.accountLabel||'Cliente sin cruce')} · ${esc(account)} · ${money(aum)}</option>`).join('')}</select></td></tr>`;}).join('');
        return `${pendingAssets(result)}${state.balances.length?`<h4>Cruce de cuentas de saldos · ${Object.keys(result.balanceMatch.links).length} conciliadas; ${unmatched.length} cuentas de valores sin cruce</h4><p class="overview-context">Se usan identificadores del control y nombres exactos. Las homonimias requieren selección manual; un cliente puede tener varias cuentas de valores y de efectivo.</p><div class="overview-scroll"><table><thead><tr><th>Cliente</th><th>Cuenta valores · AUM EUR</th><th>Cuenta saldos candidata</th></tr></thead><tbody>${rows||'<tr><td colspan="3">Todas las cuentas de valores tienen cruce.</td></tr>'}</tbody></table></div><h4>Cuentas de efectivo sin asignar · ${balances.length}</h4><div class="overview-scroll"><table><thead><tr><th>Cuenta efectivo · saldo EUR</th><th>Titular</th><th>Asignar a cuenta de valores · AUM EUR</th></tr></thead><tbody>${unlinked||'<tr><td colspan="3">Sin cuentas de efectivo pendientes.</td></tr>'}</tbody></table></div><h4>Cuentas de efectivo · contravalor EUR</h4><div class="overview-scroll"><table><thead><tr><th>Cuenta efectivo</th><th>Titular</th><th>Saldo EUR</th><th>Cuenta valores enlazada</th><th>AUM valores EUR</th></tr></thead><tbody>${cashRows}</tbody></table></div>`:''}<h4>Cuentas sin efectivo confirmado · ${result.accounts.filter(row=>!row.cashKnown).length}</h4>${limitTable(result.accounts.filter(row=>!row.cashKnown))}`;
    }
    function draw(result,{exportCharts=false,includeCash=state.includeCash}={}){
        const tasks=[];
        const plot=(id,...args)=>tasks.push(FinancialVisuals.newPlot(exportCharts?'pdf-'+id:id,...args));
        const palette=['#075aa3','#153d80','#42a4db','#637f9c','#83c4df','#516071','#a9b9c7','#dce5ed'];
        const layout=(title,height=350)=>({title:{text:title,font:{size:15,color:'#253f56'}},height,margin:{t:45,l:38,r:18,b:48},paper_bgcolor:'#fff',plot_bgcolor:'#fff',font:{family:'Arial, sans-serif',size:11,color:'#344b61'}});
        const donut=(target,title,labels,values,colors)=>{const shown=values.map((value,index)=>({value,index})).filter(item=>item.value>0);return plot(target,[{type:'pie',hole:.57,labels:shown.map(item=>labels[item.index]),values:shown.map(item=>item.value),sort:false,textinfo:'percent',textposition:'inside',insidetextorientation:'horizontal',marker:{colors:shown.map(item=>colors[item.index]),line:{color:'#fff',width:2}},hovertemplate:'%{label}: %{value:,.0f} EUR (%{percent})<extra></extra>'}],{...layout(title,310),margin:{t:48,l:15,r:15,b:52},showlegend:true,legend:{orientation:'h',x:.5,xanchor:'center',y:-.08}},{responsive:true,displayModeBar:false});};
        const currency=(target,title,exposure)=>{const values=[exposure.eur,exposure.usd,exposure.other,exposure.unknown];if(values.some(value=>value>0))donut(target,title,['EUR','USD','Otras','Sin dato'],values,['#075aa3','#42a4db','#637f9c','#dce5ed']);};
        if((exportCharts||state.tab==='summary')&&result.accounts.length){
            const top=[...result.accounts].sort((a,b)=>b.base-a.base).slice(0,18);
            plot('overviewAumChart',[{type:'bar',orientation:'h',name:'Posición integrada conocida',x:top.map(row=>row.base),y:top.map(row=>row.client?.code||row.account),marker:{color:'#075aa3'},hovertemplate:'%{y}: %{x:,.0f} EUR<extra></extra>'}],{...layout('AUM por cliente · principales 18',Math.max(350,top.length*27)),margin:{t:48,l:75,r:20,b:42},yaxis:{autorange:'reversed'},xaxis:{title:'EUR'}},{responsive:true});
            const all=result.accounts;
            plot('overviewTreemapChart',[{type:'treemap',labels:all.map(row=>row.client?.code||row.account),parents:all.map(()=>'AUM'),values:all.map(row=>row.base),branchvalues:'total',marker:{colors:all.map((_,i)=>palette[i%palette.length]),line:{color:'#fff',width:2}},textinfo:'label+percent root',hovertemplate:'%{label}: %{value:,.0f} EUR<extra></extra>'}],{...layout('Concentración del AUM · todas las cuentas',Math.max(350,top.length*27)),margin:{t:48,l:10,r:10,b:10}},{responsive:true,displayModeBar:false});
            const values=new Map();for(const row of result.accounts)for(const [name,amount] of row.allocations)values.set(name,(values.get(name)||0)+amount);
            const sorted=[...values].sort((a,b)=>b[1]-a[1]).slice(0,12);
            plot('overviewCategoryChart',[{type:'bar',orientation:'h',name:'AUM',x:sorted.map(([,value])=>value),y:sorted.map(([name])=>name),marker:{color:'#637f9c'},hovertemplate:'%{y}: %{x:,.0f} EUR<extra></extra>'}],{...layout('Exposición por categoría',Math.max(330,sorted.length*29)),margin:{t:48,l:135,r:18,b:42},yaxis:{autorange:'reversed'},xaxis:{title:'EUR'}},{responsive:true});
            const typeValues=new Map();for(const row of result.accounts){for(const item of row.positions){const type=item.classification?.type||'Sin clasificar';typeValues.set(type,(typeValues.get(type)||0)+item.amount);}if(includeCash&&row.cashKnown)typeValues.set('Efectivo',(typeValues.get('Efectivo')||0)+row.cash);}
            donut('overviewAggregateAssetChart','Composición agregada por tipo de activo',[...typeValues.keys()],[...typeValues.values()],['#075aa3','#42a4db','#637f9c','#dce5ed']);
            const exposure={eur:0,usd:0,other:0,unknown:0};for(const account of result.accounts){const part=currencyWithCash(account,includeCash);for(const key of Object.keys(exposure))exposure[key]+=part[key];}
            currency('overviewAggregateCurrencyChart','Divisa económica · look-through',exposure);
            const assetTypes=new Map(),products=new Map(),national=[0,0,0],nationalHouse=[0,0,0];
            for(const row of result.accounts.flatMap(account=>account.positions)){
                if(!(row.amount>0))continue;
                const type=row.assetType||'Sin dato',product=row.productType||'Sin dato',normalized=OverviewCore.key(type);
                assetTypes.set(type,(assetTypes.get(type)||0)+row.amount);
                products.set(product,(products.get(product)||0)+row.amount);
                const isNational=/fondos?\s+nacional|domestic funds?/.test(normalized),isInternational=/fondos?\s+internacional|international funds?/.test(normalized);
                national[isNational?0:isInternational?1:2]+=row.amount;
                if(isNational){const house=houseInfo(row).house;nationalHouse[house===true?0:house===false?1:2]+=row.amount;}
            }
            donut('overviewNationalChart','Fondos nacionales e internacionales',['Nacionales','Internacionales','Otros activos'],national,['#075aa3','#42a4db','#9aafbf']);
            const assetEntries=[...assetTypes].sort((a,b)=>b[1]-a[1]);
            plot('overviewAssetTypeChart',[{type:'bar',orientation:'h',x:assetEntries.map(([,value])=>value),y:assetEntries.map(([name])=>name),marker:{color:assetEntries.map((_,i)=>palette[i%palette.length])},hovertemplate:'%{y}<br>%{x:,.0f} EUR<extra></extra>'}],{...layout('Tipo de activo · Excel Posiciones',Math.max(310,assetEntries.length*32+85)),margin:{t:48,l:Math.min(200,Math.max(105,...assetEntries.map(([name])=>name.length*7))),r:18,b:45},xaxis:{title:'EUR'},yaxis:{autorange:'reversed',automargin:true}},{responsive:true,displayModeBar:false});
            donut('overviewNationalHouseChart','Fondos nacionales · casa vs terceros',['Santalucía','Terceros','Pendiente'],nationalHouse,['#075aa3','#637f9c','#e2b765']);
            const productEntries=[...products].sort((a,b)=>b[1]-a[1]);
            donut('overviewProductChart','Tipo de producto · Excel Posiciones',productEntries.map(([name])=>name),productEntries.map(([,value])=>value),productEntries.map((_,i)=>palette[i%palette.length]));
        }
        if(exportCharts)return Promise.all(tasks);
        if(state.tab==='clients'){
            const row=result.accounts.find(item=>item.account===state.selected);if(!row)return;
            const typeValues=new Map();for(const item of row.positions){const type=item.classification?.type||'Sin clasificar';typeValues.set(type,(typeValues.get(type)||0)+item.amount);}if(state.includeCash&&row.cashKnown)typeValues.set('Efectivo',(typeValues.get('Efectivo')||0)+row.cash);
            donut('overviewAssetDonut','Composición por tipo de activo',[...typeValues.keys()],[...typeValues.values()],['#075aa3','#42a4db','#637f9c','#dce5ed']);
            const generic=new Map(row.allocations);if(state.includeCash&&row.cashKnown&&row.cash>0)generic.set('Efectivo',(generic.get('Efectivo')||0)+row.cash);
            const genericEntries=[...generic].sort((a,b)=>b[1]-a[1]);
            donut('overviewGenericDonut','Asset allocation · Tipo Activo +',genericEntries.map(([name])=>name),genericEntries.map(([,value])=>value),genericEntries.map((_,i)=>palette[i%palette.length]));
            currency('overviewCurrencyDonut','Divisa económica · look-through',currencyWithCash(row));
            if(row.base>0){
                const housePct=row.house/row.base*100;
                FinancialVisuals.newPlot('overviewHouseDonut',[{type:'pie',hole:.58,labels:['Fondos Santalucía','Pendiente de validar','Resto de cartera'],values:[row.house,row.houseUnreviewed,Math.max(0,row.base-row.house-row.houseUnreviewed)],sort:false,direction:'clockwise',rotation:0,textinfo:'percent',marker:{colors:['#075aa3','#e2b765','#dce5ed']},hovertemplate:'%{label}: %{value:,.0f} EUR<extra></extra>'}],{...layout('Fondos de la casa · límite 75%',310),showlegend:true,legend:{orientation:'h',y:-.1},annotations:[{text:`${row.houseUnreviewed?'≥':''}${housePct.toFixed(1)}%`,x:.5,y:.5,showarrow:false,font:{size:19,color:housePct>75?'#b83a40':'#153d65'}}]},{responsive:true,displayModeBar:false});
            }
            if(!row.model)return;
            const base=state.includeCash&&row.cashKnown?row.base:row.invested;
            const names=[...new Set([...row.model.rows.map(item=>item.generic),...row.benchmarkAllocations.keys(),...(state.includeCash&&row.cashKnown&&row.cash>0?['Efectivo']:[])])],byKey=new Map();
            for(const [name,amount] of row.benchmarkAllocations)byKey.set(OverviewCore.key(name),(byKey.get(OverviewCore.key(name))||0)+(base>0?amount/base*100:0));
            if(state.includeCash&&row.cashKnown&&row.cash>0)byKey.set('efectivo',(byKey.get('efectivo')||0)+row.cash/base*100);
            const lookup=name=>row.model.rows.find(item=>OverviewCore.key(item.generic)===OverviewCore.key(name));
            const actual=names.map(name=>byKey.get(OverviewCore.key(name))||0),benchmark=names.map(name=>lookup(name)?.weight||0),model=names.map(name=>lookup(name)?.portfolioWeight||0);
            FinancialVisuals.newPlot('overviewCompareChart',[{type:'bar',name:'Cliente',orientation:'h',y:names,x:actual,marker:{color:'#075aa3'}},{type:'bar',name:'Benchmark',orientation:'h',y:names,x:benchmark,marker:{color:'#9cabb9'}},{type:'bar',name:'Modelo',orientation:'h',y:names,x:model,marker:{color:'#42a4db'}}],{...layout('Cartera vs benchmark y modelo',Math.max(380,names.length*42)),barmode:'group',margin:{t:48,l:120,r:18,b:72},yaxis:{autorange:'reversed'},xaxis:{title:'Peso (%)'},legend:{orientation:'h',y:-.22}},{responsive:true});
            const diff=actual.map((value,i)=>value-benchmark[i]);
            FinancialVisuals.newPlot('overviewDeviationChart',[{type:'bar',orientation:'h',y:names,x:diff,marker:{color:diff.map(value=>value>=0?'#18815a':'#b34348')},hovertemplate:'%{y}: %{x:+.2f} pp<extra></extra>'}],{...layout('Diferencia frente al benchmark',Math.max(380,names.length*42)),margin:{t:48,l:120,r:26,b:72},yaxis:{autorange:'reversed'},xaxis:{title:'Puntos porcentuales',zeroline:true,zerolinecolor:'#8092a2'}},{responsive:true});
        }
    }
    function bloombergStatus(result){
        const source=state.bloomberg;
        if(!source)return '<section class="overview-link-tools"><h3>Bloomberg</h3><p>En BBDD compartidas, pulsa «Elegir Excel Bloomberg» y después «Cargar selección» para comprobar la cobertura.</p></section>';
        const assets=result.funds.filter(fund=>BloombergPositions.valid(fund.isin));
        const absent=assets.filter(fund=>!source.metrics.has(fund.isin));
        const pending=absent.filter(fund=>!source.queued.has(fund.isin));
        const withMetrics=assets.filter(fund=>Object.values(source.metrics.get(fund.isin)||{}).some(Number.isFinite));
        return `<section class="overview-link-tools"><h3>Cobertura Bloomberg</h3>
          <p>${esc(source.file)} · ${withMetrics.length}/${assets.length} ISIN con alguna métrica · ${absent.length} sin fila en «posis valores» · ${pending.length} por añadir a «posis».</p>
          ${absent.length?`<details><summary>ISIN sin fila en «posis valores»</summary><div class="overview-scroll"><table><thead><tr><th>Añadir</th><th>ISIN</th><th>Instrumento</th><th>Estado</th></tr></thead><tbody>${absent.map(fund=>{const queued=source.queued.has(fund.isin);return `<tr><td>${queued?'—':`<input type="checkbox" checked value="${esc(fund.isin)}" data-bloomberg-isin aria-label="Añadir ${esc(fund.isin)}">`}</td><td>${esc(fund.isin)}</td><td>${esc(fund.name)}</td><td>${queued?'En «posis», pendiente de volcar valores':'Pendiente de añadir'}</td></tr>`;}).join('')}</tbody></table></div></details>`:''}
          ${pending.length?`<p>Al guardar se añaden los ISIN marcados en la columna A de «posis», debajo del último ISIN del archivo vinculado.</p><button type="button" data-save-bloomberg>Añadir ISIN seleccionados al Excel Bloomberg</button>`:''}
          <p data-bloomberg-status role="status">${esc(state.bloombergStatus||'')}</p></section>`;
    }
    function showBloombergMetrics(root,result){
        const source=state.bloomberg,table=root.querySelector('[data-bloomberg-table]');
        if(!source||!table)return;
        const fields=BloombergPositions.fields,baseColumns=table.tHead.rows[0].cells.length;
        const visibleIsins=new Set();
        for(const [key,,label] of fields){
            const cell=document.createElement('th');cell.className='num';
            cell.textContent=key==='prior'&&source.priorYear?source.priorYear:label;
            table.tHead.rows[0].append(cell);
        }
        for(const row of table.tBodies[0].rows){
            if(row.matches('.overview-group,.overview-total')){row.insertCell().colSpan=fields.length;continue;}
            const isin=row.cells[0].textContent.trim(),metrics=source.metrics.get(isin);
            visibleIsins.add(isin);
            for(const [key] of fields){
                const cell=row.insertCell(),value=metrics?.[key];cell.className='num';
                cell.textContent=!Number.isFinite(value)?'—':key==='price'?value.toLocaleString('es-ES',{maximumFractionDigits:6}):pct(value*100);
            }
        }
        const universe=state.tab==='funds'?new Set(filteredFunds(result).map(fund=>fund.isin)):visibleIsins;
        const footer=table.createTFoot().insertRow();footer.className='overview-total';
        const heading=document.createElement('th');heading.scope='row';heading.colSpan=baseColumns;
        heading.textContent='% de activos en positivo';footer.append(heading);
        for(const [key] of fields){
            const cell=footer.insertCell();cell.className='num';
            if(key==='price'){cell.textContent='—';continue;}
            let total=0,positive=0;
            for(const isin of universe){
                const value=source.metrics.get(isin)?.[key];
                if(!Number.isFinite(value))continue;
                total++;if(value>0)positive++;
            }
            cell.textContent=total?pct(100*positive/total):'—';
            if(total){
                const count=document.createElement('small');count.style.display='block';
                count.textContent=`${positive}/${total}`;cell.append(count);
            }
        }
        const note=document.createElement('p');note.className='overview-context';
        note.textContent=`Bloomberg · ${source.file}, hoja «posis valores». El porcentaje en positivo cuenta los ISIN con retorno superior a cero entre los que tienen dato en ese plazo, sobre ${state.tab==='funds'?'todos los activos del filtro':'las posiciones del cliente'}. Precio en la unidad de cotización original. «—» indica dato no disponible.`;
        table.parentElement.before(note);
    }
    function renderSources(result){
        const root=document.getElementById('overviewData');if(!root)return;
        root.innerHTML=`<h2 id="overviewDataTitle">Archivos del panel patrimonial</h2><div class="overview-sources"><div><span>Posiciones</span><strong>${state.positionsFile?esc(state.positionsFile):'Pendiente'}</strong><button data-open-positions><i class="fa-solid fa-upload" aria-hidden="true"></i> Importar posiciones</button></div><div><span>Control de clientes</span><strong>${state.controlFile?`${state.clients.length} registros · ${esc(state.controlFile)}`:'Pendiente'}</strong><label><i class="fa-solid fa-file-excel" aria-hidden="true"></i> Importar Excel<input type="file" data-import-control accept=".xlsx,.xls" hidden></label></div><div><span>Categorización</span><strong>${result.funds.length-result.unknownCategories.length}/${result.funds.length} activos clasificados${state.categoryFile?` · ${esc(state.categoryFile)}`:''}${state.categoryDirty?(window.APP_CONFIDENTIAL?' · Cambios sin guardar en origen':' · Cambios sin exportar'):''}</strong><label><i class="fa-solid fa-file-excel" aria-hidden="true"></i> Importar Excel<input type="file" data-import-categories accept=".xlsx,.xls" hidden></label><button data-export-categories title="Descargar categorización y base RF actualizadas"><i class="fa-solid fa-download" aria-hidden="true"></i> Descargar</button></div></div><p class="overview-privacy">Los datos personales se procesan solo en esta sesión del navegador. No se guardan en el servidor ni en el repositorio. <button data-clear-control>Retirar control de clientes</button></p><p class="overview-status" role="status"></p>`;
        root.querySelector('.overview-sources').insertAdjacentHTML('beforeend',`<div><span>Saldos</span><strong>${state.balanceFile?`${state.balances.length} subcuentas · ${esc(state.balanceFile)}`:'Pendiente'}</strong><label><i class="fa-solid fa-file-excel" aria-hidden="true"></i> Importar Excel<input type="file" data-import-balances accept=".xlsx,.xls" hidden></label></div>`);
        root.querySelector('.overview-sources').insertAdjacentHTML('afterend',`<div class="overview-valuation-dates"><label>Fecha de posiciones <input type="date" data-valuation-date="positions" value="${inputDate(state.positionsDate)}"><small>${esc(state.positionsDateSource||'Pendiente')}</small></label><label>Fecha de saldos <input type="date" data-valuation-date="balances" value="${inputDate(state.balanceDate)}"><small>${esc(state.balanceDateSource||'Pendiente')}</small></label><span>Si el extracto no indica fecha, se usa hoy. Comprueba las fechas antes de usar la conciliación; igualarlas solo confirma la fecha declarada.</span></div>`);
        const currencies=[...new Set(state.balances.filter(row=>row.currency!=='EUR').map(row=>row.currency))].sort();
        if(currencies.length){
            const rows=currencies.map(currency=>`<tr><th scope="row">${esc(currency)}</th><td><input aria-label="Unidades de ${esc(currency)} por EUR" type="number" step="any" min="0.000001" data-fx="${esc(currency)}" value="${Number.isFinite(state.fxRates[currency])?state.fxRates[currency]:''}" placeholder="Pendiente" ${window.APP_EXCEL_ONLY&&!state.balanceDate?'disabled':''}></td><td>${window.APP_EXCEL_ONLY?`<input type="text" data-fx-source="${esc(currency)}" aria-label="Fuente del cambio ${esc(currency)}" value="${esc(state.fxSource[currency]||'')}" placeholder="Custodio o referencia" ${state.balanceDate?'':'disabled'}>`:esc(state.fxSource[currency]||'Manual')}</td></tr>`).join('');
            root.querySelector('.overview-valuation-dates').insertAdjacentHTML('afterend',`<section class="overview-fx-table"><h3>Tipos de cambio · ${date(state.balanceDate)}</h3><div class="overview-scroll"><table><thead><tr><th>Divisa</th><th>Unidades por 1 EUR</th><th>Fuente</th></tr></thead><tbody>${rows}</tbody></table></div><p data-fx-summary class="overview-context">${result.cashUnresolved.length?'Hay saldos sin convertir para esta fecha.':'Todos los saldos en divisa convertidos.'}</p>${window.APP_EXCEL_ONLY?`<p class="overview-context">Categorización → Tipos de cambio. Se aplica el registro de la fecha exacta de saldos. Indica la fuente si introduces un cambio manual.</p>${window.APP_CONFIDENTIAL?'<button type="button" class="overview-link" data-save-fx>Guardar tipos de cambio</button>':''}`:''}</section>`);
        }
        if(location.hostname.endsWith('.vercel.app'))root.querySelector('.overview-privacy').insertAdjacentText('beforeend',' Antes de importar datos reales en una vista previa de Vercel, confirma el control de acceso corporativo.');
    }
    function bindSourceControls(root){
        if(!root)return;
        root.addEventListener('click',async event=>{
            const save=event.target.closest('[data-save-fx]');
            if(save){
                const status=root.querySelector('.overview-status');
                if(root.querySelector('[data-fx-pending]')){status.textContent='Completa los tipos de cambio editados y sus fuentes antes de guardar.';return;}
                if(!dirtyViews.has('fx')){status.textContent='Introduce el tipo de cambio y su fuente antes de guardar.';return;}
                save.disabled=true;
                try{status.textContent=await SharedData.saveCategoryView('fx');}
                catch(error){status.textContent=error.message;}finally{save.disabled=false;}
                return;
            }
            if(event.target.closest('[data-open-positions]')){document.getElementById('aggregatePositionsFileInput')?.click();return;}
            if(event.target.closest('[data-export-categories]')){try{exportCategories();}catch(error){root.querySelector('.overview-status').textContent=error.message;}}
            if(event.target.closest('[data-clear-control]')){if(window.APP_CONFIDENTIAL&&typeof SharedData!=='undefined')delete SharedData.state.loaded.control;state.clients=[];state.controlFile='';state.cashOverrides.clear();render();}
        });
        root.addEventListener('change',async event=>{
            const status=root.querySelector('.overview-status');
            if(event.target.matches('[data-valuation-date]')){const value=event.target.value,parsed=value?new Date(`${value}T12:00:00`):null;if(value&&(!Number.isFinite(+parsed)||inputDate(parsed)!==value)){status.textContent='Fecha no válida.';return;}if(event.target.dataset.valuationDate==='positions'){state.positionsDate=parsed;state.positionsDateSource=value?'Introducida por el gestor':'Pendiente';}else{state.balanceDate=parsed;state.balanceDateSource=value?'Introducida por el gestor':'Pendiente';applyValuationRates();}render();return;}
            if(window.APP_EXCEL_ONLY&&event.target.matches('[data-fx],[data-fx-source]')){saveValuationRate(event.target,root);return;}
            if(event.target.matches('[data-fx]')){const currency=event.target.dataset.fx,value=Number(event.target.value.replace(',','.'));if(!(value>0)){status.textContent='Introduce un cambio positivo: unidades de divisa por 1 EUR.';return;}state.fxRates[currency]=value;state.fxSource[currency]='Manual';render();return;}
            const control=event.target.closest('[data-import-control]'),categories=event.target.closest('[data-import-categories]'),balances=event.target.closest('[data-import-balances]');
            if(!control&&!categories&&!balances)return;try{if(control)await importControl(control.files?.[0]);else if(categories)await importCategories(categories.files?.[0]);else await importBalances(balances.files?.[0]);}catch(error){root.querySelector('.overview-status').textContent=error.message;}
        });
    }
    function render(){
        const root=document.getElementById('overviewPanel');if(!root)return;
        const result=data(),tabs=[['summary','Resumen'],['clients','Clientes'],['planning','Planificación financiera'],['funds','Fondos y AUM'],['levels','Niveles'],['limits','Límites RV'],['validity','Vigencias'],['categories','Categorización'],['parameters','Parametrización']];
        renderSources(result);
        const content=state.tab==='summary'?summary(result):state.tab==='clients'?clients(result):state.tab==='planning'?FinancialPlanning.panel(result,state.selected):state.tab==='funds'?funds(result):state.tab==='levels'?levels(result):state.tab==='limits'?`<h3>Control de bandas de renta variable</h3><p class="overview-context">RV sobre posiciones más efectivo numérico confirmado. Sin efectivo o clasificación completa, la posición en banda es orientativa y el cumplimiento no se verifica.</p>${limitTable(result.accounts)}`:state.tab==='validity'?vigencias(result):state.tab==='categories'?categories(result):parameters(result);
        root.innerHTML=`<header class="overview-heading"><div><h2>Panel de control patrimonial</h2><p>Seguimiento de clientes, asignación y vigencias</p></div><img src="assets/santalucia-gestion-patrimonial.png" alt="Santalucía Asset Management"></header><nav class="overview-tabs" aria-label="Vistas del panel">${tabs.map(([id,label])=>`<button data-tab="${id}" aria-current="${state.tab===id?'page':'false'}">${label}</button>`).join('')}</nav><section class="overview-content">${content}</section><p id="overviewStatus" role="status" class="overview-status"></p>`;
        if(window.APP_CONFIDENTIAL&&state.tab==='categories'){
            root.querySelector('.overview-subtabs').insertAdjacentHTML('afterend',`<div class="workspace-tools"><button type="button" data-save-category-source="pending">Guardar cambios</button><span data-category-save-status role="status">Guarda todos los cambios pendientes de categorización y parametrización en el Excel de origen. ${esc(state.sourceSaveStatus||'')}</span></div>`);
            root.querySelectorAll('.overview-map-form button[type=submit]').forEach(button=>button.textContent='Aplicar ISIN');
        }
        if(state.tab==='parameters'){
            root.querySelector('.overview-content').insertAdjacentHTML('afterbegin',`<section class="overview-link-tools"><h3>Guardar parametrización</h3><p>Este botón guarda juntos los activos editados y las correspondencias de efectivo en el Excel de categorización. Si falta una hoja, se crea automáticamente. TER: «Fondos Santalucia»; YTM/duración: «Renta fija»; tickers: «Yahoo tickers»; clasificación: «Categorización»; cuentas: «Correspondencias efectivo»; divisas: «Tipos de cambio».</p><p>Los nombres se comparan sin tildes, ñ, diéresis ni signos. Las coincidencias ambiguas requieren asignación manual. Las asignaciones se guardan en la hoja «Correspondencias efectivo» del Excel de categorización y se recuperan al cargarlo. Solo se guardan identificadores de cuentas.</p>${window.APP_CONFIDENTIAL?'<button type="button" data-save-category-source="pending">Guardar cambios</button>':'<button type="button" data-export-categories>Descargar Excel de categorización</button>'}<span data-category-save-status role="status">${esc(state.sourceSaveStatus||'')}</span></section>`);
            root.querySelectorAll('[data-balance-link],[data-balance-source]').forEach(select=>select.insertAdjacentHTML('beforebegin','<input type="search" data-account-filter aria-label="Buscar cuenta por nombre o número" placeholder="Buscar por nombre o cuenta">'));

        }
        if(['categories','parameters'].includes(state.tab)&&window.APP_CONFIDENTIAL)root.querySelector('.overview-content').insertAdjacentHTML('afterbegin',bloombergStatus(result));
        if(['clients','funds'].includes(state.tab))showBloombergMetrics(root,result);
        if(state.tab==='clients'){
            const selected=result.accounts.find(item=>item.account===state.selected);
            const metric=root.querySelector('.overview-detail .overview-metrics');
            metric?.insertAdjacentHTML('afterend','<details class="overview-client-record"><summary>Contrato, cuentas e intervinientes</summary>'+clientContext(selected)+clientCashDetail(selected)+'</details>');
            if(selected&&metric){
                const value=state.cashOverrides.get(selected.account);
                metric.insertAdjacentHTML('afterend',`<label class="overview-cash">Efectivo confirmado de esta cuenta (€) <input data-cash="${esc(selected.account)}" type="number" min="0" step="0.01" placeholder="${selected.cashKnown?selected.cash:'Pendiente'}" value="${Number.isFinite(value)?value:''}"></label><p class="overview-context">Puedes corregir el efectivo en esta sesión (también a 0). Sin efectivo confirmado, el límite de RV queda sin verificar.</p>`);
                if(!selected.cashKnown){metric.children[1].querySelector('strong').textContent='Pendiente';metric.children[2].querySelector('span').textContent='RV sobre invertido';}
                const rawFee=selected.client?.commission,fee=Number.isFinite(rawFee)?(rawFee<=1?rawFee*100:rawFee):NaN;
                const lower=selected.base>0?selected.house/selected.base*100:NaN,upper=selected.base>0?(selected.house+selected.houseUnreviewed)/selected.base*100:NaN;
                const houseStatus=Number.isFinite(lower)?lower>75?'Supera 75%':upper<=75?'Dentro del 75%':'Pendiente de validar':'Pendiente';
                const documentIssues=[...selected.documents.filter(item=>item.status!=='vigente').map(item=>`${item.role}: ${item.status}`),...[['KYC',selected.kyc],['Idoneidad',selected.suitability],['ESG',selected.esg]].filter(([,status])=>status!=='vigente').map(([label,status])=>`${label}: ${status}`)];
                const testResult=selected.client?.qualitative?.find(([label])=>OverviewCore.key(label)==='resultado test')?.[1];
                metric.insertAdjacentHTML('beforeend',`<div><span>Perfil de gestión</span><strong>${esc(selected.client?.profile||'Pendiente')}</strong><small>Base de límites y cartera modelo</small></div><div><span>Resultado del test</span><strong>${esc(testResult||'Pendiente')}</strong></div><div><span>Comisión gestión</span><strong>${pct(fee)}</strong></div><div><span>Gestión anual indicativa</span><strong>${Number.isFinite(fee)?money(selected.base*fee/100):'Pendiente'}</strong></div><div><span>Fondos casa / límite</span><strong>${pct(lower)} / 75%</strong><small>${esc(houseStatus)}</small></div>`);
                metric.insertAdjacentHTML('afterend',`<div class="overview-filters"><label class="overview-cash-toggle"><input type="checkbox" data-include-cash ${state.includeCash?'checked':''}> Incluir efectivo en pesos y gráficas</label></div><p class="overview-context">La opción de visualización no altera el control de límites: este usa el efectivo conocido. ${selected.cashKnown?'':'Sin saldo confirmado, el peso RV se estima sobre posiciones.'}</p><div class="overview-client-checks"><strong>Control operativo:</strong> RV ${badge(selected.limit)} · Fondos de la casa ${esc(houseStatus)} · Documentos ${documentIssues.length?`<span class="overview-badge overview-warn">${documentIssues.length} pendientes</span>`:badge('vigente')}</div><div class="overview-client-qual"><h4>Información cualitativa y vigencias</h4>${selected.client?.qualitative?.length?`<dl>${selected.client.qualitative.map(([label,text])=>`<div><dt>${esc(label)}</dt><dd>${esc(text)}</dd></div>`).join('')}</dl>`:'<p>Control de clientes pendiente o sin datos cualitativos.</p>'}${documentIssues.length?`<p class="overview-warning">${esc(documentIssues.join(' · '))}</p>`:''}</div>`);
                root.querySelector('[data-house-threshold]')?.insertAdjacentHTML('beforeend',`<div class="overview-house-threshold" style="--house:${Math.min(100,Math.max(0,Number.isFinite(lower)?lower:0))}%"><span>0%</span><div><i></i></div><span>100%</span></div><p class="overview-context">Límite 75% sobre posiciones y efectivo conocido. Pendientes de validar: no atribuidos a la casa.</p>`);
            }
        }
        if(state.tab==='clients')for(const content of root.querySelectorAll('.overview-client-qual')){
            if(content.closest('.overview-client-record'))continue;
            const details=document.createElement('details'),summary=document.createElement('summary');details.className='overview-client-record';summary.textContent='Información cualitativa y vigencias';content.replaceWith(details);details.append(summary,content);
        }
        if(state.tab==='funds'&&state.selectedFund){
            const fund=result.funds.find(item=>item.isin===state.selectedFund);
            if(fund){
                const label=row=>`<button class="overview-link" data-client="${esc(row.account)}">${esc(row.client?.code||row.client?.name||row.account)}</button><small> ${esc(row.client?.name||row.accountLabel||'Sin cruce')}</small>`;
                const withFund=result.accounts.filter(row=>fund.accounts.has(row.account)),withoutFund=result.accounts.filter(row=>!fund.accounts.has(row.account));
                root.querySelector('.overview-content').insertAdjacentHTML('beforeend',`<section class="overview-presence"><h3>Presencia · ${esc(fund.name)} (${esc(fund.isin)})</h3><div><section><h4>Lo tienen · ${withFund.length}</h4><ul>${withFund.map(row=>{const holding=row.positions.find(item=>item.isin===fund.isin);return `<li>${label(row)}<strong>${pct(row.invested>0?holding.amount/row.invested*100:NaN)}</strong><small>${money(holding.amount)}</small></li>`;}).join('')}</ul></section><section><h4>No lo tienen · ${withoutFund.length}</h4><ul>${withoutFund.map(row=>`<li>${label(row)}</li>`).join('')}</ul></section></div><p class="overview-context">Peso del fondo sobre las posiciones invertidas de cada cuenta, excluyendo efectivo.</p></section>`);
            }
        }
        if(result.accounts.length)draw(result);
        if(state.tab==='planning')FinancialPlanning.afterRender(root);
        renderYahooChart();
    }
    function init(){const root=document.getElementById('overviewPanel');if(!root)return;
        bindSourceControls(document.getElementById('overviewData'));
        root.addEventListener('pointerdown',event=>{if(event.target.closest('[data-export-funds]'))event.preventDefault();});
        root.addEventListener('click',event=>{
            const reportButton=event.target.closest('[data-overview-report]');if(reportButton){summaryReport(reportButton,root);return;}
            const save=event.target.closest('[data-save-category-source]');if(save){persistCategories(save.dataset.saveCategorySource,root);return;}
            if(event.target.closest('[data-export-funds]')){
                const search=root.querySelector('[data-search]')?.value.trim()||'';
                try{exportFundPositions(filteredFunds(data(),search));}
                catch(error){root.querySelector('#overviewStatus').textContent=error.message;return;}
                if(search!==state.search){state.search=search;render();}
                return;
            }
            const saveBloomberg=event.target.closest('[data-save-bloomberg]');
            if(saveBloomberg){
                const isins=[...root.querySelectorAll('[data-bloomberg-isin]:checked')].map(input=>input.value);
                const status=root.querySelector('[data-bloomberg-status]');
                if(!isins.length){status.textContent='Marca al menos un ISIN pendiente.';return;}
                saveBloomberg.disabled=true;status.textContent='Comprobando el Excel de origen…';
                SharedData.saveBloomberg(isins).then(message=>{state.bloombergStatus=message;render();}).catch(error=>{state.bloombergStatus=error.message;const current=root.querySelector('[data-bloomberg-status]');if(current)current.textContent=error.message;}).finally(()=>{saveBloomberg.disabled=false;});
                return;
            }
            if(event.target.closest('[data-tab],[data-category-view],[data-client],[data-fund],[data-open-planning],[data-fix-kind]')&&root.querySelector('[data-pending-asset][data-dirty=true]')){try{flushCategoryForms(root);}catch(error){root.querySelector('#overviewStatus').textContent=error.message;return;}}

            if(event.target.closest('[data-clear-balance-links]')){state.balanceLinks={};render();return;}
            if(event.target.closest('[data-export-balance-links]')){exportBalanceLinks();return;}
            const levelSort=event.target.closest('[data-level-sort]');if(levelSort){const key=levelSort.dataset.levelSort;state.levelDescending=state.levelSort===key?!state.levelDescending:true;state.levelSort=key;render();return;}
            const fix=event.target.closest('[data-fix-kind]');if(fix){openVerification(fix,root);return;}
            if(event.target.closest('[data-clear-parameter-focus]')){parameterFocus=null;render();return;}
            const tab=event.target.closest('[data-tab]');if(tab){parameterFocus=null;state.tab=tab.dataset.tab;state.search='';render();return;}
            const openPlanning=event.target.closest('[data-open-planning]');if(openPlanning){state.selected=openPlanning.dataset.openPlanning;state.tab='planning';state.search='';render();return;}
            if(event.target.closest('[data-plan-action]')&&FinancialPlanning.handleClick(event,data(),render))return;
            const categoryView=event.target.closest('[data-category-view]');if(categoryView){state.categoryView=categoryView.dataset.categoryView;render();return;}
            const client=event.target.closest('[data-client]');if(client){state.selected=client.dataset.client;state.tab='clients';state.search='';render();return;}
            const fund=event.target.closest('[data-fund]');if(fund){state.selectedFund=fund.dataset.fund;render();root.querySelector('.overview-presence')?.scrollIntoView({block:'nearest'});return;}
            if(event.target.closest('[data-export-categories]')){try{exportCategories();}catch(error){root.querySelector('#overviewStatus').textContent=error.message;}}
            if(event.target.closest('[data-load-yahoo-assets]')){state.yahooSeries.clear();loadYahooSeries();}
            if(event.target.closest('[data-accept-suggestions]'))acceptSuggestions();
        });
        root.addEventListener('change',async event=>{
            if(!event.target.closest('[data-pending-asset]')&&root.querySelector('[data-pending-asset][data-dirty=true]')){try{flushCategoryForms(root);}catch(error){root.querySelector('#overviewStatus').textContent=error.message;return;}}
            if(event.target.matches('[data-import-balance-links]')){try{await importBalanceLinks(event.target.files?.[0]);}catch(error){root.querySelector('#overviewStatus').textContent=error.message;}return;}
            const cash=event.target.closest('[data-cash]'),rf=event.target.closest('[data-overview-rf]');
            if(event.target.closest('[data-plan-field],[data-plan-goal],[data-plan-client],[data-plan-file],[data-plan-master-file],[data-plan-source],[data-plan-yahoo]')&&await FinancialPlanning.handleChange(event,data(),render))return;
            if(event.target.matches('[data-yahoo-isin]')){const isin=normalizeIsin(event.target.dataset.yahooIsin),ticker=event.target.value.trim().toUpperCase();if(ticker&&!/^[A-Z0-9^=._-]+$/.test(ticker)){root.querySelector('#overviewStatus').textContent='Ticker Yahoo no válido.';return;}if(ticker)state.yahooTickers.set(isin,ticker);else state.yahooTickers.delete(isin);markDirty('yahoo');return;}
            if(event.target.matches('[data-include-cash]')){state.includeCash=event.target.checked;render();return;}
            if(event.target.matches('[data-balance-link]')){const target=event.target.dataset.balanceLink,source=event.target.value;if(source)state.balanceLinks[source]=target;markDirty('cash');render();return;}
            if(event.target.matches('[data-balance-source]')){const source=event.target.dataset.balanceSource,target=event.target.value;if(target)state.balanceLinks[source]=target;else delete state.balanceLinks[source];markDirty('cash');render();return;}
            if(event.target.matches('[data-band]')){const profile=event.target.dataset.band,index=+event.target.dataset.bandIndex,value=Number(event.target.value.replace(',','.')),next=[...state.bands[profile]];next[index]=value;if(!Number.isFinite(value)||next[0]<0||next[1]>100||next[0]>=next[1]){root.querySelector('#overviewStatus').textContent='La banda debe cumplir 0 ≤ mínimo < máximo ≤ 100.';event.target.value=state.bands[profile][index];return;}state.bands[profile]=next;markDirty('bands');return;}
            if(event.target.matches('[data-house]')){const isin=event.target.dataset.house,item=state.houseFunds.get(isin)||{};state.houseFunds.set(isin,{...item,house:event.target.value==='yes'?true:event.target.value==='no'?false:null});markDirty('house');return;}
            if(event.target.matches('[data-house-ter]')){const isin=event.target.dataset.houseTer,raw=event.target.value.trim(),value=raw===''?NaN:Number(raw.replace(',','.'));if(raw!==''&&(!Number.isFinite(value)||value<0)){root.querySelector('#overviewStatus').textContent='El TER debe ser un porcentaje no negativo.';return;}const item=state.houseFunds.get(isin)||{};state.houseFunds.set(isin,{...item,ter:value});markDirty('house');return;}
            if(cash){const raw=cash.value.trim(),value=Number(raw.replace(',','.'));if(!raw)state.cashOverrides.delete(cash.dataset.cash);else if(Number.isFinite(value)&&value>=0)state.cashOverrides.set(cash.dataset.cash,value);else {root.querySelector('#overviewStatus').textContent='Introduce un efectivo no negativo.';return;}render();return;}
            if(rf){try{const value=rf.value.trim()===''?null:Number(rf.value.replace(',','.'));GdcModel.setRfMetric(rf.dataset.overviewRf,rf.dataset.rfField,value);markDirty('rf');}catch(error){root.querySelector('#overviewStatus').textContent=error.message;}return;}
            for(const [selector,key] of [['[data-fund-type]','fundType'],['[data-fund-product]','fundProduct'],['[data-fund-category]','fundCategory'],['[data-fund-sort]','fundSort'],['[data-validity-type]','validityType'],['[data-validity-status]','validityStatus']])if(event.target.matches(selector)){state[key]=event.target.value;render();return;}
        });
        root.addEventListener('input',event=>{
            if(event.target.matches('[data-rv-target]')){updatePositionSimulator(event.target);return;}
            const pending=event.target.closest('[data-pending-asset]');if(pending){pending.dataset.dirty='true';event.target.dataset.pendingDirty='true';}
            const form=event.target.closest('.overview-map-form');if(form)form.dataset.dirty='true';
            if(event.target.matches('[data-account-filter]')){const query=OverviewCore.id(event.target.value),select=event.target.nextElementSibling;for(const option of select.options)option.hidden=!!option.value&&!OverviewCore.id(option.textContent).includes(query);return;}
            if(event.target.matches('[data-catalog-search]')){const query=OverviewCore.id(event.target.value);for(const row of root.querySelectorAll('[data-catalog-row]'))row.hidden=!row.dataset.catalogRow.includes(query);return;}
            if(!event.target.matches('[data-client-search]'))return;
            const query=OverviewCore.id(event.target.value);let count=0;
            for(const button of root.querySelectorAll('[data-search-text]')){button.hidden=!button.dataset.searchText.includes(query);if(!button.hidden)count++;}
            root.querySelector('[data-client-empty]').hidden=count>0;
        });
        root.addEventListener('submit',event=>{if(event.target.matches('[data-pending-asset]')){event.preventDefault();if(window.APP_CONFIDENTIAL)persistCategories('pending',root);else try{flushCategoryForms(root);render();}catch(error){root.querySelector('#overviewStatus').textContent=error.message;}return;}if(event.target.matches('[data-add-asset]')){event.preventDefault();const isin=normalizeIsin(event.target.elements.isin.value),instrument=event.target.elements.instrument.value.trim();if(!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin)||!instrument){root.querySelector('#overviewStatus').textContent='Introduce un ISIN de 12 caracteres y el nombre del activo.';return;}if(state.categories.has(isin)||state.positions.some(item=>item.isin===isin)){root.querySelector('#overviewStatus').textContent='El activo ya está en el catálogo o en posiciones. Búscalo por ISIN.';return;}state.categories.set(isin,{isin,instrument,generic:'',type:''});markDirty('mapping');render();return;}const form=event.target.closest('.overview-map-form');if(!form)return;event.preventDefault();try{saveCategory(form);}catch(error){root.querySelector('#overviewStatus').textContent=error.message;}});
        root.addEventListener('change',event=>{if(!event.target.matches('[data-search]'))return;state.search=event.target.value.trim();render();});
        render();
    }
    return {readFxSheet,fxDateKey,dirtyViews:()=>[...dirtyViews],init,capturePositions,importControl,importCategories,importBalances,loadCategoriesWorkbook,exportCategories,exportMarketCatalog,exportBalanceLinks,importBalanceLinks,render,categorySaved,rfChanged:()=>markDirty('rf'),state};
})();
OverviewPanel.init();
