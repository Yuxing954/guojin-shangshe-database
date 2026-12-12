(function(){
 'use strict';
 const $=id=>document.getElementById(id),fmt=(v,d=0)=>Number.isFinite(v)?v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d}):'—',pct=(v,d=2)=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(d)+'%':'—';
 const monthly={
  posts:{name:'新增招聘帖数',unit:'万个',factor:10000,raw:'个',digits:0},
  salary:{name:'招聘年均薪资',unit:'万元/年',factor:10000,raw:'元/年',digits:2}
 };
 const weekly={
  companies:{name:'新增招聘公司数',unit:'万家',factor:10000,raw:'家',digits:0},
  posts:{...monthly.posts,unit:'万条',raw:'条'},
  salary:monthly.salary,
  index:{name:'招聘指数',unit:'点',factor:1,raw:'点',digits:2}
 };
 let data,weeks,metrics=monthly,selected=[],filtered=[],active='posts';
 const isWeek=()=>metrics===weekly;
 const period=r=>r.date||r.month;
 const source=()=>isWeek()?'通联 DataYes · 全市场周度':'通联 DataYes · 周度合并月度';
 function buildWeeks(data){
  const series=Object.fromEntries(Object.keys(weekly).map(key=>[data.indicatorIds[key],key]));
  const byDate=new Map();
  for(const p of data.weekly){
   const key=series[p.indicator_id];
   if(!key)continue;
   if(!byDate.has(p.date))byDate.set(p.date,{date:p.date});
   byDate.get(p.date)[key]=p.value;
  }
  const keys=Object.keys(weekly);
  const dates=[...byDate.keys()].filter(d=>keys.every(k=>Number.isFinite(byDate.get(d)[k]))).sort();
  if(!dates.length)throw Error('No common week');
  const rows=[],day=86400000,iso=t=>new Date(t).toISOString().slice(0,10);
  for(let t=Date.parse(dates[0]);t<=Date.parse(dates.at(-1));t+=7*day){
   const date=iso(t),row={...byDate.get(date),date};
   const year=new Date(t-3*day).getUTCFullYear();
   row.week=year+'W'+String(Math.ceil(((t-3*day-Date.UTC(year,0,1))/day+1)/7)).padStart(2,'0');
   for(const [suffix,days] of [['wow',7],['yoy',364]]){
    const base=byDate.get(iso(t-days*day));
    for(const key of keys)row[key+'_'+suffix]=Number.isFinite(row[key])&&Number.isFinite(base?.[key])&&base[key]!==0?(row[key]/base[key]-1)*100:null;
   }
   rows.push(row);
  }
  return rows;
 }
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function chart(key,rows,host){
  const m=metrics[key],d=Number($('digits').value);
  const mode=$('mode').value;
  const points=rows.map(r=>({period:r.week||r.month,value:Number.isFinite(r[key])?r[key]/m.factor:null,change:r[key+(mode==='wow'?'_wow':'_yoy')]}));
  return SiteCharts.drawPaired(host,points,{name:m.name,unit:m.unit,mode:mode==='wow'?'combo':mode,changeLabel:mode==='wow'?'环比':isWeek()?'52周同比':'同比',precision:d,minimumFractionDigits:d,changePrecision:d,layout:'spacious',source:data.source,basis:source()});
 }
 function exportSvg(key){
  const host=$(key+'-chart'),original=host.querySelector('svg'),svg=original.cloneNode(true),vb=original.viewBox.baseVal;
  const src=[original,...original.querySelectorAll('*')],dst=[svg,...svg.querySelectorAll('*')];
  src.forEach((node,i)=>{const css=getComputedStyle(node);for(const prop of ['fill','stroke','stroke-width','stroke-dasharray','font-family','font-size','font-weight','text-anchor','opacity','paint-order'])dst[i].style.setProperty(prop,css.getPropertyValue(prop));});
  svg.querySelectorAll('.site-chart-guide').forEach(n=>n.remove());
  svg.removeAttribute('style');svg.setAttribute('x','0');svg.setAttribute('y','64');svg.setAttribute('width',vb.width);svg.setAttribute('height',vb.height);
  const h=vb.height+146,m=metrics[key],text=(x,y,t,size=13)=>'<text x="'+x+'" y="'+y+'" fill="#1d3852" font-size="'+size+'">'+esc(t)+'</text>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+vb.width+'" height="'+h+'" viewBox="0 0 '+vb.width+' '+h+'" style="font-family:Microsoft YaHei,Arial,sans-serif"><rect width="100%" height="100%" fill="white"/>'+text(20,26,m.name,18)+text(20,50,period(selected[0])+'—'+period(selected.at(-1)))+'<g>'+new XMLSerializer().serializeToString(svg)+'</g>'+text(20,vb.height+94,host.querySelector('.site-chart-legend')?.textContent||'')+text(20,h-20,'来源：'+source())+'</svg>';
 }
 function setFrequency(freq){
  const w=freq==='weekly';
  metrics=w?weekly:monthly;
  const rows=w?weeks:data.rows,unit=w?'周':'个月';
  for(const btn of document.querySelectorAll('[data-frequency]'))btn.setAttribute('aria-pressed',String(btn.dataset.frequency===freq));
  $('companies-panel').hidden=$('index-panel').hidden=!w;
  $('kpis').classList.toggle('weekly',w);
  $('matrix-title').textContent=w?'周度数据':'月度数据';
  $('matrix').parentNode.setAttribute('aria-label','企业招聘'+$('matrix-title').textContent);
  $('matrix').parentNode.scrollLeft=0;
  $('asof').textContent=(w?'全国全市场样本':'全国 · 周度合并月度')+' · '+period(rows[0])+'—'+period(rows.at(-1))+' · 通联 DataYes';
  $('export-status').textContent='';
  $('year').replaceChildren(new Option('全部'+rows.length+unit,'all'),...[...new Set(rows.map(r=>period(r).slice(0,4)))].reverse().map(y=>new Option(y,y)));
  $('range').replaceChildren(...(w?[12,24,52]:[12,24]).map(n=>new Option('最近'+n+unit,n)),new Option('所选年份全部','all'));
  $('mode').replaceChildren(new Option(w?'数值与52周同比':'数值与同比','combo'),new Option('数值','value'),new Option(w?'仅52周同比':'仅同比曲线','change'));
  if(w)$('mode').add(new Option('数值与环比','wow'));
  $('csv').textContent=w?'下载周度 CSV':'下载月度 CSV';
  if(w)$('csv').removeAttribute('download');else $('csv').setAttribute('download','');
  $('csv').href=w?'#matrix':'data/recruitment/monthly.csv';
  render();
 }
 function render(){
  if(!data)return;
  const w=isWeek(),keys=Object.keys(metrics);
  const rows=filtered=(w?weeks:data.rows).filter(r=>$('year').value==='all'||period(r).startsWith($('year').value));
  selected=$('range').value==='all'?rows:rows.slice(-Number($('range').value));
  const last=rows.at(-1);
  $('kpis').innerHTML=keys.map(k=>{
   const m=metrics[k],delta=w?'<span>环比 '+pct(last[k+'_wow'])+'</span>':'';
   return '<article><span>'+m.name+' · '+period(last)+'</span><strong>'+fmt(last[k],m.digits)+' '+m.raw+'</strong><div class="changes">'+delta+'<span>'+(w?'52周同比 ':'同比 ')+pct(last[k+'_yoy'])+'</span></div></article>';
  }).join('');
  const headers=[w?'周截至日':'月份',...keys.flatMap(k=>[metrics[k].name+'（'+metrics[k].raw+'）',...(w?['环比','52周同比']:['同比'])]),...(w?[]:['周数（本期 / 基期）'])];
  const cells=r=>[period(r),...keys.flatMap(k=>[fmt(r[k],metrics[k].digits),...(w?[pct(r[k+'_wow'])]:[]),pct(r[k+'_yoy'])]),...(w?[]:[r.weeks+' / '+r.prior_weeks])];
  $('matrix').innerHTML='<thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+[...rows].reverse().map(r=>'<tr>'+cells(r).map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody>';
  for(const key of keys){
   const result=chart(key,selected,$(key+'-chart'));
   for(const btn of document.querySelectorAll('[data-preview="'+key+'"],[data-png="'+key+'"]'))btn.disabled=!result.points.length;
  }
 }
 $('csv').onclick=e=>{
  if(!isWeek())return;
  e.preventDefault();
  const rows=filtered.map(r=>{
   const row={'周截至日':r.date};
   for(const [k,m] of Object.entries(weekly)){
    row[m.name+'（'+m.raw+'）']=r[k];
    row[m.name+'环比(%)']=r[k+'_wow'];
    row[m.name+'较52周前(%)']=r[k+'_yoy'];
   }
   return row;
  });
  SiteData.downloadCsv(rows,'企业招聘周度_'+filtered[0].date+'_'+filtered.at(-1).date+'.csv');
 };
 for(const btn of document.querySelectorAll('[data-frequency]'))btn.onclick=()=>{if(btn.getAttribute('aria-pressed')!=='true')setFrequency(btn.dataset.frequency);};
 function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 async function save(key){
  const status=$('export-status');status.textContent='正在生成高清图片…';
  let url;
  try{const svg=exportSvg(key),image=new Image();url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=url;});const canvas=document.createElement('canvas');canvas.width=image.naturalWidth*2;canvas.height=image.naturalHeight*2;canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('export');download(blob,metrics[key].name+'_'+period(selected[0])+'_'+period(selected.at(-1))+'.png');status.textContent='高清 PNG 已生成';}catch(e){status.textContent='图片生成失败，请重试或使用截图视图。';}finally{if(url)URL.revokeObjectURL(url);}
 }
 document.addEventListener('click',e=>{const preview=e.target.closest('[data-preview]'),png=e.target.closest('[data-png]');if(preview){active=preview.dataset.preview;$('shot-title').textContent=metrics[active].name;$('shot').style.maxHeight=Math.max(260,(window.parent===window?innerHeight:window.parent.innerHeight)-40)+'px';$('shot').showModal();chart(active,selected,$('shot-chart'));if(window.frameElement)window.frameElement.scrollIntoView({block:'start'});}if(png)save(png.dataset.png);});
 $('shot-close').onclick=()=>$('shot').close();$('shot-save').onclick=()=>save(active);
 async function load(){
  $('load-error').hidden=true;$('retry').hidden=true;
  try{data=await SiteData.json('data/recruitment/observations.json?v=1212jobs');if(!Array.isArray(data.rows)||!data.rows.length)throw Error('empty');weeks=buildWeeks(data);$('dashboard').hidden=false;setFrequency(new URLSearchParams(location.search).get('frequency')==='weekly'?'weekly':'monthly');}
  catch(e){$('dashboard').hidden=true;$('asof').textContent='招聘数据读取失败';$('load-error').textContent='数据暂时无法读取，请重试。';$('load-error').hidden=false;$('retry').hidden=false;}
 }
 for(const id of ['year','mode','digits','range'])$(id).onchange=render;
 $('retry').onclick=load;load();
})();
