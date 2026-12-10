'use strict';
const el=id=>document.getElementById(id);
const headers=['公司','基准总市值（亿/原币）','股息率TTM','2026E股息率（研究预测）','2027E股息率（研究预测）','2023分红比例','2024分红比例','2025分红比例','市净率PB','近10日涨跌','2026E归母净利（亿）','2027E归母净利（亿）','2028E归母净利（亿）','2026E PE（倍）','2027E PE（倍）','2028E PE（倍）','2026E现金分红率（研究预测）','2027E现金分红率（研究预测）','2027E归母净利同比'];
const choice=()=>snapshot?.source==='Choice MCP';
function columnGroups(){return [[0,1,'公司 / 代码'],[1,2,'基准总市值',snapshot.date.slice(5)+' · 亿'],[2,5,'股息率',['TTM','2026E','2027E']],[5,8,'现金分红比例',['2023','2024','2025']],[8,9,'市净率','PB'],[9,10,'股价涨跌','近10日'],[10,13,choice()?'Choice 一致预测归母净利（亿）':'Wind 一致预测归母净利（亿）',['2026E','2027E','2028E']],[13,16,'Choice 预测 PE（倍）',['2026E','2027E','2028E']],...(choice()?[[16,18,'分红率预测',['2026E','2027E']],[18,19,'利润增速','2027E']]:[])];}
let snapshot, universe=[], shown=[], active=[], version=0;
const minYield=3;
const byYield=(a,b)=>b.yieldPct-a.yieldPct||a.code.localeCompare(b.code);
const isAshare=row=>/^(?:\d{6})(?:\.(?:SH|SZ|BJ))?$/.test(row.code);

function configureColumns(){
 const samples=universe.map(cells);
 active=choice()?headers.map((_,i)=>i):headers.slice(0,16).map((_,i)=>i).filter(i=>i!==3&&i!==4&&i!==12&&samples.filter(row=>row[i]==='—'||row[i]==='待核实').length*2<=samples.length);
 const head=el('report').tHead;head.replaceChildren();
 const top=head.insertRow(), bottom=head.insertRow();
 const add=(row,title,span,down)=>{
   const th=document.createElement('th');th.textContent=title;th.colSpan=span;th.rowSpan=down;
   th.scope=span>1?'colgroup':'col';row.append(th);
 };
 for(const [a,b,title,sub] of columnGroups()){
   const visible=active.filter(i=>i>=a&&i<b);
   if(!visible.length)continue;
   if(Array.isArray(sub)){
     add(top,title,visible.length,1);
     visible.forEach(i=>add(bottom,sub[i-a],1,1));
   }else add(top,[title,sub].filter(Boolean).join(' '),1,2);
 }
}
function rankUniverse(rows){
  const groups=new Map();
  for(const row of rows){
    if(!(choice()&&row.inclusion==='手动纳入')&&(!Number.isFinite(row.yieldPct)||row.yieldPct<minYield))continue;
    const name=sector(row);
    if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push(row);
  }
  const ranked=Array.from(groups,([name,group])=>({
    name,
    count:group.filter(isAshare).length,
    rows:group.sort(byYield)
  }));
  ranked.sort((a,b)=>b.count-a.count||b.rows[0].yieldPct-a.rows[0].yieldPct||a.name.localeCompare(b.name,'zh-CN'));
  return ranked.flatMap(group=>group.rows);
}
function preparePool(){
  const sectors=[...new Set(universe.map(sector))];
  for(const id of ['industry','poolIndustry']){
    el(id).replaceChildren(new Option('全部行业',''),...sectors.map(name=>new Option(name,name)));
  }
  setSamples();
}
function setSamples(){
  const industry=el('industry').value;
  const subset=universe.filter(row=>!industry||sector(row)===industry);
  el('sample').replaceChildren(new Option('全部入选公司',''),...subset.map(r=>new Option(r.name,r.code)));
}
function listPool(){
  const query=el('companyQuery').value.trim().toLowerCase();
  const industry=el('poolIndustry').value;
  const hits=universe.filter(row=>(!industry||sector(row)===industry)&&
    [row.name,row.code].some(value=>value.toLowerCase().includes(query)));
  el('poolCount').textContent=hits.length+' 家公司';
  const list=el('poolList');
  list.replaceChildren();
  for(const row of hits){
    const entry=document.createElement('div');entry.className='pool-entry';
    const title=document.createElement('div'), name=document.createElement('strong'), meta=document.createElement('small');
    name.textContent=row.name;meta.textContent=row.code+' · '+sector(row);title.append(name,meta);
    const yieldText=document.createElement('span');yieldText.textContent='股息率 '+fmt(row.yieldPct,'%');
    const open=document.createElement('button');open.textContent='查看跟踪';
    open.onclick=()=>{el('industry').value=sector(row);setSamples();el('sample').value=row.code;draw();el('pool').close();};
    entry.append(title,yieldText,open);list.append(entry);
  }
  if(!hits.length)list.textContent='没有匹配的公司';
}
el('openPool').onclick=()=>{listPool();el('pool').showModal();el('companyQuery').focus();};
el('pool').addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();el('pool').close();}
});
el('companyQuery').oninput=listPool;el('poolIndustry').onchange=listPool;
el('industry').onchange=()=>{setSamples();draw();};
function fmt(n,suffix=''){return Number.isFinite(n)?n.toFixed(2)+suffix:'—';}
function cells(r){
 const amount=(n,currency)=>Number.isFinite(n)?fmt(n)+' '+currency:'—';
 return [r.name+' '+r.code,amount(r.cap,r.market),fmt(r.yieldPct,'%'),fmt(r.yield26,'%'),fmt(r.yield27,'%'),
  ...[r.ratio23,r.ratio24,r.ratio25].map(n=>fmt(n,'%')),fmt(r.pb),fmt(r.change,'%'),
  amount(r.profit26,r.profitCurrency),amount(r.profit27,r.profitCurrency),amount(r.profit28,r.profitCurrency),...r.pe.map(n=>Number.isFinite(n)?fmt(n):'N/A'),fmt(r.payout26,'%'),fmt(r.payout27,'%'),Number.isFinite(r.growth27)?fmt(r.growth27,'%'):(r.growthNote||'N/A')];
}
function sector(r){return r.sector || ({'002867':'珠宝零售','600729':'百货零售','605098':'教育服务'}[r.code] || '其他');}
function draw(){
 shown=universe.filter(r=>(!el('industry').value||sector(r)===el('industry').value)&&(!el('sample').value||r.code===el('sample').value));
 el('subtitle').textContent='基准日 '+snapshot.date+' · '+shown.length+' 家';
 const body=el('report').tBodies[0];body.replaceChildren();
 for(const r of shown){
  const row=body.insertRow();
  const values=cells(r);
  for(const i of active){const value=values[i];const td=row.insertCell();td.textContent=i===0?r.name:value;if(i===16)td.title=r.basis||'';if(i===17)td.title=r.basis27||'';if((i>=2&&i<=4))td.className='div-yield';if(i===0){const code=document.createElement('small');code.textContent=r.code;td.append(code);}}

 }
 el('foot').textContent=choice()?'Choice MCP · 分红率预测为研究假设；缺失项见 CSV。':'来源：Choice MCP，Wind（预测归母净利润）。';
 if(!shown.length){ready(true);for(const id of ['capture','csv','png'])el(id).disabled=true;el('status').textContent='没有股息率 TTM ≥ '+minYield+'% 的公司。';return;}
 ready(true);el('status').textContent=shown.length+' 家公司';paint();
}
async function json(path){const res=await fetch('data/products/dividend/'+path+'.json',{cache:'no-cache'});if(!res.ok)throw Error();return res.json();}
function ready(ok){for(const id of ['capture','csv','png','sample','industry','openPool'])el(id).disabled=!ok;el('sheet').hidden=el('refs').hidden=el('ledger').hidden=!ok||!shown.length;}
async function load(){
 const token=++version;ready(false);el('status').textContent='正在读取数据…';
 try{
  if(!el('dates').length){const dates=await json('index');el('dates').replaceChildren(...dates.map(d=>new Option(d,d)));}
  const next=await json(el('dates').value);if(token!==version)return;
  snapshot=next;el('windRefs').hidden=!choice();el('legacyRefs').hidden=choice();el('pending').textContent=choice()?'股息率待核：'+next.rows.filter(r=>r.inclusion==='待核验').map(r=>r.name).join('、'):'';universe=rankUniverse(snapshot.rows.filter(row=>isAshare(row)||row.inclusion==='研究指定观察（非港股通）'||row.southbound?.sh||row.southbound?.sz));configureColumns();preparePool();draw();
 }catch{if(token===version){el('status').textContent='读取失败。';const retry=document.createElement('button');retry.textContent='重试';retry.onclick=load;el('status').append(retry);}}
}
function save(blob,ext){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='商社红利跟踪_'+snapshot.date+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
el('dates').onchange=load;el('sample').onchange=draw;
el('csv').onclick=()=>{const lines=[['基准行情日','股息率时间','PE取数日',choice()?'Choice盈利预测时点':'Wind盈利预测时点','行业',...active.map(i=>headers[i]),'2026E分红预测依据','2027E分红预测依据','2026E分红率情景区间','预测参考公告','入选口径'],...shown.map(r=>{const values=cells(r);return [snapshot.date,r.yieldAsOf,choice()?snapshot.date:snapshot.retrieved,snapshot.date,sector(r),...active.map(i=>values[i]),r.basis||'',r.basis27||'',r.payoutRange||'',(r.payoutSources||[]).map(s=>s.title+' '+s.url).join(' | '),r.inclusion||''];})];save(new Blob(['\ufeff'+lines.map(line=>line.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'csv');};
function capture(on){document.body.classList.toggle('div-capture',on);el('back').hidden=!on;}
el('capture').onclick=()=>capture(true);el('back').onclick=()=>capture(false);document.addEventListener('keydown',e=>{if(e.key==='Escape')capture(false);});

const loadImage = path => new Promise(resolve => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = 'scripts/assets/hotel-weekly/' + path + '.png';
});
let logo, banner;
const artwork = Promise.all([loadImage('logo'), loadImage('title'), document.fonts.ready]).then(images => {
  [logo, banner] = images;
  if (shown.length) paint();
});

function paint() {
  const canvas = el('product'), ctx = canvas.getContext('2d');
  const groups = new Map();
  for (const r of shown) {
    const name = sector(r);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(r);
  }
  const pad = 42, blue = '#104f87', ink = '#173f60';
  const widths = [137,137,110,110,110,80,80,80,85,106,132,132,132,80,80,80,115,115,106];
  const edges = [pad];
  widths.forEach((w,i)=>edges.push(edges.at(-1)+(active.includes(i)?w:0)));
  const W=edges.at(-1)+pad;
  const gridWidth = edges.at(-1) - pad;
  const tableTop = 351, rowsTop = tableTop + 75;
  const footTop = rowsTop + groups.size * 33 + shown.length * 64 + 17;
  const H = footTop + 95;
  canvas.width = W * 2; canvas.height = H * 2;
  ctx.scale(2,2);
  function box(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
  function label(value,x,y,size,color=ink,bold=false,align='left'){
    ctx.font=(bold?'700 ':'400 ')+size+'px "Microsoft YaHei",sans-serif';
    ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(value,x,y);
  }
  box(0,0,W,H,'#fff');
  if (logo) ctx.drawImage(logo,pad,15,210,47);
  else label('国金证券',pad,40,28,blue,true);
  label('国金商社研究',W-pad,40,21,blue,true,'right');
  box(0,78,W,119,blue);
  if (banner) ctx.drawImage(banner,0,78,W,119);
  label('红利资产股息率、分红与三年估值跟踪',pad,124,45,'#fff',true);
  label((shown.some(r=>r.code==='1179.HK')?'A 股、港股通及指定观察':'A 股及港股通')+'　·　'+shown.length+' 家　·　基准日 '+snapshot.date,pad,169,21,'#edf4fa');
  label('本期要点',pad,228,23,blue,true);
  const yields=shown.filter(r=>Number.isFinite(r.yieldPct)).sort(byYield), leader=yields[0];
  const payouts=shown.filter(r=>Number.isFinite(r.ratio25))
    .sort((a,b)=>b.ratio25-a.ratio25);
  const observations=[
    leader ? (yields.length===1?leader.name+'股息率为 '+fmt(leader.yieldPct,'%')+'。':
      '样本股息率为 '+fmt(yields.at(-1).yieldPct,'%')+' 至 '+fmt(leader.yieldPct,'%')+'，'+leader.name+'最高。') : '本期缺少可比股息率。',
    choice()?'锦江酒店、首旅酒店 2026E 现金分红率研究假设均为 70%。':shown.length>1 ? '本期共覆盖 '+groups.size+' 个行业，'+Array.from(groups).sort((a,b)=>b[1].length-a[1].length)[0][0]+'入选 '+Math.max(...Array.from(groups.values(),rows=>rows.length))+' 家。' : payouts.length ? payouts[0].name+' 2025 年现金分红比例为 '+fmt(payouts[0].ratio25,'%')+(payouts.length>1?'，居已核实该指标的样本首位。':'。'):'本期缺少年度分红比例。'
  ];
  observations.forEach((v,i)=>{label(String(i+1).padStart(2,'0'),pad,262+i*28,16,'#738694',true);label(v,pad+38,262+i*28,19);});
  label('分行业跟踪',pad,330,23,blue,true);
  label('行业按入选 A 股家数降序 · 行业内按股息率降序',W-pad,330,15,'#627b8e',false,'right');
  box(pad,tableTop,gridWidth,75,blue);
  const head=(start,end,txt,y,size=16)=>label(txt,(edges[start]+edges[end])/2,y,size,'#fff',true,'center');
  for (const [a,b,title,sub] of columnGroups()){
    if(edges[a]===edges[b])continue;
    if(a) box(edges[a],tableTop,1,75,'#5881a5');
    head(a,b,title,tableTop+(sub?23:38));
    if(Array.isArray(sub)){box(edges[a]+5,tableTop+39,edges[b]-edges[a]-10,1,'#5881a5');sub.forEach((t,i)=>{if(active.includes(a+i))head(a+i,a+i+1,t,tableTop+56,15);});}
    else if(sub) head(a,b,sub,tableTop+53,15);
  }
  let y=rowsTop;
  for (const [industry,rows] of groups){
    box(pad,y,gridWidth,33,'#e8f1f8');box(pad,y,4,33,'#447eaf');label(industry+' · A 股 '+rows.filter(isAshare).length+' 家',pad+12,y+17,16,blue,true);
    y+=33;
    for(const r of rows){
      const values=cells(r);
      box(edges[2],y,edges[5]-edges[2],64,'#fbf3dc');
      box(edges[13],y,edges[16]-edges[13],64,'#edf5fb');
      label(r.name,pad+10,y+22,19,ink,true);
      label(r.code,pad+10,y+45,14,'#647b8c');
      for(const i of active.slice(1)){
        const change=i===9;
        const color=change && r.change>0?'#ac3b40':change && r.change<0?'#217460':ink;
        const val=change && r.change>0?'+'+values[i]:values[i];
        label(val,edges[i+1]-10,y+32,(i>=2&&i<=4)?23:17,color,(i>=2&&i<=4)||change,'right');
      }
      y+=64;box(pad,y-1,gridWidth,1,'#d8e2ea');
    }
  }
  box(0,footTop,W,H-footTop,'#f4f5f6');box(0,footTop,W,3,'#e9e1bf');
  label('数据口径',pad,footTop+25,16,'#766a40',true);
  label(choice()?'Choice MCP · 行情与一致预测截至 2026-12-09；未核实数据留空。':'股息率：A 股 12/09 收盘，港股 12/10 午间。PB、区间涨跌和 Wind 盈利预测基准日为 '+snapshot.date+'。',pad+95,footTop+25,15,'#536575');
  label(choice()?'PE 按同日同币种总市值 / 归母净利润；预测分红率为研究假设。':'来源：Choice MCP；预测归母净利润取自 Wind。港股市值按未复权收盘价 × 已发行普通股计算；PE 取数日 '+snapshot.retrieved+'。',pad,footTop+64,15,'#536575');
}
el('png').onclick=async()=>{
  await artwork;
  el('product').toBlob(blob=>{if(blob)save(blob,'png');},'image/png');
};
load();
