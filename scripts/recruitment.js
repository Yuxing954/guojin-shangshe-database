(function(){
 'use strict';
 const $=id=>document.getElementById(id),fmt=(v,d=0)=>Number.isFinite(v)?v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d}):'—',pct=(v,d=2)=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(d)+'%':'—';
 const metrics={posts:{name:'新增招聘帖数',unit:'万个',factor:10000},salary:{name:'招聘年均薪资',unit:'万元/年',factor:10000}};
 let data,selected=[],active='posts';
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function chart(key,rows,host){
  const m=metrics[key],d=Number($('digits').value);
  const points=rows.map(r=>({period:r.month,value:Number.isFinite(r[key])?r[key]/m.factor:null,change:r[key+'_yoy']}));
  return SiteCharts.drawPaired(host,points,{name:m.name,unit:m.unit,mode:$('mode').value,precision:d,minimumFractionDigits:d,changePrecision:d,layout:'spacious',source:data.source,basis:'全国 · 周度合并月度'});
 }
 function exportSvg(key){
  const host=$(key+'-chart'),original=host.querySelector('svg'),svg=original.cloneNode(true),vb=original.viewBox.baseVal;
  const src=[original,...original.querySelectorAll('*')],dst=[svg,...svg.querySelectorAll('*')];
  src.forEach((node,i)=>{const css=getComputedStyle(node);for(const prop of ['fill','stroke','stroke-width','stroke-dasharray','font-family','font-size','font-weight','text-anchor','opacity','paint-order'])dst[i].style.setProperty(prop,css.getPropertyValue(prop));});
  svg.querySelectorAll('.site-chart-guide').forEach(n=>n.remove());
  svg.removeAttribute('style');svg.setAttribute('x','0');svg.setAttribute('y','64');svg.setAttribute('width',vb.width);svg.setAttribute('height',vb.height);
  const h=vb.height+146,m=metrics[key],text=(x,y,t,size=13)=>'<text x="'+x+'" y="'+y+'" fill="#1d3852" font-size="'+size+'">'+esc(t)+'</text>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+vb.width+'" height="'+h+'" viewBox="0 0 '+vb.width+' '+h+'" style="font-family:Microsoft YaHei,Arial,sans-serif"><rect width="100%" height="100%" fill="white"/>'+text(20,26,m.name,18)+text(20,50,selected[0].month+'—'+selected.at(-1).month)+'<g>'+new XMLSerializer().serializeToString(svg)+'</g>'+text(20,vb.height+94,host.querySelector('.site-chart-legend')?.textContent||'')+text(20,h-20,'来源：通联 Datayes · 周度合并月度')+'</svg>';
 }
 const filters = ['year','range','mode','digits','month'];
 const changeClass = value => !Number.isFinite(value) || !value ? '' : value > 0 ? 'up' : 'down';
 function sync(){
   SiteUI.save({...Object.fromEntries(filters.map(id => [id, $(id).value])), weekly: $('weekly').hidden ? null : '1'});
   if (parent !== window) parent.postMessage({type:'industry-view'},location.origin);
 }
 function renderWeekly(current){
   const prior = (Number(current.slice(0,4))-1) + current.slice(4);
   const months = [current, prior];
   const dates = new Map();
   for (const row of data.weekly || []) {
     const month = row.date.slice(0,7);
     if (!months.includes(month)) continue;
     const record = dates.get(row.date) || {month};
     for (const key of Object.keys(metrics)) {
       if (row.indicator_id === data.indicatorIds[key]) record[key] = row.value;
     }
     dates.set(row.date, record);
   }
   const body = [...dates.entries()].sort(([a],[b])=>b.localeCompare(a)).map(([date, r]) =>
     '<tr><th scope="row">'+(r.month===current?'本期':'去年同期')+'</th><td>'+esc(date)+'</td><td>'+fmt(r.posts)+'</td><td>'+fmt(r.salary,2)+'</td></tr>'
   ).join('');
   $('weekly-table').innerHTML = '<thead><tr><th>期间</th><th>周度日期</th><th>新增招聘帖数（个）</th><th>招聘年均薪资（元/年）</th></tr></thead><tbody>'+
     (body || '<tr><td colspan="4">当期暂无原始周度数据</td></tr>')+'</tbody>';
   $('weekly-source').textContent = data.source+' · 招聘帖数 '+data.indicatorIds.posts+' · 年均薪资 '+data.indicatorIds.salary;
 }
 function readout(){
   const row = selected.find(r => r.month === $('month').value);
   for (const key of Object.keys(metrics)) {
     const unit = key === 'posts' ? '个' : '元/年', digits = key === 'posts' ? 0 : 2;
     $(key+'-readout').innerHTML = '<span>'+esc(row.month)+'</span><strong>'+fmt(row[key],digits)+'<small>'+unit+'</small></strong>'+
       '<b class="'+changeClass(row[key+'_yoy'])+'">同比'+pct(row[key+'_yoy'],Number($('digits').value))+'</b>'+
       '<span>去年同期 '+fmt(row[key+'_prior'],digits)+'</span>';
   }
   $('matrix').querySelectorAll('[data-select-month]').forEach(btn => {
     const current = btn.dataset.selectMonth === row.month;
     btn.setAttribute('aria-pressed',current);
     btn.closest('tr').classList.toggle('recruitment-current',current);
   });
   if (!$('weekly').hidden) renderWeekly(row.month);
 }
 function render(month){
   const year = $('year').value;
   const rows = data.rows.filter(r => year==='all' || r.month.startsWith(year+'-'));
   selected = $('range').value==='all' ? rows : rows.slice(-Number($('range').value));
   const ordered = [...selected].reverse();
   $('month').replaceChildren(...ordered.map(r=>new Option(r.month,r.month)));
   if (ordered.some(r=>r.month===month)) $('month').value=month;
   const change = value => '<td class="'+changeClass(value)+'">'+pct(value,Number($('digits').value))+'</td>';
   $('matrix').innerHTML = '<thead><tr><th>月份</th><th>新增招聘帖数（个）</th><th>同比</th><th>招聘年均薪资（元/年）</th><th>同比</th><th>周数（本期/去年同期）</th></tr></thead><tbody>'+
     ordered.map(r=>'<tr><th scope="row"><button type="button" data-select-month="'+esc(r.month)+'">'+esc(r.month)+'</button></th>'+
       '<td>'+fmt(r.posts)+'</td>'+change(r.posts_yoy)+'<td>'+fmt(r.salary,2)+'</td>'+change(r.salary_yoy)+
       '<td>'+fmt(r.weeks)+'/'+fmt(r.prior_weeks)+'</td></tr>').join('')+'</tbody>';
   readout();
   for (const key of Object.keys(metrics)) chart(key,selected,$(key+'-chart'));
 }
 function toggleWeekly(open){
   $('weekly').hidden=!open;
   $('weekly-toggle').setAttribute('aria-expanded',open);
   $('weekly-toggle').textContent=open?'收起周度明细':'查看周度明细';
 }
 $('weekly-toggle').onclick=()=>{
   toggleWeekly($('weekly').hidden);
   readout();sync();
 };
 $('matrix').onclick=e=>{
   const btn=e.target.closest('[data-select-month]');
   if (!btn) return;
   $('month').value=btn.dataset.selectMonth;
   readout();sync();
   const destination = $('weekly').hidden ? document.querySelector('.recruitment-charts') : $('weekly');
   destination.scrollIntoView({block:'start'});
 };
 $('export-rows').onclick=()=>SiteData.downloadCsv(selected.map(r=>({
   月份:r.month,'新增招聘帖数（个）':r.posts,'去年同期（个）':r.posts_prior,'帖数同比（%）':r.posts_yoy,
   '招聘年均薪资（元/年）':r.salary,'去年同期（元/年）':r.salary_prior,'薪资同比（%）':r.salary_yoy,
   本期周数:r.weeks,去年同期周数:r.prior_weeks,地区:data.region,来源:data.source,
   帖数指标:data.indicatorIds.posts,薪资指标:data.indicatorIds.salary
 })), '企业招聘_'+selected[0].month+'_'+selected.at(-1).month+'.csv');
 function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 async function save(key){
  const status=$('export-status');status.textContent='正在生成高清图片…';
  let url;
  try{const svg=exportSvg(key),image=new Image();url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=url;});const canvas=document.createElement('canvas');canvas.width=image.naturalWidth*2;canvas.height=image.naturalHeight*2;canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('export');download(blob,metrics[key].name+'_'+selected[0].month+'_'+selected.at(-1).month+'.png');status.textContent='高清 PNG 已生成';}catch(e){status.textContent='图片生成失败，请重试或使用截图视图。';}finally{if(url)URL.revokeObjectURL(url);}
 }
 document.addEventListener('click',e=>{const preview=e.target.closest('[data-preview]'),png=e.target.closest('[data-png]');if(preview){active=preview.dataset.preview;$('shot-title').textContent=metrics[active].name;$('shot').style.maxHeight=Math.max(260,(window.parent===window?innerHeight:window.parent.innerHeight)-40)+'px';$('shot').showModal();chart(active,selected,$('shot-chart'));if(window.frameElement)window.frameElement.scrollIntoView({block:'start'});}if(png)save(png.dataset.png);});
 $('shot-close').onclick=()=>$('shot').close();$('shot-save').onclick=()=>save(active);
 async function load(){
   $('load-error').hidden=true;$('retry').hidden=true;
   try {
     data=await SiteData.json('data/recruitment/observations.json');
     if (!Array.isArray(data.rows) || !data.rows.length) throw Error('empty');
     $('dashboard').hidden=false;
     $('asof').textContent = data.region+' · '+data.rows[0].month+'—'+data.rows.at(-1).month+' · 周度合并月度 · '+data.source;
     const years=[...new Set(data.rows.map(r=>r.month.slice(0,4)))].sort().reverse();
     $('year').replaceChildren(new Option('全部年份','all'),...years.map(y=>new Option(y,y)));
     const params=new URLSearchParams(location.search);
     for (const id of filters) {
       const value=params.get(id);
       if ([...$(id).options].some(o=>o.value===value)) $(id).value=value;
     }
     toggleWeekly(params.get('weekly')==='1');
     render(params.get('month'));
   } catch(e) {
     $('dashboard').hidden=true;
     $('asof').textContent='招聘数据读取失败';
     $('load-error').textContent='数据暂时无法读取，请重试。';
     $('load-error').hidden=false;$('retry').hidden=false;
   }
 }
 for (const id of filters) $(id).onchange=()=>{
   if (id==='month') readout();
   else render($('month').value);
   sync();
 };
 $('retry').onclick=load;load();
})();
