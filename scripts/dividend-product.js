'use strict';
const el=id=>document.getElementById(id);
const disclosures={
  "600729": {
    "ratios": [
      45.63,
      45.64,
      40.02
    ],
    "policy": "满足条件时≥可分配利润30%",
    "refs": [
      "2025-04-19/1223152819",
      "2025-04-19/1223152819",
      "2026-08-25/1225496525",
      "2026-06-13/1225368448"
    ]
  },
  "605098": {
    "ratios": [
      96.85,
      99.47,
      93.05
    ],
    "policy": "三季度每10股派8元",
    "refs": [
      "https://money.finance.sina.com.cn/corp/view/vCB_AllBulletinDetail.php?id=9976660&stockid=605098",
      "2025-04-15/1223094441",
      "2026-04-15/1225102683",
      "2026-10-27/1225622692"
    ]
  },
  "002867": {
    "ratios": [
      78.35575547733707,
      102.08831275125097,
      88.55
    ],
    "policy": "中期每10股派1.60元",
    "refs": [
      "2024-04-26/1219830503",
      "2025-04-29/1223370726",
      "2026-04-29/1225232114",
      "2026-08-26/1225502244"
    ]
  }
};
const headers=['公司','总市值（亿元）','股息率TTM','分红比例2023','2024','2025','2026年分红安排','年内回购或增持','PB MRQ','PB五年分位','近10日涨跌','2026E净利（亿元）','2027E净利（亿元）','2026E PE（倍）','2027E PE（倍）','2028E PE（倍）'];
const groupsSpec=[[0,1,'公司 / 代码'],[1,2,'总市值','亿／币种'],[2,3,'股息率','TTM'],[3,6,'现金分红比例',['2023','2024','2025']],[6,7,'2026 年分红安排'],[7,8,'年内回购','或增持'],[8,9,'PB','MRQ'],[9,10,'PB 分位','近五年'],[10,11,'股价涨跌','近10日'],[11,13,'预测归母净利（亿）',['2026E','2027E']],[13,16,'Wind 一致预测 PE（倍）',['2026E','2027E','2028E']]];
let snapshot,shown=[],active=[],version=0;

function configureColumns(){
 const samples=snapshot.rows.map(cells);
 active=headers.map((_,i)=>i).filter(i=>samples.filter(row=>row[i]==='—'||row[i]==='待核实').length*2<=samples.length);
 const head=el('report').tHead;head.replaceChildren();
 const top=head.insertRow(), bottom=head.insertRow();
 const add=(row,title,span,down)=>{
   const th=document.createElement('th');th.textContent=title;th.colSpan=span;th.rowSpan=down;
   th.scope=span>1?'colgroup':'col';row.append(th);
 };
 for(const [a,b,title,sub] of groupsSpec){
   const visible=active.filter(i=>i>=a&&i<b);
   if(!visible.length)continue;
   if(Array.isArray(sub)){
     add(top,title,visible.length,1);
     visible.forEach(i=>add(bottom,sub[i-a],1,1));
   }else add(top,[title,sub].filter(Boolean).join(' '),1,2);
 }
}
let directory=[];
const disclosure = r => disclosures[r.code.split('.')[0]];
function preparePool(){
  directory=snapshot.rows.map(row=>({...row,row}));
  const options=items=>[new Option('全部行业',''),...Array.from(new Set(items)).sort((a,b)=>a.localeCompare(b,'zh-CN')).map(s=>new Option(s,s))];
  el('poolIndustry').replaceChildren(...options(directory.map(c=>c.sector)));
  el('industry').replaceChildren(...options(snapshot.rows.map(sector)));
  setSamples();
}
function eligible(r){ return el('rangePool').value==='all'||(Number.isFinite(r.yieldPct)&&r.yieldPct>=3); }
function setSamples(){
  const subset=snapshot.rows.filter(r=>eligible(r)&&(!el('industry').value || sector(r)===el('industry').value));
  el('sample').replaceChildren(new Option('全部公司',''),...subset.map(r=>new Option(r.name,r.code)));
}
function listPool(){
  const query=el('companyQuery').value.trim().toLowerCase(), industry=el('poolIndustry').value, status=el('poolStatus').value;
  const hits=directory.filter(c=>(!industry||c.sector===industry)&&(!status||(status==='tracked')===Boolean(c.row))&&
    [c.name,c.code,c.row?.name,...(c.aliases||[])].some(v=>v?.toLowerCase().includes(query)))
    .sort((a,b)=>Number(Boolean(b.row))-Number(Boolean(a.row))||(b.row?.yieldPct??-1)-(a.row?.yieldPct??-1)||a.name.localeCompare(b.name,'zh-CN'));
  el('poolCount').textContent=hits.length+' 家公司 · 本期已跟踪 '+hits.filter(c=>c.row).length+' 家';
  el('poolList').replaceChildren();
  for(const c of hits){
    const entry=document.createElement('div');entry.className='pool-entry';
    const title=document.createElement('div'), name=document.createElement('strong'), meta=document.createElement('small');
    name.textContent=c.row?.name||c.name;meta.textContent=c.code+' · '+c.sector;title.append(name,meta);
    const yieldText=document.createElement('span');yieldText.textContent=c.row?'股息率 '+fmt(c.row.yieldPct,'%'):'暂无本期数据';
    entry.append(title,yieldText);
    if(c.row){
      const open=document.createElement('button');open.textContent='查看跟踪';
      open.onclick=()=>{el('rangePool').value='all';el('industry').value='';setSamples();el('sample').value=c.row.code;draw();el('pool').close();};entry.append(open);
    }else{
      const quote=document.createElement('a');quote.textContent='查看行情';quote.href='quotes.html?symbol='+encodeURIComponent(c.code);entry.append(quote);
    }
    el('poolList').append(entry);
  }
  if(!hits.length)el('poolList').textContent='没有匹配的公司';
}
el('openPool').onclick=()=>{listPool();el('pool').showModal();el('companyQuery').focus();};
el('pool').addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();el('pool').close();}
});
el('companyQuery').oninput=listPool;el('poolIndustry').onchange=listPool;el('poolStatus').onchange=listPool;
el('rangePool').onchange=el('industry').onchange=()=>{setSamples();draw();};
function fmt(n,suffix=''){return Number.isFinite(n)?n.toFixed(2)+suffix:'—';}
function cells(r){
 const d=disclosure(r), ratios=d?.ratios || [r.ratio23,r.ratio24,r.ratio25];
 const cap=Number.isFinite(r.cap)?fmt(r.cap)+' '+(r.market || 'CNY'):'—';
 const profit=n=>Number.isFinite(n)?fmt(n)+(r.profitCurrency&&r.profitCurrency!=='CNY'?' '+r.profitCurrency:''):'—';
 return [r.name+' '+r.code,cap,fmt(r.yieldPct,'%'),...ratios.map(n=>fmt(n,'%')),d?.policy || r.distribution || '—',r.repurchase || '—',fmt(r.pb),fmt(r.percentile,'%'),fmt(r.change,'%'),profit(r.profit26),profit(r.profit27),...(Array.isArray(r.pe)?r.pe:[r.pe,null,null]).map(n=>fmt(n))];
}
function sector(r){return r.sector || ({'002867':'珠宝零售','600729':'百货零售','605098':'教育服务'}[r.code] || '其他');}
function link(box,title,url){const a=document.createElement('a');a.href=url;a.textContent=title;a.target='_blank';a.rel='noopener';box.append(a);}
function draw(){
 shown=snapshot.rows.filter(r=>eligible(r)&&(!el('industry').value||sector(r)===el('industry').value)&&(!el('sample').value||r.code===el('sample').value)).sort((a,b)=>(b.yieldPct??-Infinity)-(a.yieldPct??-Infinity));
 el('subtitle').textContent=snapshot.date+' 收盘  ·  '+shown.length+' 家样本  ·  按股息率降序';
 const body=el('report').tBodies[0];body.replaceChildren();el('sources').replaceChildren();
 for(const r of shown){
  const row=body.insertRow();
  const values=cells(r);
  for(const i of active){const value=values[i];const td=row.insertCell();td.textContent=i===0?r.name:value;if(i===6||i===7)td.className='div-text';if(i===0){const code=document.createElement('small');code.textContent=r.code;td.append(code);}}
  const box=document.createElement('p');box.textContent=r.name+'　';el('sources').append(box);
  if(/\.(SH|SZ)$/.test(r.code))link(box,'分红明细','https://data.eastmoney.com/yjfp/detail/'+r.code.split('.')[0]+'.html');
  (disclosure(r)?.refs || []).forEach((ref,i)=>link(box,['2023年','2024年','2025年','分红安排'][i],ref.startsWith('https:')?ref:'https://static.cninfo.com.cn/finalpage/'+ref+'.PDF'));
 }
 el('foot').textContent='来源：Wind、公司公告、东方财富数据中心　｜　行情 '+snapshot.date+'，预测取数 '+snapshot.retrieved+'。蜜雪集团股息率按 Wind 港元特别股息与收盘价计算。';
 if(!shown.length){ready(true);for(const id of ['capture','csv','png'])el(id).disabled=true;el('status').textContent='该行业没有符合条件的公司。';return;}
 ready(true);el('status').textContent='';paint();
}
async function json(path){const res=await fetch('data/products/dividend/'+path+'.json',{cache:'no-cache'});if(!res.ok)throw Error();return res.json();}
function ready(ok){for(const id of ['capture','csv','png','sample','industry','openPool','rangePool'])el(id).disabled=!ok;el('sheet').hidden=el('refs').hidden=el('ledger').hidden=!ok||!shown.length;}
async function load(){
 const token=++version;ready(false);el('status').textContent='正在读取数据…';
 try{
  if(!el('dates').length){const dates=await json('index');el('dates').replaceChildren(...dates.map(d=>new Option(d,d)));}
  const next=await json(el('dates').value);if(token!==version)return;
  snapshot=next;configureColumns();preparePool();draw();
 }catch{if(token===version){el('status').textContent='读取失败。';const retry=document.createElement('button');retry.textContent='重试';retry.onclick=load;el('status').append(retry);}}
}
function save(blob,ext){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='商社红利跟踪_'+snapshot.date+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
el('dates').onchange=load;el('sample').onchange=draw;
el('csv').onclick=()=>{const lines=[['行情日期','预测取数日','行业',...active.map(i=>headers[i])],...shown.map(r=>{const values=cells(r);return [snapshot.date,snapshot.retrieved,sector(r),...active.map(i=>values[i])];})];save(new Blob(['\ufeff'+lines.map(line=>line.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'csv');};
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
  if (snapshot) paint();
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
  const widths = [137,125,106,78,78,78,182,109,81,95,104,99,99,80,80,80];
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
  label('红利资产股息率与三年估值跟踪',pad,124,45,'#fff',true);
  label(snapshot.date+' 收盘　·　年度策略覆盖及茶饮样本　·　'+(el('rangePool').value==='all'?'全部股息率':'股息率 TTM ≥ 3%')+'　·　'+shown.length+' 家',pad,169,21,'#edf4fa');
  label('本期要点',pad,228,23,blue,true);
  const yields=shown.filter(r=>Number.isFinite(r.yieldPct)), leader=yields[0];
  const payouts=shown.filter(r=>Number.isFinite((disclosure(r)?.ratios[2]??r.ratio25)))
    .sort((a,b)=>(disclosure(b)?.ratios[2]??b.ratio25)-(disclosure(a)?.ratios[2]??a.ratio25));
  const observations=[
    leader ? (yields.length===1?leader.name+'股息率为 '+fmt(leader.yieldPct,'%')+'。':
      '样本股息率为 '+fmt(yields.at(-1).yieldPct,'%')+' 至 '+fmt(leader.yieldPct,'%')+'，'+leader.name+'最高。') : '本期缺少可比股息率。',
    shown.length>1 ? '本期共覆盖 '+groups.size+' 个行业，'+Array.from(groups).sort((a,b)=>b[1].length-a[1].length)[0][0]+'入选 '+Math.max(...Array.from(groups.values(),rows=>rows.length))+' 家。' : payouts.length ? payouts[0].name+' 2025 年现金分红比例为 '+fmt(disclosure(payouts[0])?.ratios[2]??payouts[0].ratio25,'%')+(payouts.length>1?'，居已核实该指标的样本首位。':'。'):'本期缺少年度分红比例。'
  ];
  observations.forEach((v,i)=>{label(String(i+1).padStart(2,'0'),pad,262+i*28,16,'#738694',true);label(v,pad+38,262+i*28,19);});
  label('分行业跟踪',pad,330,23,blue,true);
  label('行业内按股息率降序排列',W-pad,330,15,'#627b8e',false,'right');
  box(pad,tableTop,gridWidth,75,blue);
  const head=(start,end,txt,y,size=16)=>label(txt,(edges[start]+edges[end])/2,y,size,'#fff',true,'center');
  for (const [a,b,title,sub] of groupsSpec){
    if(edges[a]===edges[b])continue;
    if(a) box(edges[a],tableTop,1,75,'#5881a5');
    head(a,b,title,tableTop+(sub?23:38));
    if(Array.isArray(sub)){box(edges[a]+5,tableTop+39,edges[b]-edges[a]-10,1,'#5881a5');sub.forEach((t,i)=>{if(active.includes(a+i))head(a+i,a+i+1,t,tableTop+56,15);});}
    else if(sub) head(a,b,sub,tableTop+53,15);
  }
  let y=rowsTop;
  for (const [industry,rows] of groups){
    box(pad,y,gridWidth,33,'#e8f1f8');box(pad,y,4,33,'#447eaf');label(industry,pad+12,y+17,16,blue,true);
    y+=33;
    for(const r of rows){
      const values=cells(r);
      box(edges[2],y,edges[3]-edges[2],64,'#fbf3dc');
      box(edges[13],y,edges[16]-edges[13],64,'#edf5fb');
      label(r.name,pad+10,y+22,19,ink,true);
      label(r.code,pad+10,y+45,14,'#647b8c');
      for(const i of active.slice(1)){
        const cx=(edges[i]+edges[i+1])/2;
        if(i===6 || i===7) { label(values[i],cx,y+32,i===6?15:16,values[i]==='待核实'?'#647b8c':ink,false,'center');continue; }
        const change=i===10;
        const color=change && r.change>0?'#ac3b40':change && r.change<0?'#217460':ink;
        const val=change && r.change>0?'+'+values[i]:values[i];
        label(val,edges[i+1]-10,y+32,i===2?23:17,color,i===2||change,'right');
      }
      y+=64;box(pad,y-1,gridWidth,1,'#d8e2ea');
    }
  }
  box(0,footTop,W,H-footTop,'#f4f5f6');box(0,footTop,W,3,'#e9e1bf');
  label('数据口径',pad,footTop+25,16,'#766a40',true);
  label('股息率 TTM 和预测 PE 取自 Wind。市值按所示币种列示；「—」表示缺少对应口径的数据。',pad+95,footTop+25,15,'#536575');
  label('来源：公司公告、东方财富数据中心　｜　行情日期 '+snapshot.date+'　｜　预测取数 '+snapshot.retrieved+'　｜　预测净利按机构预测 EPS × 总股本测算。',pad,footTop+64,15,'#536575');
}
el('png').onclick=async()=>{
  await artwork;
  el('product').toBlob(blob=>{if(blob)save(blob,'png');},'image/png');
};
load();
