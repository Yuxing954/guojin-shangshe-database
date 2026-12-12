(function(root){
  'use strict';
  const holidays=['元旦','春节','清明','五一','端午','中秋','国庆'];
  const group=r=>{const g=r.comparison_group||r.holiday_group||r.holiday;return g==='国庆及中秋国庆'?'国庆':g;};
  const num=v=>typeof v==='number'&&Number.isFinite(v);
  const filter=(records,holiday,year,kind='holiday')=>records.filter(r=>r.kind===kind&&(holiday==='全部'||group(r)===holiday)&&(year==='全部'||r.year===Number(year))).sort((a,b)=>b.year-a.year||holidays.indexOf(group(a))-holidays.indexOf(group(b)));
  const change=(current,previous)=>num(current)&&num(previous)&&previous!==0?(current/previous-1)*100:null;
  function holidayEnd(row){
    if(!row)return null;
    // Dates are the disclosed window, not the article's publication date.
    const end=String(row.period||'').match(/^(?:\d{1,2}\.\d{1,2}[-—])?(\d{1,2})\.(\d{1,2})$/);
    const fallback=row.year+'年'+row.holiday;
    if(!end)return fallback;
    const iso=row.year+'-'+end[1].padStart(2,'0')+'-'+end[2].padStart(2,'0');
    const date=new Date(iso+'T00:00:00Z');
    return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===iso?iso:fallback;
  }
  const model={holidays,group,filter,change,num,holidayEnd};
  if(typeof module==='object'&&module.exports){module.exports=model;return;}
  root.DutyfreeHolidays=model;
  const el=document.getElementById('dutyfree-holidays');if(!el)return;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=(v,d=2)=>num(v)?v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
  const pct=v=>num(v)?(v>0?'+':'')+fmt(v,1)+'%':'—';
  const disclosed=r=>[['销售额',r.reported_sales_yoy],['购物人次',r.reported_shoppers_yoy],['购物件数',r.reported_items_yoy]].filter(([,v])=>num(v)).map(([label,v])=>label+' '+pct(v)).join('；');
  function publicNotes(r){
    return (disclosed(r)?'<p>原文披露同比：'+esc(disclosed(r))+'。日均计算同比见表格，不用总额同比替代。</p>':'')+
      (r.additional_sources||[]).map(w=>'<p>补充来源：<a href="'+esc(w.url)+'" target="_blank" rel="noopener noreferrer">'+esc(w.title)+'</a> · '+esc(w.publishedAt)+' · '+esc(w.locator)+'</p>').join('')+
      (r.web_source.locator?'<p>页面定位：'+esc(r.web_source.locator)+'</p>':'')+
      (r.web_source.periodUrl?'<p><a href="'+esc(r.web_source.periodUrl)+'" target="_blank" rel="noopener noreferrer">假期日期依据</a></p>':'')+
      (r.workbook_baseline?'<p>纠错或补录前的原表数值、单元格和公式已保留在完整来源 JSON 中。</p>':'');
  }
  const metrics={daily_sales:['日均销售额','亿元',2],sales:['假期销售额','亿元',2],shoppers:['购物人次','万人次',2],daily_shoppers:['日均购物人次','万人次',2],spend:['每购物人次金额','元',0],items:['购物件数','万件',2]};
  let data,loadFailed=false,holiday='国庆',year='全部',metric='daily_sales';
  function visibility(){el.hidden=location.pathname.endsWith('industry.html')&&location.hash!=='#dutyfree';}
  addEventListener('hashchange',visibility);visibility();let chartResize;addEventListener('resize',()=>{clearTimeout(chartResize);chartResize=setTimeout(()=>{if(data)render();},150);});
  el.innerHTML='<p class="dh-message" role="status">正在读取节假日数据…</p>';
  function sources(r){if(r.web_source){const w=r.web_source;return '<details class="dh-source"><summary>来源与口径</summary><p>'+esc(w.authority)+' · '+esc(w.publisher)+' · '+esc(w.publishedAt)+'</p><p><a href="'+esc(w.url)+'" target="_blank" rel="noopener noreferrer">'+esc(w.title)+'</a></p><p>'+esc(r.notes.join(' '))+'</p><p>'+esc(r.yoy_basis)+'</p>'+publicNotes(r)+'<p>日均=总额/统计天数；每购物人次金额=金额/人次×10000。'+esc(r.items_text?'购物件数：'+r.items_text:num(r.items)?'购物件数：'+r.items+'万件。':'')+'</p></details>';}return '<details class="dh-source"><summary>来源与口径</summary><p>'+esc(data.sourceFile)+' · '+esc(r.sheet)+' · '+esc(r.quality)+'</p><p>'+esc(r.notes.join(' ')||'沿用原表当年公布口径。')+'</p><p>'+esc(r.yoy_basis||'缺少可比同比')+'</p><ul>'+Object.entries(r.source_cells).map(([key,s])=>'<li>'+esc((s.sheet||r.sheet)+'!'+s.cell)+'：'+esc(s.value===null?'空缺':s.value)+(s.formula?'；原公式 '+esc(s.formula):'')+'</li>').join('')+'</ul></details>';}
  let chartPoints=[];
  function chart(rows){
    chartPoints=[];
    const chartWidth=document.getElementById('dh-chart').clientWidth;if(chartWidth<100)return '';
    const available=rows.filter(r=>r.status==='available'&&num(r[metric])).slice().reverse(),[label,unit,digits]=metrics[metric];
    if(!available.length)return '<p class="dh-message">该筛选暂无已收录数值。</p>';
    if(holiday!=='全部'){const field={daily_sales:'daily_yoy',spend:'spend_yoy',sales:'reported_sales_yoy',shoppers:'reported_shoppers_yoy',items:'reported_items_yoy'}[metric];const paired=SiteCharts.paired(available.map(r=>({period:r.year+' '+r.holiday,x:r.year,value:r[metric],change:r[field]})),{name:label,layout:'spacious',unit,precision:digits,minimumFractionDigits:['daily_sales','sales'].includes(metric)?2:0,mode:'combo',width:Math.max(240,chartWidth),gap:1});chartPoints=paired.points;return paired.html;}
    const max=Math.max(...available.map(r=>r[metric]))||1;
    return '<div class="dh-bars" role="img" aria-label="'+esc(label+'历年对比，单位'+unit)+'">'+available.map(r=>'<div class="dh-bar-row"><span>'+r.year+' '+esc(r.holiday)+'</span><div class="dh-bar-track"><div class="dh-bar" style="width:'+Math.max(1,r[metric]/max*100)+'%"></div></div><strong>'+fmt(r[metric],digits)+' <small>'+unit+'</small></strong></div>').join('')+'</div>';
  }
  function table(rows,detail=false){
    return '<div class="dh-table-scroll"><table><thead><tr><th>年份 / 假期'+(detail?'阶段':'')+'</th><th>统计期间</th><th>天数</th><th>销售额<br>亿元</th><th>购物人次<br>万人次</th><th>每购物人次<br>元</th><th>日均销售额<br>亿元</th>'+(detail?'':'<th>日均销售额同比</th>')+'<th>状态与来源</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+r.year+' '+esc(r.holiday)+'</td><td>'+esc(r.period)+'</td><td>'+fmt(r.days,0)+'</td><td>'+fmt(r.sales)+'</td><td>'+fmt(r.shoppers)+'</td><td>'+fmt(r.spend,0)+'</td><td>'+fmt(r.daily_sales)+'</td>'+(detail?'':'<td>'+pct(r.daily_yoy)+'</td>')+'<td><span class="dh-status">'+(r.status==='pending'?'待补充':r.quality)+'</span>'+sources(r)+'</td></tr>').join('')+'</tbody></table></div>';
  }
  function render(){
    const rows=filter(data.records,holiday,year),complete=rows.filter(r=>r.status==='available'),latest=complete.slice().sort((a,b)=>b.year-a.year||holidays.indexOf(group(b))-holidays.indexOf(group(a)))[0];

    document.getElementById('dh-summary-period').textContent=latest?latest.year+' '+latest.holiday+' · '+latest.period+' · '+(latest.days||'未记录')+'天':'该筛选暂无完整假期数据';
    if(document.getElementById('view-holidays').classList.contains('on')){
      SiteUI.asOf(document.getElementById('asof'),holidayEnd(latest),[latest?'海南 · '+latest.holiday:'海南 · 节假日']);
    }
    const previous=latest&&data.records.find(r=>r.kind==='holiday'&&r.status==='available'&&r.year===latest.year-1&&group(r)===group(latest));
    const shoppersYoy=num(latest?.reported_shoppers_yoy)?latest.reported_shoppers_yoy:change(latest?.shoppers,previous?.shoppers);
    document.getElementById('dh-cards').innerHTML=[['日均销售额',latest?.daily_sales,'亿元',2,latest?.daily_yoy,latest?.yoy_basis],['购物人次',latest?.shoppers,'万人次',2,shoppersYoy,num(latest?.reported_shoppers_yoy)?'海关披露同比（原文口径）':'与上一年同组假期购物总人次比较'],['每购物人次金额',latest?.spend,'元',0,latest?.spend_yoy,latest?.yoy_basis]].map(([label,v,unit,d,yoy,basis])=>'<div class="kpi board-stat dutyfree-kpi"><span class="dutyfree-kpi-label">'+label+'</span><strong class="dutyfree-kpi-reading"><span class="dutyfree-kpi-number">'+fmt(v,d)+'</span><em class="dutyfree-kpi-unit">'+unit+'</em></strong><small class="dutyfree-kpi-yoy" title="'+esc(basis||'缺少可比同比')+'">同比 <span class="'+(yoy>0?'up':yoy<0?'down':'')+'">'+pct(yoy)+'</span></small></div>').join('');
    document.getElementById('dh-chart-title').textContent=metrics[metric][0]+'历年对比（'+metrics[metric][1]+'）';
    document.getElementById('dh-chart').innerHTML=chart(rows);if(chartPoints.length)SiteCharts.attach(document.getElementById('dh-chart'),chartPoints);
    document.getElementById('dh-count').textContent=complete.length+' 条已收录 · '+(rows.length-complete.length)+' 条待补充';
    document.getElementById('dh-table').innerHTML=rows.length?table(rows):'<p class="dh-message">暂无对应假期记录。</p>';
    const details=filter(data.records,holiday,year,'detail');
    document.getElementById('dh-details').hidden=!details.length;document.getElementById('dh-details-table').innerHTML=table(details,true);
    document.getElementById('dh-download').disabled=!rows.length;
  }
  addEventListener('dutyfree:viewchange',()=>{if(!document.getElementById('view-holidays').classList.contains('on'))return;if(data)render();else document.getElementById('asof').textContent=loadFailed?'节假日数据读取失败':'节假日数据读取中…';});
  if(window.ResizeObserver){let lastWidth=0;new ResizeObserver(entries=>{const width=Math.round(entries[0].contentRect.width);if(width<100){lastWidth=0;return;}if(width!==lastWidth){lastWidth=width;if(data)render();}}).observe(el);}
  function download(){
    const rows=filter(data.records,holiday,year),keys=['year','holiday','period','days','sales','shoppers','spend','daily_sales','daily_shoppers','daily_yoy','status','quality','sheet'];
    const headers=['年份','假期','统计期间','统计天数','销售额（亿元）','购物人次（万人次）','每购物人次金额（元）','日均销售额（亿元）','日均购物人次（万人次）','日均销售额同比（%）','状态','数值类型','来源工作表','原始文件或网页','来源单元格','口径说明','购物件数（万件）','原文销售额同比（%）','原文购物人次同比（%）','原文购物件数同比（%）','同比计算口径','来源发布日期','来源核验日期','补充来源与字段'];
    const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
    const text='\ufeff'+[headers,...rows.map(r=>[...keys.map(k=>r[k]),r.web_source?r.web_source.url:data.sourceFile,Object.entries(r.source_cells).map(([k,s])=>k+':'+(s.sheet||r.sheet)+'!'+s.cell).join('; '),r.notes.join(' '),r.items,r.reported_sales_yoy,r.reported_shoppers_yoy,r.reported_items_yoy,r.yoy_basis,r.web_source?.publishedAt,r.web_source?.checkedAt,(r.additional_sources||[]).map(w=>w.url+'（发布 '+w.publishedAt+'；核验 '+w.checkedAt+'）').join('; ')+' '+Object.entries(r.field_sources||{}).map(([k,v])=>k+':'+v).join('; ')])].map(r=>r.map(quote).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='离岛免税-'+holiday+'-'+year+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  fetch('data/dutyfree/holidays.json?v=20261009-supplements',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error(r.status);return r.json();}).then(d=>{
    data=d;
    const years=[...new Set(d.records.filter(r=>r.kind==='holiday').map(r=>r.year))].sort((a,b)=>b-a);
    el.innerHTML='<div class="dh-controls board-filters dutyfree-filters"><label>假期 <select id="dh-holiday">'+['全部',...holidays].map(h=>'<option'+(h===holiday?' selected':'')+'>'+h+'</option>').join('')+'</select></label><label>年份 <select id="dh-year">'+['全部',...years].map(y=>'<option>'+y+'</option>').join('')+'</select></label><div class="dutyfree-actions"><a class="srcbtn" href="data-notes.html#dutyfree" target="_blank" rel="noopener">来源</a><button class="srcbtn" id="dh-download">导出当前范围 CSV</button></div></div><p id="dh-summary-period" class="dutyfree-period"></p><div id="dh-cards" class="dh-cards board-kpis"></div><section class="board-panel dutyfree-chart" data-chart-dual-labels data-chart-label-menu><div class="board-panel-head"><h3 id="dh-chart-title"></h3><div class="trend-controls site-chart-tools"><label class="dh-chart-metric"><span class="visually-hidden">趋势指标</span><select id="dh-metric" aria-label="趋势指标">'+Object.entries(metrics).map(([key,m])=>'<option value="'+key+'">'+m[0]+'</option>').join('')+'</select></label><span data-chart-value-controls></span></div></div><div id="dh-chart" class="board-chart dutyfree-plot"></div></section><details class="board-detail dh-details dh-history"><summary>历史数据与口径 <span id="dh-count"></span></summary><div id="dh-table"></div></details><details id="dh-details" class="board-detail dh-details"><summary>逐日与阶段数据</summary><p class="dh-note">阶段数据重叠，不加总 · 2020、2025元旦第二、三日为同日历工作日</p><div id="dh-details-table"></div></details>';
    document.getElementById('dh-holiday').onchange=e=>{holiday=e.target.value;render();};document.getElementById('dh-year').onchange=e=>{year=e.target.value;render();};document.getElementById('dh-metric').onchange=e=>{metric=e.target.value;render();};document.getElementById('dh-download').onclick=download;render();
  }).catch(()=>{
    loadFailed=true;
    el.innerHTML='<p role="alert">节假日数据暂时无法读取，请刷新重试。</p>';
    if(document.getElementById('view-holidays').classList.contains('on'))document.getElementById('asof').textContent='节假日数据读取失败';
  });
})(typeof window==='object'?window:globalThis);


