(function(root){
    const finite=value=>typeof value==='number'&&Number.isFinite(value);
    const defaultPaths=10000;
    const requiredFields={
        investableAssets:'Patrimonio financiero invertible',age:'Edad actual',retirementAge:'Edad de jubilación',horizonAge:'Edad al final del plan',
        netLaborIncome:'Ingresos netos del trabajo',netOtherIncome:'Otros ingresos netos',netPension:'Pensión neta',annualSpending:'Gasto anual',
        inflationPct:'Inflación',returnPct:'Rentabilidad antes de la jubilación',retirementReturnPct:'Rentabilidad después de la jubilación',
        riskPct:'Volatilidad antes de la jubilación',retirementRiskPct:'Volatilidad después de la jubilación'
    };
    function validate(plan){
        const errors=Object.entries(requiredFields).filter(([field])=>!finite(plan[field])).map(([,label])=>`Completa «${label}».`);
        if(finite(plan.investableAssets)&&plan.investableAssets<0)errors.push('Indica patrimonio financiero invertible no negativo.');
        if(finite(plan.age)&&(!Number.isInteger(plan.age)||plan.age<18||plan.age>100))errors.push('Indica la edad actual (18–100 años enteros).');
        if(finite(plan.retirementAge)&&(!Number.isInteger(plan.retirementAge)||plan.retirementAge<plan.age||plan.retirementAge>105))errors.push('La edad de jubilación debe ser igual o posterior a la edad actual y no superar los 105 años.');
        if(finite(plan.horizonAge)&&(!Number.isInteger(plan.horizonAge)||plan.horizonAge<=plan.retirementAge||plan.horizonAge>110))errors.push('El horizonte debe superar la jubilación y no exceder 110 años.');
        for(const field of ['netLaborIncome','netOtherIncome','netPension','annualSpending'])if(plan[field]<0)errors.push(`«${requiredFields[field]}» debe ser un importe anual neto no negativo.`);
        if(plan.inflationPct<0||plan.inflationPct>20)errors.push('Inflación fuera de 0–20%.');
        for(const field of ['returnPct','retirementReturnPct'])if(plan[field]<=-100||plan[field]>40)errors.push(`«${requiredFields[field]}» debe estar entre −100% (excluido) y 40%.`);
        for(const field of ['riskPct','retirementRiskPct'])if(plan[field]<0||plan[field]>60)errors.push(`«${requiredFields[field]}» debe estar entre 0% y 60%.`);
        for(const [field,label] of Object.entries({otherFinancialAssets:'Otros activos financieros',nonfinancialAssets:'Activos no financieros',liabilities:'Deudas',taxBasis:'Coste fiscal inicial',withdrawalTaxPct:'Tipo efectivo sobre plusvalías'})){
            if(plan[field]!=null&&(!finite(plan[field])||plan[field]<0))errors.push(`«${label}» debe ser no negativo.`);
        }
        if(plan.withdrawalTaxPct>=100)errors.push('El tipo efectivo sobre plusvalías debe ser inferior al 100%.');
        if(plan.withdrawalTaxPct>0&&!finite(plan.taxBasis))errors.push('Completa «Coste fiscal inicial» para aplicar la fiscalidad a las retiradas.');
        if(plan.simulationModel==='bootstrap'){
            if(plan.assumptionMode!=='portfolio')errors.push('La simulación histórica requiere hipótesis calculadas de la cartera.');
            if(!Array.isArray(plan.historicalReturns)||plan.historicalReturns.length<24||plan.historicalReturns.some(value=>!finite(value)||value<=-1))errors.push('La simulación histórica requiere al menos 24 retornos mensuales válidos en EUR.');
            if(plan.returnPct!==plan.retirementReturnPct||plan.riskPct!==plan.retirementRiskPct)errors.push('La simulación histórica usa la misma cartera antes y después de jubilarse. Para hipótesis distintas, elige el modelo lognormal.');
        }
        const years=plan.horizonAge-plan.age;
        if(!Array.isArray(plan.goals))errors.push('Lista de objetivos no válida.');
        else for(const [i,goal] of plan.goals.entries()){
            const end=goal.frequency==='once'?goal.startYear:goal.endYear;
            if(typeof goal.name!=='string'||!goal.name.trim()||!['contribution','withdrawal'].includes(goal.type)||!['monthly','annual','once'].includes(goal.frequency)||!finite(goal.amount)||goal.amount<=0||!Number.isInteger(goal.startYear)||goal.startYear<1||goal.startYear>years||!Number.isInteger(end)||end<goal.startYear||end>years)errors.push(`Objetivo ${i+1}: completa el nombre, indica un importe positivo y revisa las edades y la frecuencia.`);
        }
        return errors;
    }
    function rand(seed){let x=(seed>>>0)||1;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)/4294967296;};}
    function normal(random){const u=Math.max(1e-12,random()),v=random();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);}
    function percentile(values,p){const sorted=values,index=(sorted.length-1)*p,low=Math.floor(index),high=Math.ceil(index);return sorted[low]+(sorted[high]-sorted[low])*(index-low);}
    function goalFlow(goal,month,inflation){
        const year=Math.ceil(month/12);if(year<goal.startYear||year>(goal.frequency==='once'?goal.startYear:goal.endYear))return 0;
        if(goal.frequency==='annual'&&month%12!==0)return 0;
        if(goal.frequency==='once'&&month!==goal.startYear*12)return 0;
        const nominal=goal.amount*(goal.indexed?(1+inflation)**(month/12):1);
        return (goal.type==='withdrawal'?-1:1)*nominal;
    }
    function ageToYear(age,currentAge){return Number.isInteger(age)&&Number.isInteger(currentAge)?Math.max(1,age-currentAge):NaN;}
    function yearToAge(year,currentAge){return Number.isInteger(year)&&Number.isInteger(currentAge)?currentAge+(year===1?0:year):NaN;}
    function monthlyParams(annualMean,annualVol){
        const mean=annualMean/100,sd=annualVol/100;
        const variance=Math.log(1+(sd/(1+mean))**2);
        return {mu:(Math.log(1+mean)-variance/2)/12,sigma:Math.sqrt(variance/12)};
    }
    function project(plan,{paths=defaultPaths,seed=20261114}={}){
        const errors=validate(plan);if(errors.length)throw new Error(errors.join(' '));
        if(!Number.isInteger(paths)||paths<1||paths>defaultPaths)throw new Error('Número de simulaciones no válido.');
        const years=plan.horizonAge-plan.age,random=rand(seed),inflation=plan.inflationPct/100,taxRate=(plan.withdrawalTaxPct||0)/100;
        const schedule=Array.from({length:years*12},(_,index)=>{
            const month=index+1,age=plan.age+index/12,retired=age>=plan.retirementAge;
            const glide=Math.max(0,Math.min(1,(age-(plan.retirementAge-5))/5));
            const expected=plan.returnPct+(plan.retirementReturnPct-plan.returnPct)*glide;
            const risk=plan.riskPct+(plan.retirementRiskPct-plan.riskPct)*glide;
            const price=(1+inflation)**(month/12);
            const income=((retired?plan.netPension:plan.netLaborIncome)+plan.netOtherIncome)*price/12;
            const spending=plan.annualSpending*price/12;
            let contributions=0,withdrawals=0;
            const goals=[];
            plan.goals.forEach((goal,i)=>{
                const flow=goalFlow(goal,month,inflation);
                if(flow>0)contributions+=flow;
                if(flow<0){withdrawals-=flow;goals.push({index:i,amount:-flow});}
            });
            return {month,yearIndex:Math.floor(index/12),income,spending,contributions,withdrawals,goals,baselineFactor:(1+expected/100)**(1/12),...monthlyParams(expected,risk)};
        });
        const balances=Array.from({length:years+1},()=>[]),survivors=Array(years+1).fill(0),deterministic=[plan.investableAssets];
        const yearly=Array.from({length:years},(_,index)=>({year:index+1,age:plan.age+index+1,opening:0,income:0,spending:0,goals:0,tax:0,ending:0,shortfall:0}));
        const goalResults=plan.goals.map((goal,index)=>({index,successes:0,central:true}));
        let success=0,centralDepletion=null;
        for(let path=0;path<=paths;path++){
            const baseline=path===paths,missed=new Uint8Array(plan.goals.length);
            let balance=plan.investableAssets,basis=plan.taxBasis||0,alive=true,blockStart=0,blockOffset=12;
            if(!baseline){balances[0].push(balance);survivors[0]++;}
            for(const step of schedule){
                const {month,yearIndex,income,spending,contributions,withdrawals,goals}=step;
                const opening=balance;
                let factor;
                if(baseline)factor=step.baselineFactor;
                else if(plan.simulationModel==='bootstrap'){
                    if(blockOffset>=12){blockStart=Math.floor(random()*plan.historicalReturns.length);blockOffset=0;}
                    factor=1+plan.historicalReturns[(blockStart+blockOffset)%plan.historicalReturns.length];blockOffset++;
                }else factor=Math.exp(step.mu+step.sigma*normal(random));
                const invested=balance*factor,cash=income+contributions,expenses=spending+withdrawals,netCash=cash-expenses;
                let tax=0,shortfall=0;
                if(netCash>=0){balance=invested+netCash;basis+=netCash;}
                else{
                    // The net expense determines the gross sale. Tax applies only to the estimated positive gain.
                    const gainShare=taxRate&&invested>basis?1-basis/invested:0;
                    const retained=1-taxRate*gainShare;
                    const sale=Math.min(invested,-netCash/retained);
                    tax=sale*(1-retained);
                    balance=invested-sale;
                    basis=invested>0?basis*(balance/invested):0;
                    shortfall=Math.max(0,-netCash-sale*retained);
                    if(shortfall>1e-7){
                        alive=false;
                        // Essential spending goes first, then withdrawals in the order entered.
                        let available=cash+sale*retained-spending;
                        for(const goal of goals){
                            if(available+1e-7<goal.amount)missed[goal.index]=1;
                            available-=goal.amount;
                        }
                    }
                    if(baseline&&centralDepletion===null&&balance<=1e-7&&(opening>0||shortfall>1e-7))centralDepletion={month,year:yearIndex+1};
                }
                if(baseline){
                    const item=yearly[yearIndex];
                    if(month%12===1)item.opening=opening;
                    item.income+=income;item.spending+=spending;item.goals+=contributions-withdrawals;item.tax+=tax;item.shortfall+=shortfall;
                    if(month%12===0){item.ending=balance;deterministic.push(balance);}
                }else if(month%12===0){
                    balances[yearIndex+1].push(balance);
                    if(alive)survivors[yearIndex+1]++;
                }
            }
            if(!baseline&&alive)success++;
            for(const item of goalResults){
                if(baseline)item.central=!missed[item.index];
                else if(!missed[item.index])item.successes++;
            }
        }
        const table=balances.map((values,index)=>{
            values.sort((a,b)=>a-b);
            return {year:index,age:plan.age+index,p10:percentile(values,.1),median:percentile(values,.5),p90:percentile(values,.9),survival:survivors[index]/paths,baseline:deterministic[index]};
        });
        const objectives=goalResults.filter(item=>plan.goals[item.index].type==='withdrawal').map(({index,central,successes})=>({index,central,probability:successes/paths}));
        return {paths,seed,success:success/paths,table,yearly,centralDepletion,objectives};
    }
    function cashSummary(plan){
        const income=plan.netLaborIncome+plan.netOtherIncome;
        return {income,spending:plan.annualSpending,net:income-plan.annualSpending,assets:(plan.investableAssets||0)+(plan.otherFinancialAssets||0)+(plan.nonfinancialAssets||0),liabilities:plan.liabilities||0};
    }
    const api={defaultPaths,requiredFields,validate,project,cashSummary,goalFlow,ageToYear,yearToAge,monthlyParams};
    if(typeof module==='object'&&module.exports)module.exports=api;
    else root.FinancialPlanningCore=api;
})(globalThis);
