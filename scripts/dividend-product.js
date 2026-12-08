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
function cells(r){const d=disclosures[r.code];return [r.name+' '+r.code,fmt(r.cap),fmt(r.yieldPct,'%'),...d.ratios.map(n=>fmt(n,'%')),d.policy,r.repurchase,fmt(r.pb),fmt(r.percentile,'%'),fmt(r.change,'%'),fmt(r.profit26),fmt(r.profit27),fmt(r.pe)];}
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
  disclosures[r.code].refs.forEach((ref,i)=>link(box,['2023年','2024年','2025年','分红安排'][i],ref.startsWith('https:')?ref:'https://static.cninfo.com.cn/finalpage/'+ref+'.PDF'));
 }
 el('foot').textContent='来源：公司公告、东方财富数据中心　｜　行情 '+snapshot.date+'，预测取数 '+snapshot.retrieved+'。预测净利按机构预测 EPS × 总股本测算。';
}
async function json(path){const res=await fetch('data/products/dividend/'+path+'.json',{cache:'no-cache'});if(!res.ok)throw Error();return res.json();}
function ready(ok){for(const id of ['capture','csv','png','sample'])el(id).disabled=!ok;el('sheet').hidden=el('refs').hidden=!ok;}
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
el('csv').onclick=()=>{const lines=[['行情日期','预测取数日',...headers],...shown.map(r=>[snapshot.date,snapshot.retrieved,...cells(r)])];save(new Blob(['\ufeff'+lines.map(line=>line.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'csv');};
function capture(on){document.body.classList.toggle('div-capture',on);el('back').hidden=!on;}
el('capture').onclick=()=>capture(true);el('back').onclick=()=>capture(false);document.addEventListener('keydown',e=>{if(e.key==='Escape')capture(false);});
el('png').onclick=()=>{
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),rows=shown.map(cells);
 ctx.font='15px "Microsoft YaHei", sans-serif';
 const widths=headers.map((t,i)=>Math.ceil(Math.max(...[t,...rows.map(r=>r[i])].map(v=>ctx.measureText(v).width)))+28);
 const W=widths.reduce((a,b)=>a+b,0)+48,H=210+rows.length*50;
 canvas.width=2*W;canvas.height=2*H;ctx.scale(2,2);ctx.fillStyle='white';ctx.fillRect(0,0,W,H);
 ctx.fillStyle='#133b5a';ctx.fillRect(0,0,W,90);ctx.fillStyle='white';ctx.font='bold 27px "Microsoft YaHei",sans-serif';ctx.fillText('国金商社  /  红利资产股息率跟踪',24,40);ctx.font='15px "Microsoft YaHei",sans-serif';ctx.fillText(el('subtitle').textContent,24,69);
 [headers,...rows].forEach((row,j)=>{let x=24;const y=90+j*50;ctx.fillStyle=j===0?'#e6eff5':j%2?'#fff':'#f5f8fa';ctx.fillRect(0,y,W,50);row.forEach((v,i)=>{ctx.font=(j&&i===2?'bold ':'')+'15px "Microsoft YaHei",sans-serif';ctx.fillStyle=j&&i===2?'#116668':'#17324d';ctx.textAlign=i===0||i===6?'left':'right';ctx.fillText(v,x+(ctx.textAlign==='left'?8:widths[i]-8),y+31);x+=widths[i];});});
 ctx.textAlign='left';ctx.font='14px "Microsoft YaHei",sans-serif';ctx.fillText(el('foot').textContent,24,H-28);canvas.toBlob(b=>{if(b)save(b,'png');},'image/png');
};
load();