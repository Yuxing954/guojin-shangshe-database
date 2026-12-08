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
const headers=['公司','总市值（亿元）','股息率TTM','分红比例2023','2024','2025','2026年分红安排','年内回购或增持','PB MRQ','PB五年分位','近10日涨跌','2026E净利（亿元）','2027E净利（亿元）','2026E PE'];
let snapshot,shown=[],version=0;
function fmt(n,suffix=''){return Number.isFinite(n)?n.toFixed(2)+suffix:'—';}
function cells(r){const d=disclosures[r.code] || {ratios:[null,null,null],policy:'—'};return [r.name+' '+r.code,fmt(r.cap),fmt(r.yieldPct,'%'),...d.ratios.map(n=>fmt(n,'%')),d.policy,r.repurchase,fmt(r.pb),fmt(r.percentile,'%'),fmt(r.change,'%'),fmt(r.profit26),fmt(r.profit27),fmt(r.pe)];}
function sector(r){return r.sector || ({'002867':'珠宝零售','600729':'百货零售','605098':'教育服务'}[r.code] || '其他');}
function link(box,title,url){const a=document.createElement('a');a.href=url;a.textContent=title;a.target='_blank';a.rel='noopener';box.append(a);}
function draw(){
 shown=snapshot.rows.filter(r=>!el('sample').value||r.code===el('sample').value).sort((a,b)=>b.yieldPct-a.yieldPct);
 el('subtitle').textContent=snapshot.date+' 收盘  ·  '+shown.length+' 家样本  ·  按股息率降序';
 const body=el('report').tBodies[0];body.replaceChildren();el('sources').replaceChildren();
 for(const r of shown){
  const row=body.insertRow();
  for(const [i,value] of cells(r).entries()){const td=row.insertCell();td.textContent=i===0?r.name:value;if(i===0){const code=document.createElement('small');code.textContent=r.code;td.append(code);}}
  const box=document.createElement('p');box.textContent=r.name+'　';el('sources').append(box);
  link(box,'估值','https://data.eastmoney.com/gzfx/detail/'+r.code+'.html');link(box,'分红明细','https://data.eastmoney.com/yjfp/detail/'+r.code+'.html');
  (disclosures[r.code]?.refs || []).forEach((ref,i)=>link(box,['2023年','2024年','2025年','分红安排'][i],ref.startsWith('https:')?ref:'https://static.cninfo.com.cn/finalpage/'+ref+'.PDF'));
 }
 el('foot').textContent='来源：公司公告、东方财富数据中心　｜　行情 '+snapshot.date+'，预测取数 '+snapshot.retrieved+'。预测净利按机构预测 EPS × 总股本测算。';
 paint();
}
async function json(path){const res=await fetch('data/products/dividend/'+path+'.json',{cache:'no-cache'});if(!res.ok)throw Error();return res.json();}
function ready(ok){for(const id of ['capture','csv','png','sample'])el(id).disabled=!ok;el('sheet').hidden=el('refs').hidden=el('ledger').hidden=!ok;}
async function load(){
 const token=++version;ready(false);el('status').textContent='正在读取数据…';
 try{
  if(!el('dates').length){const dates=await json('index');el('dates').replaceChildren(...dates.map(d=>new Option(d,d)));}
  const next=await json(el('dates').value);if(token!==version)return;
  snapshot=next;el('sample').replaceChildren(new Option('全部公司',''),...next.rows.map(r=>new Option(r.name,r.code)));draw();el('status').textContent='';ready(true);
 }catch{if(token===version){el('status').textContent='读取失败。';const retry=document.createElement('button');retry.textContent='重试';retry.onclick=load;el('status').append(retry);}}
}
function save(blob,ext){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='商社红利跟踪_'+snapshot.date+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
el('dates').onchange=load;el('sample').onchange=draw;
el('csv').onclick=()=>{const lines=[['行情日期','预测取数日','行业',...headers],...shown.map(r=>[snapshot.date,snapshot.retrieved,sector(r),...cells(r)])];save(new Blob(['\ufeff'+lines.map(line=>line.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'csv');};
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
  const W = 1520, pad = 42, blue = '#104f87', ink = '#173f60';
  const widths = [137,93,106,78,78,78,214,109,81,95,104,99,99,65];
  const edges = [pad];
  for (const w of widths) edges.push(edges.at(-1) + w);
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
  label('红利资产股息率动态跟踪',pad,124,45,'#fff',true);
  label(snapshot.date+' 收盘　·　'+shown.length+' 家样本',pad,169,21,'#edf4fa');
  label('本期要点',pad,228,23,blue,true);
  const yields=shown.filter(r=>Number.isFinite(r.yieldPct)), leader=yields[0];
  const payouts=shown.filter(r=>Number.isFinite(disclosures[r.code]?.ratios[2]))
    .sort((a,b)=>disclosures[b.code].ratios[2]-disclosures[a.code].ratios[2]);
  const observations=[
    leader ? (yields.length===1?leader.name+'股息率为 '+fmt(leader.yieldPct,'%')+'。':
      '样本股息率为 '+fmt(yields.at(-1).yieldPct,'%')+' 至 '+fmt(leader.yieldPct,'%')+'，'+leader.name+'最高。') : '本期缺少可比股息率。',
    payouts.length ? payouts[0].name+' 2025 年现金分红比例为 '+fmt(disclosures[payouts[0].code].ratios[2],'%')+(payouts.length>1?'，居本期样本首位。':'。'):'本期缺少年度分红比例。'
  ];
  observations.forEach((v,i)=>{label(String(i+1).padStart(2,'0'),pad,262+i*28,16,'#738694',true);label(v,pad+38,262+i*28,19);});
  label('分行业跟踪',pad,330,23,blue,true);
  label('行业内按股息率降序排列',W-pad,330,15,'#627b8e',false,'right');
  box(pad,tableTop,gridWidth,75,blue);
  const head=(start,end,txt,y,size=16)=>label(txt,(edges[start]+edges[end])/2,y,size,'#fff',true,'center');
  const blocks=[[0,1,'公司 / 代码'],[1,2,'总市值','亿元'],[2,3,'股息率','TTM'],[3,6,'现金分红比例',['2023','2024','2025']],[6,7,'2026 年分红安排'],[7,8,'年内回购','或增持'],[8,9,'PB','MRQ'],[9,10,'PB 分位','近五年'],[10,11,'股价涨跌','近10日'],[11,13,'归母净利润测算（亿元）',['2026E','2027E']],[13,14,'PE','2026E']];
  for (const [a,b,title,sub] of blocks){
    if(a) box(edges[a],tableTop,1,75,'#5881a5');
    head(a,b,title,tableTop+(sub?23:38));
    if(Array.isArray(sub)){box(edges[a]+5,tableTop+39,edges[b]-edges[a]-10,1,'#5881a5');sub.forEach((t,i)=>head(a+i,a+i+1,t,tableTop+56,15));}
    else if(sub) head(a,b,sub,tableTop+53,15);
  }
  let y=rowsTop;
  for (const [industry,rows] of groups){
    box(pad,y,gridWidth,33,'#e8f1f8');box(pad,y,4,33,'#447eaf');label(industry,pad+12,y+17,16,blue,true);
    y+=33;
    for(const r of rows){
      const values=cells(r);
      box(edges[2],y,widths[2],64,'#fbf3dc');
      label(r.name,pad+10,y+22,19,ink,true);
      label(r.code,pad+10,y+45,14,'#647b8c');
      for(let i=1;i<values.length;i++){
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
  label('股息率按近365天已除息的税前现金股利计算。分红安排含已披露的中期方案，回购或增持状态以已核实的实施记录为准。',pad+95,footTop+25,15,'#536575');
  label('来源：公司公告、东方财富数据中心　｜　行情日期 '+snapshot.date+'　｜　预测取数 '+snapshot.retrieved+'　｜　预测净利按机构预测 EPS × 总股本测算。',pad,footTop+64,15,'#536575');
}
el('png').onclick=async()=>{
  await artwork;
  el('product').toBlob(blob=>{if(blob)save(blob,'png');},'image/png');
};
load();
