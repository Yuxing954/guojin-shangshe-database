(function(){
  'use strict';
  const M=window.MacroModel,D=window.MacroDashboardModel,E=window.MacroExpectations,$=id=>document.getElementById(id);
  let expectations;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number=v=>M.finite(v)?new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format(v):'—';
  const compact=v=>!M.finite(v)?'—':Math.abs(v)>=1e12?number(v/1e12)+'万亿':Math.abs(v)>=1e8?number(v/1e8)+'亿':number(v);
  const stamp=v=>{if(!v)return '未提供';const d=new Date(v);return Number.isNaN(d.getTime())?String(v):new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(d)+' 北京时间';};
  const link=(url,label)=>'<a href="'+esc(M.safeUrl(url))+'" target="_blank" rel="noopener">'+esc(label)+'</a>';
  let catalog,snapshot,predictions,predictionError=false,predictionLoading=false,page=0,chartPoints=[],predictionExpanded=false,searchTimer,resizeTimer;
  const countryDashboards = {
    CN: {
      label: '中国',
      primary: ['cn-cpi', 'cn-retail', 'cn-pmi'],
      context: ['cn-gdp-quarter', 'cn-unemployment', 'cn-m2'],
      contextTitle: '增长、就业与货币',
      related: {href: 'national-retail.html', label: '全国社零 ↗'}
    },
    US: {
      label: '美国',
      primary: ['us-payroll', 'us-cpi', 'us-fed-rate'],
      context: ['us-gdp-quarter', 'us-unemployment', 'us-treasury10'],
      contextTitle: '增长、失业率与美债',
      related: {href: 'macro.html?view=fedwatch', label: 'FedWatch ↗'}
    }
  };
  const params=new URLSearchParams(location.search);
  const state={study:params.get('study')==='workspace'?'workspace':'overview',country:params.get('country')==='US'?'US':'CN',group:params.get('group')||'',q:params.get('q')||'',
    id:params.get('indicator')||'',mode:'value',
    years:[0,1,3,5,10].includes(+params.get('years'))&&params.has('years')?+params.get('years'):5,
    view:['predictions','fedwatch'].includes(params.get('view'))?params.get('view'):'indicators',frequency:['monthly','quarterly','daily'].includes(params.get('frequency'))?params.get('frequency'):'',health:['attention','pending'].includes(params.get('health'))?params.get('health'):''};
  function save(){const p=new URLSearchParams();p.set('study',state.study);for(const key of ['predictionTopic','predictionQuery','predictionSort','meeting']){const value=new URLSearchParams(location.search).get(key);if(value)p.set(key,value);}for(const key of ['country','group','q','id','mode','years','view','frequency','health'])if(state[key]!==''&&state[key]!==null)p.set(key==='id'?'indicator':key,state[key]);history.replaceState(null,'',location.pathname+'?'+p);}
  function download(text,filename){const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function showView(){window.MacroNavigation?.sync(state.view, state.country);document.querySelectorAll('.macro-toolbar [data-view]').forEach(b=>{const active=b.dataset.view===state.view;b.setAttribute('aria-pressed',String(active));if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});$('indicators').hidden=state.view!=='indicators'||!catalog;$('predictions').hidden=state.view!=='predictions';$('fedwatch').hidden=state.view!=='fedwatch';if(state.view!=='indicators'){$('load-state').textContent='';$('skeleton').hidden=true;$('data-warning').hidden=true;}save();if(state.view==='indicators'&&catalog)requestAnimationFrame(()=>{
      const chart=$('primary-chart');
      if(chart&&chart.clientWidth!==Number(chart.dataset.drawWidth))drawDetailChart();
    });if(state.view==='fedwatch')ForecastDesk.loadFedwatch();if(state.view==='predictions'){renderPredictions();loadPredictions();}}
  function graph(spec,data){
    chartPoints=[];const definition=D.detailDefinition(spec,data),points=D.detailRows(spec,data,state.years,new Date(snapshot.cutoff+'T23:59:59Z'));
    const values=points.filter(r=>M.finite(r.chartValue));
    if(!values.length)return '<p class="portal-empty">所选区间暂无可绘制数据。</p>';
    const w=Math.max(240,$('primary-chart').clientWidth),h=innerWidth<=600?260:320,left=w<500?48:58,right=20,top=34,bottom=38;
    const scale=SiteCharts.niceScale(values.map(r=>r.chartValue)),lo=scale.min,hi=scale.max;
    const first=M.dateOf(points[0].period).getTime(),last=M.dateOf(points.at(-1).period).getTime();
    const x=r=>left+(M.dateOf(r.period).getTime()-first)/(last-first||1)*(w-left-right);
    const y=r=>top+(hi-r.chartValue)/(hi-lo)*(h-top-bottom);
    let lines='',segment=[],dots='';
    function flush(){if(segment.length>1)lines+='<polyline points="'+segment.join(' ')+'"/>';else if(segment.length){const [cx,cy]=segment[0].split(',');lines+='<circle class="macro-isolated-point" cx="'+cx+'" cy="'+cy+'" r="3"/>';}segment=[];}
    let previous=null;
    for(const row of points){
      const gap=previous&&(M.dateOf(row.period)-M.dateOf(previous.period))/86400000;
      const maximum={annual:400,quarterly:110,monthly:40,daily:7}[spec.frequency];
      if(gap>maximum)flush();
      if(!M.finite(row.chartValue)){flush();previous=row;continue;}
      segment.push(x(row).toFixed(2)+','+y(row).toFixed(2));
      if(chartPoints.length%Math.max(1,Math.ceil(values.length/120))===0||row===values.at(-1))dots+='<circle tabindex="0" data-chart-point="'+chartPoints.length+'" cx="'+x(row).toFixed(2)+'" cy="'+y(row).toFixed(2)+'" r="3"><title>'+esc(row.period+'：'+number(row.chartValue)+' '+definition.unit)+'</title></circle>';
      chartPoints.push({x:x(row),y:y(row),label:compact(row.chartValue),text:row.period+'：'+number(row.chartValue)+' '+definition.unit+'\n'+[row.sourceOrganization||data.latestProvider||catalog.sources[spec.source]?.name,spec.name,M.frequency[spec.frequency]].filter(Boolean).join(' · ')});
      previous=row;
    }flush();
    const labels=new Set(D.annotationIndices(chartPoints,{width:w,left,right}));
    chartPoints.forEach((p,i)=>p.labels=labels.has(i)?[{x:p.x,y:p.y,text:p.label,kind:'value'}]:[]);
    let grid='<text x="'+left+'" y="16" class="macro-chart-unit">'+esc((definition.label||'数值')+'（'+definition.unit+'）')+'</text>';for(const tick of scale.ticks){const gy=top+(hi-tick)/(hi-lo)*(h-top-bottom);grid+='<line x1="'+left+'" x2="'+(w-right)+'" y1="'+gy+'" y2="'+gy+'" stroke="#eceef5"/><text x="'+(left-8)+'" y="'+(gy+4)+'" text-anchor="end">'+esc(scale.format(tick))+'</text>';}
    return '<svg width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" role="img" aria-labelledby="chart-title chart-desc"><title id="chart-title">'+esc(spec.name+(definition.label?' · '+definition.label:''))+'历史走势</title><desc id="chart-desc">'+esc(values.length+'个观测值；详细数值可下载CSV。缺失区间不连线。')+'</desc>'+grid+lines+dots+Array.from(new Set(Array.from({length:Math.min(points.length,Math.max(2,Math.floor((w-left-right)/130)))},(_,i)=>Math.round(i*(points.length-1)/(Math.min(points.length,Math.max(2,Math.floor((w-left-right)/130)))-1||1))))).map((index,i,a)=>'<text class="site-period-tick" x="'+x(points[index])+'" y="'+(h-12)+'" text-anchor="'+(i===0?'start':i===a.length-1?'end':'middle')+'">'+esc(ChartPeriod.format(points[index].period))+'</text>').join('')+'</svg>';
  }
  function renderStudy(){
    const query=state.study==='workspace';$('indicators').classList.toggle('macro-overview-mode',!query);
    document.querySelectorAll('[data-study]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.study===state.study)));
    document.querySelector('.macro-overview').hidden=query;$('country-context').hidden=query;$('groups').hidden=!query;document.querySelector('.macro-search').hidden=!query;document.querySelector('.macro-list-panel').hidden=!query;
    $('workspace-heading').textContent=query?'指标查询':'趋势分析';$('download-latest').hidden=!query;
  }
  // Fetch only the selected metric. The latest-release cards stay on the live snapshot.
  let historyIndex;
  const historyCache=new WeakMap(),historyRequests=new WeakMap();
  function historical(spec,base){
    if(!historyRequests.has(base)){
      const request=(async()=>{
        historyIndex??=read('data/history/public-index.json');
        const index=await historyIndex;
        if(index.version!==1||!Array.isArray(index.series))throw Error('历史目录格式错误');
        const entry=index.series.find(s=>s.id===spec.id&&s.mode==='extend');
        if(!entry)return base;
        if(entry.path!=='data/history/public-'+spec.id+'.json')throw Error('历史路径错误');
        const merged=M.mergeHistory(spec,base,entry,await read(entry.path));
        historyCache.set(base,merged);
        return merged;
      })().catch(()=>{historyIndex=null;historyRequests.delete(base);return null;});
      historyRequests.set(base,request);
    }
    return historyRequests.get(base);
  }
  function drawDetailChart(){
    const host=$('primary-chart'),spec=catalog?.series.find(s=>s.id===state.id);
    if(!host||!spec||host.clientWidth<=0)return;
    const base=snapshot.series[spec.id];
    host.dataset.drawWidth=String(host.clientWidth);
    host.innerHTML=graph(spec,historyCache.get(base)||base||{});
    ResearchChart.attach(host,chartPoints);
  }
  function renderDetail(){
    const spec=catalog.series.find(s=>s.id===state.id);
    if(!spec){$('detail').innerHTML='<p class="portal-empty">没有匹配指标。</p>';return;}
    const data=snapshot.series[spec.id]||{},source=catalog.sources[spec.source],r=D.readout(spec,data),latest=r.latest;
    const definition = D.detailDefinition(spec,data);
    state.mode = definition.mode === 'headline' ? (spec.id === 'us-payroll' ? 'value' : 'yoy') : definition.mode;
    if(!latest){$('detail').innerHTML='<h2 id="metric-title">'+esc(spec.name)+'</h2><p class="portal-note">待补齐 · '+esc(M.frequency[spec.frequency])+'</p><p>'+link(source.url,'官方来源 ↗')+'</p>';return;}
    const options=D.directory(catalog,snapshot,{country:state.country,group:'',q:'',frequency:'',health:''}).map(s=>'<option value="'+esc(s.id)+'"'+(s.id===state.id?' selected':'')+'>'+esc(s.name)+'</option>').join('');
    const sourceUrl=latest.originalSourceUrl||latest.sourceUrl||data.sourceUrl||source.url;
    $('detail').innerHTML='<div class="macro-trend-head"><div><p class="eyebrow">'+esc(M.frequency[spec.frequency]+' · '+latest.period)+'</p><h2 id="metric-title">'+esc(spec.name)+'</h2></div><label class="macro-indicator-picker">指标<select id="quick-indicator" aria-label="选择趋势指标">'+options+'</select></label><label class="macro-range">范围<select id="years" aria-label="趋势时间范围"><option value="1">近1年</option><option value="3">近3年</option><option value="5">近5年</option><option value="10">近10年</option><option value="0">全部</option></select></label></div>'+
      '<div class="macro-latest"><div><b>'+compact(r.value)+'</b><small>'+esc(r.unit+(r.label?' · '+r.label:''))+'</small></div>'+(r.delta?'<div class="macro-trend-change"><span>'+esc(r.delta.label)+'</span><b>'+(r.delta.value>0?'+':'')+number(r.delta.value)+'</b><small>'+esc(r.delta.unit)+'</small></div>':'')+'</div>'+
      '<div class="macro-detail-forecast">'+E.card(expectations,spec,latest)+'</div>'+
      (data.error?'<p class="macro-state">'+esc(data.error)+'</p>':'')+
      '<div id="primary-chart" class="macro-chart board-chart"></div>'+
      '<div class="macro-trend-footer"><p class="macro-source-line">'+link(sourceUrl,data.latestProvider||(data.provider?.includes('Choice')?data.sourceOrganization+' · Choice':source.name))+'<span>'+esc(spec.adjustment)+'</span>'+(latest.releaseDate?'<time>发布 '+esc(latest.releaseDate)+'</time>':'')+'</p><div><a href="data-notes.html#macro">数据说明</a><button id="download" class="macro-download">下载 CSV</button></div></div>';
    $('quick-indicator').onchange=e=>selectMetric(e.target.value);
    $('years').value=String(state.years);
    $('years').onchange=e=>{state.years=+e.target.value;drawDetailChart();save();};
    const detail=$('primary-chart'),button=$('download'),note=document.createElement('span');
    $('detail').querySelector('.macro-source-line').append(note);
    button.disabled=true;
    historical(spec,data).then(merged=>{
      if(detail!==$('primary-chart')||state.id!==spec.id)return;
      button.disabled=false;
      button.onclick=()=>download(M.csv(spec,merged||data,source),spec.id+'.csv');
      if(!merged){
        note.textContent='早期数据未加载，下载仅含现有快照。';
        const retry=document.createElement('button');
        retry.className='macro-download';retry.textContent='重试';retry.onclick=renderDetail;note.append(retry);
      }else if(merged.history){
        const entry=merged.history;
        note.innerHTML=link(entry.sourceUrl,entry.start+' 起 · '+entry.provider);
        if(entry.note)note.append(' '+entry.note);
        if(!state.years||state.years===10)drawDetailChart();
      }
    });
    drawDetailChart();
  }
  function selectMetric(id){if(!D.directory(catalog,snapshot,state).some(s=>s.id===id)){state.q='';state.group='';state.frequency='';state.health='';}if(state.id!==id)state.mode='value';state.id=id;page=0;render();$('metric-title')?.setAttribute('tabindex','-1');$('metric-title')?.focus({preventScroll:true});}
  function renderOverview(){
    const all=D.core(catalog,state.country,snapshot),available=all.filter(s=>M.rows(snapshot.series[s.id]).length);
    const releases=D.releases(catalog,snapshot,state.country);
    const dashboard = countryDashboards[state.country];
    document.querySelector('.macro-overview').setAttribute('aria-label', dashboard.label + '核心指标');
    $('country-context-title').textContent = dashboard.contextTitle;
    $('country-related').href = dashboard.related.href;
    $('country-related').textContent = dashboard.related.label;
    SiteUI.asOf($('overview-meta'),snapshot.cutoff,[available.length+'/'+all.length+' 项已收录',releases.items.length?'最近发布 '+releases.items[0].releaseDate:''],'快照截至');
    const card=id=>{
      const spec=catalog.series.find(s=>s.id===id);if(!spec)return '';const data=snapshot.series[id]||{},head=D.readout(spec,data),latest=head.latest,delta=head.delta,status=M.status(spec,data);
      return '<button class="board-stat macro-kpi" data-kpi="'+esc(id)+'" aria-pressed="'+(id===state.id)+'" aria-label="'+esc(spec.name+'，'+compact(head.value)+' '+head.unit+'，'+(latest?.period||'暂无数据')+'，查看历史')+'"><span class="macro-kpi-top"><span>'+esc(spec.name)+'</span></span><span class="macro-kpi-period">'+esc((latest?.period||'暂无数据')+' · '+M.frequency[spec.frequency]+(head.label?' · '+head.label:''))+'</span><span class="macro-reading-row"><span class="macro-kpi-reading"><strong class="board-stat-value">'+compact(head.value)+'</strong><small>'+esc(head.unit)+'</small></span>'+'</span><span class="macro-kpi-bottom"><span class="macro-kpi-change '+(delta?.value>0?'macro-up':delta?.value<0?'macro-down':'')+'">'+(delta?esc(delta.label)+' '+(delta.value>0?'+':'')+number(delta.value)+' '+esc(delta.unit):'上期差值 —')+'</span><span class="macro-kpi-previous">上期 '+number(head.previous?.chartValue)+' '+esc(head.unit)+'</span></span>'+'<span class="macro-kpi-meta">'+(latest?.releaseDate?'<span class="macro-kpi-release">发布 '+esc(latest.releaseDate)+'</span>':'')+(status!=='已收录'||data.coverage?.missingPeriods?.length?'<span class="macro-kpi-note" title="'+esc(data.error||status)+'">'+esc(status!=='已收录'?status:'历史存在缺期')+'</span>':'')+(data.coverage?.unpublishedPeriods?.length?'<span class="macro-kpi-context" title="'+esc(data.coverage.unpublishedPeriods[0].reason)+'">'+esc(data.coverage.unpublishedPeriods[0].period)+'官方未发布</span>':'')+'</span><span class="macro-kpi-forecast"></span></button>';
    };
    $('kpi-grid').innerHTML = dashboard.primary.map(card).join('');
    $('context-grid').innerHTML = dashboard.context.map(card).join('');

  }
  function render(){
    if(!catalog)return;$('indicators').hidden=state.view!=='indicators';renderStudy();
    const filtered=D.directory(catalog,snapshot,state),selected={available:filtered.filter(s=>M.rows(snapshot.series[s.id]).length),pending:filtered.filter(s=>!M.rows(snapshot.series[s.id]).length),references:[]},all=filtered;
    if(!all.some(s=>s.id===state.id)){state.id=all.find(s=>s.id===countryDashboards[state.country].primary[0])?.id||all[0]?.id||'';page=0;}renderOverview();
    $('summary').textContent='筛选结果 '+filtered.length+' / '+D.core(catalog,state.country,snapshot).length+' 项';$('count').textContent=filtered.length+' 项';
    $('frequency').value=state.frequency;$('health').value=state.health;
    if(state.frequency||state.health)$('more-filters').open=true;
    $('download-latest').disabled=!selected.available.length;$('download-latest').onclick=()=>download(D.latestCsv(filtered,snapshot,catalog.sources),'macro-'+state.country+'-latest.csv');
    const item=spec=>{const data=snapshot.series[spec.id]||{},latest=M.rows(data).at(-1),head=M.headline(spec,data);return '<button class="macro-item" data-id="'+esc(spec.id)+'" aria-pressed="'+(state.id===spec.id)+'"><strong>'+esc(spec.name)+'</strong><span class="macro-item-value">'+compact(head.value)+' <small>'+esc(head.unit+(head.label?' · '+head.label:''))+'</small></span><small>'+esc((latest?.period||'待补齐')+' · '+M.frequency[spec.frequency])+(M.status(spec,data)==='已收录'?'':' · '+esc(M.status(spec,data)))+'</small></button>';};
    const grouped=(list,draw)=>M.groups.map(g=>{const subset=list.filter(s=>M.groupOf(s.id)?.id===g.id);return subset.length?'<h3 class="macro-group-label">'+esc(g.label)+'</h3>'+subset.map(draw).join(''):'';}).join('');
    $('metric-list').innerHTML=selected.available.length?grouped(selected.available,item):'<p class="portal-empty">'+(state.q?'没有匹配的核心数据。':'月度、季度核心指标待补齐。')+'</p>';
    $('reference-list').innerHTML=selected.references.map(item).join('');$('reference-count').textContent=selected.references.length+' 项';$('reference-details').hidden=!selected.references.length;
    $('reference-details').open=!selected.available.length&&!!selected.references.length||selected.references.some(s=>s.id===state.id);
    $('pending-list').innerHTML=grouped(selected.pending,spec=>'<button class="macro-pending-item" data-id="'+esc(spec.id)+'" aria-pressed="'+(state.id===spec.id)+'">'+esc(spec.name)+'</button>');$('pending-count').textContent=selected.pending.length+' 项';$('pending-details').hidden=!selected.pending.length;
    $('pending-details').open=selected.pending.some(s=>s.id===state.id);
    document.querySelectorAll('[data-group]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.group===state.group)));
    $('search').value=state.q;
    renderDetail();save();
  }
  function renderPredictions(){
    if(!predictions){$('prediction-status').textContent=predictionError?'预测读取失败':'正在读取…';return;}
    ForecastDesk.renderPolymarket(predictions);
  }
  async function read(url){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);try{const response=await fetch(url,{cache:'no-cache',signal:controller.signal});if(!response.ok)throw new Error('HTTP '+response.status);return await response.json();}finally{clearTimeout(timer);}}
  async function loadPredictions(){
    if(predictions||predictionLoading)return;predictionLoading=true;
    try{const value=await read('data/macro/predictions.json');if(!Array.isArray(value.markets))throw new Error('预测格式错误');predictions=value;predictionError=false;}
    catch{predictionError=true;$('retry').hidden=false;}finally{predictionLoading=false;if(state.view==='predictions')renderPredictions();}
  }
  async function load(){
    if(state.view==='fedwatch'){showView();return;}
    if(state.view==='predictions'){predictions=null;showView();return;}
    $('load-state').textContent='正在读取宏观数据…';$('retry').hidden=true;$('skeleton').hidden=false;$('data-warning').hidden=true;
    const results=await Promise.allSettled([read('data/macro/catalog.json'),read('data/macro/snapshot.json'),read('data/consumption-macro/observations.json'),read('data/macro/automatic-series.json'),read('data/macro/expectations.json'),read('data/history/public-latest.json')]);
    $('skeleton').hidden=true;
    if(results[0].status==='fulfilled'&&results[1].status==='fulfilled'){
      const nextCatalog=results[0].value,nextSnapshot=results[1].value;
      if(!Array.isArray(nextCatalog.series)||!nextCatalog.sources||!nextSnapshot.series){$('load-state').textContent='宏观数据格式错误。';$('retry').hidden=false;return;}
      catalog=nextCatalog;snapshot=nextSnapshot;const warnings=[];
      expectations=null;
      if(results[4].status==='fulfilled'){try{expectations=E.validate(results[4].value);}catch{warnings.push('预测数据核验未通过');}}else warnings.push('预测数据读取失败');
      if(results[2].status==='fulfilled'){
        try{const copy=JSON.parse(JSON.stringify(snapshot));M.mergeConsumption(catalog,copy,results[2].value);snapshot=copy;}
        catch{warnings.push('消费披露核验未通过');}
      }else warnings.push('消费披露读取失败');
      if(results[3].status==='fulfilled'){
        try{const c=structuredClone(catalog),copy=structuredClone(snapshot);M.mergeAutomatic(c,copy,results[3].value);catalog=c;snapshot=copy;}
        catch{warnings.push('补充历史核验未通过');}
      }else warnings.push('补充历史读取失败');
      try{M.mergeLatest(catalog,snapshot,results[5].value);}catch{warnings.push('新增披露读取失败');}
      if(warnings.length){$('data-warning').textContent=warnings.join('；')+'。当前展示可用快照，部分指标及历史可能不完整。';$('data-warning').hidden=false;$('retry').hidden=false;}
      snapshot.expectations=expectations;
      const legacy=catalog.series.find(s=>s.country===state.country&&s.category===params.get('category')&&M.groupOf(s.id));
      if(!state.group&&legacy)state.group=M.groupOf(legacy.id).id;
      if(!M.groups.some(g=>g.id===state.group))state.group='';
      $('groups').innerHTML=[{id:'',label:'全部'},...M.groups].map(g=>'<button data-group="'+g.id+'" aria-pressed="'+(state.group===g.id)+'">'+esc(g.label)+'</button>').join('');
      $('load-state').textContent='';render();
    }else{$('load-state').textContent='宏观数据读取失败；请检查网络后重试。';$('retry').hidden=false;}
    showView();
  }
  document.querySelectorAll('.macro-toolbar [data-view]').forEach(b=>b.onclick=e=>{
    if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    e.preventDefault();if(state.view===b.dataset.view)return;
    const u=new URL(location.href);u.searchParams.set('view',b.dataset.view);history.pushState(null,'',u);
    state.view=b.dataset.view;showView();if(state.view==='indicators'&&!catalog)load();
  });
  addEventListener('popstate',()=>location.reload());
  $('search').oninput=e=>{state.q=e.target.value;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{page=0;render();},180);};
  $('frequency').onchange=e=>{state.frequency=e.target.value;page=0;render();};$('health').onchange=e=>{state.health=e.target.value;page=0;render();};
  $('reset-filters').onclick=()=>{clearTimeout(searchTimer);state.q='';state.group='';state.frequency='';state.health='';page=0;render();};
  for (const id of ['kpi-grid', 'context-grid']) {
    $(id).onclick = event => {
      const button = event.target.closest('[data-kpi]');
      if (!button) return;
      clearTimeout(searchTimer);
      selectMetric(button.dataset.kpi);
      if (id === 'context-grid') $('detail').scrollIntoView({block: 'start'});
    };
  }
  let lastWidth=innerWidth;
  addEventListener('resize',()=>{if(lastWidth===innerWidth)return;lastWidth=innerWidth;clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(catalog&&state.view==='indicators')drawDetailChart();},150);});
  $('groups').onclick=e=>{const b=e.target.closest('[data-group]');if(b){state.group=b.dataset.group;state.id='';page=0;render();}};
  for(const id of ['metric-list','reference-list','pending-list'])$(id).onclick=e=>{const b=e.target.closest('[data-id]');if(b)selectMetric(b.dataset.id);};
  document.querySelectorAll('[data-study]').forEach(b=>b.onclick=()=>{state.study=b.dataset.study;render();});
  $('prediction-search').oninput=()=>{predictionExpanded=false;renderPredictions();};$('prediction-category').onchange=()=>{predictionExpanded=false;renderPredictions();};$('retry').onclick=load;
  load();
})();








