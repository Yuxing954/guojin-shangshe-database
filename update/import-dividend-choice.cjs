const fs = require('node:fs');
const dir = 'data/products/dividend/';
const input = require('../'+dir+'choice-input-20261209.json');
const prior = require('../'+dir+'2026-12-08.json');
const payoutAssumptions = require('../'+dir+'payout-assumptions-20261209.json');
const date = '2026-12-09';
const extras = [{name:'爱施德',code:'002416.SZ',sector:'数码分销'},{name:'周大生',code:'002867.SZ',sector:'黄金珠宝'}];
const norm = s => s.replace(/^0+(?=\d+\.HK$)/,'');
const parseCode = s => norm(s.match(/\(([\d.]+[A-Z]+)\)/)[1]);
function number(value){
 if(!value || !/^-?[\d,.]+(?:亿|万|%|倍)?$/.test(value))return null;
 return Number(value.replace(/[,亿万%倍]/g,''))*(value.endsWith('万')?0.0001:1);
}
function field(key,code,column){
 const t=input[key][0],i=t.columns.indexOf(column);
 if(i<1)throw Error(key+': '+column);
 return number(t.items.find(row=>parseCode(row[0])===norm(code))?.[i]);
}
function quote(key,code,metric){
 const t=input[key][0];
 if(t.columns[0]!==date+'(日)')throw Error('行情日期不匹配');
 const i=t.columns.slice(1).findIndex(s=>parseCode(s)===norm(code));
 return i<0?null:number(t.items.find(row=>row[0]===metric)?.[i+1]);
}
const hz=require('../'+dir+'choice-hworld-20261209.json');
const hzCode='华住集团-S(01179.HK)';
input.hr[0].items.push([hzCode,...hz.hr.items[0].slice(1)]);
input.hc[0].items.push([hzCode,hz.hc.items[0][1]]);
input.hm[0].columns.push(hzCode);
for(const row of input.hm[0].items)row.push(hz.hm.items.find(item=>item[0]===row[0])[1]);
extras.push({name:'华住集团-S',code:'1179.HK',sector:'旅游酒店'});
const universe=new Map([...prior.rows,...extras].map(r=>[r.code,r]));
const rows=Array.from(universe.values(),old=>{
 const {code,name,sector}=old,hk=code.endsWith('.HK'),m=hk?'hm':'amarket',market=hk?'HKD':'CNY';
 const hkData=code==='1179.HK'?hz.row:hk?require('../'+dir+'choice-hk-20261209.json').rows.find(x=>norm(x.EM_CODE)===norm(code)):null;
 const yieldPct=hk?hkData['股息率(TTM)']:field('ay',code,date);
 const r={code,name,sector,market,southbound:old.southbound??null,yieldPct,yieldAsOf:yieldPct===null?'':date+' 收盘',
 cap:code==='1179.HK'?number(hz.hm.items[0][1]):hk?require('../'+dir+'choice-hk-cap-20261209.json').rows.find(x=>norm(x.EM_CODE)===norm(code)).cap/1e8:quote(m,code,'总市值'),pb:quote(m,code,'市净率PB'),change:field(hk?'hc':'ach',code,'2026-11-25至2026-12-09'),profitCurrency:market};
 for(const y of [23,24,25])r['ratio'+y]=field(hk?'hr':'aratios',code,'20'+y);
 for(const [i,k] of ['aprofit','a2','a3'].entries())r['profit'+(26+i)]=hk?(Number.isFinite(hkData['profit'+(26+i)])?hkData['profit'+(26+i)]/1e8:null):field(k,code,date+'(日)');
 r.pe=[26,27,28].map(y=>r.cap>0&&r['profit'+y]>0&&market===r.profitCurrency?r.cap/r['profit'+y]:null);
 r.growth27=r.profit26>0&&Number.isFinite(r.profit27)?100*(r.profit27/r.profit26-1):null;
 r.growthNote=Number.isFinite(r.profit26)&&r.profit26<=0?'非正基数':'';
 r.inclusion=code==='600754.SH'?'手动纳入':yieldPct===null?'待核验':yieldPct>=3?'达标':'未达标';
 if(code==='1179.HK')r.inclusion='研究指定观察（非港股通）';
 let payoutFraction=null;
 const assumption=payoutAssumptions[code];
 if(['600754.SH','600258.SH'].includes(code)){
   payoutFraction=0.70;
   r.payout26=70;
   r.basis='用户指定研究假设：2026E现金分红率70%。';
 }else if(assumption){
   const {unit,den,ann,lo,base,hi,note,sources}=assumption;
   const profit=den??r.profit26;
   if(!(profit>0&&ann>=0&&lo>=0&&lo<=base&&base<=hi))throw Error(code+' 分红测算输入无效');
   const ratios=[lo,base,hi].map(amount=>Math.round(100*(ann+amount)/profit));
   payoutFraction=(ann+base)/profit;
   r.payout26=ratios[1];
   r.basis=note+' 基准现金分红'+(ann+base).toFixed(2)+unit+' / Choice预测归母净利润'+profit.toFixed(2)+unit+'。';
   r.payoutRange=ratios[0]+'%–'+ratios[2]+'%';
   r.payoutSources=sources;
 }else{
   r.payout26=null;
   r.basis='未纳入本期研究预测。';
 }
 r.yield26=Number.isFinite(payoutFraction)&&r.profit26>0&&r.cap>0&&r.market===r.profitCurrency
   ? 100*payoutFraction*r.profit26/r.cap : null;
 r.payout27=null;
 r.yield27=null;
 if(r.payout26!==null && r.profit27>0 && r.profit26>0 && r.market===r.profitCurrency){
   let fraction27=0.70;
   r.basis27='研究假设：2027E延续2026E的70%分红率。';
   if(assumption){
     const plan=assumption.forecast27;
     const profit27InPlanCurrency=(assumption.den??r.profit26)*r.profit27/r.profit26;
     fraction27=plan.method==='cash'?plan.value/profit27InPlanCurrency:plan.value;
     r.basis27=plan.note+' 基准现金分红'+(fraction27*profit27InPlanCurrency).toFixed(2)+assumption.unit+' / 预计归母净利润'+profit27InPlanCurrency.toFixed(2)+assumption.unit+'。';
   }
   r.payout27=Math.round(100*fraction27);
   r.yield27=r.cap>0?100*fraction27*r.profit27/r.cap:null;
 }
 return r;
});
const output={date,retrieved:'2026-12-10',source:'Choice MCP',receipt:'choice-input-20261209.json',rows};
fs.writeFileSync(dir+date+'.json',JSON.stringify(output,null,2)+'\n');

