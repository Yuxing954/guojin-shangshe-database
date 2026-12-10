const fs = require('node:fs');
const dir = 'data/products/dividend/';
const input = require('../'+dir+'choice-input-20261209.json');
const prior = require('../'+dir+'2026-12-08.json');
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
 const ratios=[r.ratio23,r.ratio24,r.ratio25].filter(Number.isFinite);
 if(['600754.SH','600258.SH'].includes(code)){r.payout26=70;r.basis='用户指定研究假设';}
 else if(ratios.length && ratios.every(x=>x>=0)){
 const ordered=ratios.slice().sort((a,b)=>a-b), mid=Math.floor(ordered.length/2);
 r.payout26=Math.round(ordered.length%2?ordered[mid]:(ordered[mid-1]+ordered[mid])/2);
 r.basis='2023–2025财年有效现金分红比例中位数取整（'+ratios.map(x=>x.toFixed(1)+'%').join('、')+'）；历史外推，未采用政策下限';
 }else{r.payout26=null;r.basis='历史比例不足或含负基数';}
 if(input.notices[name])r.notice=input.notices[name];
 r.inclusion=code==='600754.SH'?'手动纳入':yieldPct===null?'待核验':yieldPct>=3?'达标':'未达标';
 if(code==='1179.HK'){
   r.inclusion='研究指定观察（非港股通）';
   r.payout26=90;
   r.basis='研究预测沿用2025财年约90%的现金分红水平；三年25亿美元回报计划涵盖股息及回购，2026年8月已宣派2.75亿美元现金股息，计划未规定年度现金分红率。';
   r.notice={title:'2026年中期业绩及现金股息公告',url:'https://pdf.dfcfw.com/pdf/H2_AN202608171828055135_1.PDF'};
 }
 return r;
});
const output={date,retrieved:'2026-12-10',source:'Choice MCP',receipt:'choice-input-20261209.json',rows};
fs.writeFileSync(dir+date+'.json',JSON.stringify(output,null,2)+'\n');

