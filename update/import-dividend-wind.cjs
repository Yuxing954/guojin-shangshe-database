const fs=require('node:fs');
const data='data/products/dividend/';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const write=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const prior=read(data+'2026-12-08.json');
const directory=process.argv[2];
if(!directory)throw Error('请指定 Wind MCP 原始回包目录');
const extras=[{code:'002416.SZ',name:'爱施德',sector:'数码分销'},{code:'002867.SZ',name:'周大生',sector:'黄金珠宝'}];
const candidates=new Map([...prior.rows,...extras].map(r=>[r.code,r]));
const rows=[];
for(const [code,old] of candidates){
 const hk=code.endsWith('.HK');
 const r={code,name:old.name,sector:old.sector,market:hk?'HKD':'CNY',southbound:old.southbound??null,evidence:{},profitCurrency:hk?null:'CNY'};
 function records(kind){
  const result=[];
  for(const prefix of [code,'batch']){
   try{const response=read(directory+'/'+prefix+'-'+kind+'.json');
    for(const table of JSON.parse(response.content[0].text).data.data){
     for(const values of table.rows){
      const cells=table.columns.map((c,i)=>({...c,value:values[i]}));
      if(cells.some(c=>c.name==='Wind代码'&&c.value===code))result.push({cells,id:response._meta.requestId});
     }
    }
   }catch{/* 缺少结构化回包时保留空值 */}
  }return result;
 }
 for(const [kind,key,pattern] of [['yield','yieldPct',/股息率/],['cap','cap',/总市值/],['pb','pb',/市净率/],['growth','change',/10.*涨跌幅/]]){
  for(const {cells,id} of records(kind)){
   const field=cells.find(c=>/2026年12月9日/.test(c.name)&&pattern.test(c.name)&&Number.isFinite(c.value));
   if(!field||key==='cap'&&(field.unit!=='亿元'||hk&&!cells.some(c=>/币种/.test(c.name)&&c.value==='HKD')))continue;
   r[key]=field.value;r.evidence[key]=[id,field.name,field.unit];break;
  }
 }
 for(const {cells,id} of records('ratios')){
  const year=cells.find(c=>c.name==='年份')?.value;
  const cash=cells.find(c=>/现金分红总额/.test(c.name)&&c.unit==='万人民币元');
  const profit=cells.find(c=>/归母净利润$/.test(c.name)&&!/季度/.test(c.name));
  if(![2023,2024,2025].includes(year)||!Number.isFinite(cash?.value)||!(profit?.value>0)||!cells.some(c=>/记账本位币/.test(c.name)&&c.value==='CNY'))continue;
  const scale={'亿元':10000,'百万元':100,'万元':1}[profit.unit];
  if(scale && (!Number.isFinite(old['ratio'+String(year).slice(-2)]) || Math.abs(100*cash.value/(profit.value*scale)-old['ratio'+String(year).slice(-2)])<3)){const key='ratio'+String(year).slice(-2);r[key]=100*cash.value/(profit.value*scale);r.evidence[key]=[id,cash.value,cash.unit,profit.value,profit.unit];}
 }
 for(const {cells,id} of records('profits')){
  for(const y of [2026,2027,2028]){
   const f=cells.find(c=>c.name.includes(String(y)+'年')&&c.name.includes('归母净利润')&&c.name.includes('12月9日')&&c.name.endsWith('归母净利润')&&c.name.replace('2026年12月9日','').includes(y+'年'));
   if(!f||!Number.isFinite(f.value)||f.unit!=='亿元'||!cells.some(c=>c.name===f.name+'.预测年度'&&c.value===y))continue;
   const currency=cells.find(c=>/记账本位币/.test(c.name))?.value??(hk?null:'CNY');
   if(currency){r.profitCurrency=currency;r['profit'+(y-2000)]=f.value;r.evidence['profit'+(y-2000)]=[id,f.name,f.unit];}
  }
 }
  const singleYield={'002867.SZ':6.7839,'002416.SZ':7.3638};
 if(r.yieldPct==null&&code in singleYield){r.yieldPct=singleYield[code];r.evidence.yieldPct=['Wind MCP get_stock_fundamentals 单证券查询','2026年12月9日股息率','%'];}
 r.pe=[26,27,28].map(y=>r.cap>0&&r['profit'+y]>0&&r.market===r.profitCurrency?r.cap/r['profit'+y]:null);
 r.growth27=r.profit26>0&&Number.isFinite(r.profit27)?100*(r.profit27/r.profit26-1):null;
 r.growthNote=r.profit26<=0?'非正基数':'';
 if(['600754.SH','600258.SH'].includes(code)){r.payout26=70;r.basis='用户指定研究假设';}
 else if([r.ratio23,r.ratio24,r.ratio25].every(Number.isFinite)){
 r.payout26=Math.round([r.ratio23,r.ratio24,r.ratio25].sort((a,b)=>a-b)[1]);r.basis='2023–2025年实际分红比例中位数取整；公司政策待核';}
 else r.basis='历史分红或政策依据待核';
 r.inclusion=code==='600754.SH'?'手动纳入':r.yieldPct==null?'待核验':r.yieldPct>=3?'达标':'未达标';
 r.yieldAsOf=r.yieldPct==null?'':'2026-12-09 收盘';
 rows.push(r);
}
write(data+'2026-12-09.json',{date:'2026-12-09',retrieved:'2026-12-10',source:'Wind MCP',rows});
write(data+'index.json',[...new Set(['2026-12-09',...read(data+'index.json')])].sort().reverse());

