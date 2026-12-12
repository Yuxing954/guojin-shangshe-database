(function(){
 'use strict';
 const $=id=>document.getElementById(id),D=SiteData,M=OverseasHotelModel,esc=D.esc,params=new URLSearchParams(location.search),cache=new Map(),sheetCache=new Map();
 let comparisonPage=false;
 const state={researchFocus:params.get('researchFocus')||'',researchDisplay:params.get('researchDisplay')==='change'?'change':'value',company:(comparisonPage?params.get('backCompany'):params.get('company'))||'marriott',tab:comparisonPage?'comparison':params.get('tab')||'overview',mode:params.get('mode')||'单季度',quarter:params.get('quarter')||'',region:params.get('region')||'全球',financeRegion:params.get('financeRegion')||'集团',detailKind:params.get('kind')||'operating',sheet:params.get('sheet')||'经营明细',page:1,query:params.get('q')||'',brandView:params.get('brand')||'scale',from:params.get('from')||'',peers:params.has('peers')?params.get('peers').split(',').filter(Boolean):[params.get('company')||params.get('backCompany')||'marriott'],peerRegion:params.get('peerRegion')||'全球',peerMetric:params.get('peerMetric')||'all',peerDisplay:params.get('peerDisplay')||'change',researchMetric:params.get('researchMetric')||((params.get('tab')||'overview')==='overview'?'RevPAR':'营业收入'),financePeriod:params.get('financePeriod')||'latest',opDisplay:params.get('opDisplay')==='value'?'value':'change'};
 let manifest,data,token=0,compareRun=0,evidence=new Map();const labelStates=new Map(),metricNames=['RevPAR','ADR','OCC'],companyColors=['#346b9f','#b08a4c','#38877d','#93669c'];
 const safeURL=u=>D.link(u);
 function displayCell(v,f=''){if(!M.finite(v))return v??'';let text=f.includes('%')?M.fmt(v*100,1)+'%':M.fmt(v,f.includes('0.00')?2:f.includes('0.0')?1:0);return text+(f.includes(' pp')?' pp':'');}
 function source(r){if(!r)return '';evidence.set(r.id,{...evidence.get(r.id),...r});return '<button class="oh-source" data-source="'+esc(r.id)+'">来源 ↗</button>';}
 function direct(u,label='原公告 ↗'){return safeURL(u)?'<a href="'+esc(safeURL(u))+'" target="_blank" rel="noopener">'+esc(label)+'</a>':'';}
 function table(headers,rows,cls=''){return '<div class="oh-scroll"><table class="oh-table '+cls+'"><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';}
 function option(values,wanted){return values.map(v=>'<option value="'+esc(v)+'"'+(v===wanted?' selected':'')+'>'+esc(v)+'</option>').join('');}
 function select(id,label,values,value){return '<label>'+label+'<select id="'+id+'">'+option(values,value)+'</select></label>';}
 function bind(id,fn){const el=$(id);if(el)el.onchange=()=>{fn(el.value);state.page=1;render();};}
 function normalize(){if(!manifest.quarters.includes(state.quarter))state.quarter=manifest.quarters.at(-1);state.peers=(state.peers??manifest.companies.map(c=>c.id)).filter((id,i,a)=>manifest.companies.some(c=>c.id===id)&&a.indexOf(id)===i);comparisonPage=state.peers.length>1;document.body.dataset.view=comparisonPage?'comparison':'company';$('oh-tabs').hidden=false;if(!['all','revpar','adr','occ'].includes(state.peerMetric))state.peerMetric='all';if(!['value','change'].includes(state.peerDisplay))state.peerDisplay='change';if(!['单季度','年初累计'].includes(state.mode))state.mode='单季度';if(comparisonPage&&state.tab==='operating')state.tab='comparison';if(!comparisonPage&&state.tab==='comparison')state.tab='operating';if(!['overview','operating','comparison','financial','segments','brands','returns','profile','details'].includes(state.tab))state.tab='overview';if(!['operating','financial','raw'].includes(state.detailKind))state.detailKind='operating';if(!['scale','metrics','pipeline','capital'].includes(state.brandView))state.brandView='scale';if(!manifest.quarters.includes(state.from)){state.from=manifest.quarters.filter(q=>q<=state.quarter).slice(-8)[0];}const range=M.range(manifest.quarters,state.from,state.quarter);state.from=range[0];state.quarter=range.at(-1);if(!manifest.sheets.some(s=>s.name===state.sheet))state.sheet=manifest.sheets[0].name;}
 function periodTools(){return select('oh-from','起始季度',manifest.quarters.filter(q=>q<=state.quarter),state.from)+select('oh-period','截至季度',[...manifest.quarters].reverse(),state.quarter)+select('oh-mode','口径',['单季度','年初累计'],state.mode);}
 function bindPeriods(){bind('oh-from',v=>state.from=v);bind('oh-period',v=>state.quarter=v);bind('oh-mode',v=>state.mode=v);}
 function updateURL(){
  CompanyWorkspace.mountActions();
  const u=new URL(location.href),keys=comparisonPage?['tab','researchMetric','financePeriod','financeRegion','mode','quarter','from','peerRegion','peerMetric','peerDisplay']:['company','tab','researchMetric','mode','quarter','region','financeRegion','financePeriod','from','opDisplay'];
  if (!comparisonPage || !state.peers.includes(state.researchFocus)) state.researchFocus = '';
  if (state.researchFocus) u.searchParams.set('researchFocus', state.researchFocus);
  else u.searchParams.delete('researchFocus');
  u.searchParams.set('researchDisplay',state.researchDisplay);for(const k of keys)u.searchParams.set(k,state[k]);u.searchParams.set('peers',state.peers.join(','));u.searchParams.set('company',state.peers[0]||'');
  if(!comparisonPage){u.searchParams.set('kind',state.detailKind);if(state.detailKind==='raw')u.searchParams.set('sheet',state.sheet);else u.searchParams.delete('sheet');if(state.tab==='brands')u.searchParams.set('brand',state.brandView);else u.searchParams.delete('brand');if(state.tab==='details'&&state.query)u.searchParams.set('q',state.query);else u.searchParams.delete('q');}
  history.replaceState(null,'',u);window.HotelWorkspace?.remember();
 }
 function historyTable(html){return '<details class="oh-history"><summary>季度数据</summary>'+html+'</details>';}

 function plotTools(key){
  const checked = labelStates.get(key) ?? !key.startsWith('peer-');
  return '<label class="site-value-option"><input type="checkbox" data-chart-labels data-label-key="'+key+'"'+(checked?' checked':'')+'>显示数值</label>';
 }
 function drawPlot(id,companies,quarters,index,{ids=companies.map(d=>d.company.id),mode=state.mode,region=state.region,display='change'}={}){
  const host=$(id),rows=M.comparisonRows(companies,quarters,{ids,mode,region,metric:index}),key=host.dataset.labelKey,colors=ids.map(id=>companyColors[manifest.companies.findIndex(c=>c.id===id)]),name=metricNames[index],chartOptions={name:name+' · '+region,unit:index===2?'%':'美元',precision:index===2?1:2,changeUnit:index===2?'pct':'%',changePrecision:1,mode:display,valueStyle:'line',colors,legend:'series',gap:1.5,trimEmpty:false};
  const draw=()=>CompanyWorkspace.plot(host,rows,chartOptions);draw();
  const input=host.closest('article').querySelector('[data-chart-labels]');input.onchange=()=>{labelStates.set(key,input.checked);draw();};
 }
 function operating(){
  const all=M.operating(data.operating,{mode:state.mode}),regions=[...new Set(all.map(r=>r.region))];if(!regions.includes(state.region))state.region='全球';
  $('oh-toolbar').innerHTML=periodTools()+select('oh-op-display','图表',['同比','数值'],state.opDisplay==='value'?'数值':'同比')+select('oh-region','地区',regions,state.region)+'<button id="oh-export-view">导出当前地区</button>';
  const row=all.find(r=>r.quarter===state.quarter&&r.region===state.region),metrics=['RevPAR','ADR','OCC'];
  let html='<div class="oh-kpis">'+metrics.map((m,i)=>'<article class="oh-kpi"><span>'+m+'</span><strong>'+M.fmt(row?.values[i],i===2?1:2)+'<small>'+(i===2?'%':'美元')+'</small></strong><div class="oh-growth '+(row?.changes[i]<0?'oh-negative':'')+'">同比 '+M.growth(row?.changes[i],i===2)+'</div></article>').join('')+'</div>';
  const quarters=M.range(manifest.quarters,state.from,state.quarter),tableQuarters=[...quarters].reverse();
  metrics.forEach((m,i)=>{html+='<article class="oh-block"><div class="oh-block-head"><h3>'+m+(state.opDisplay==='change'?'同比'+(i===2?'变化':''):'数值')+'</h3><small>'+esc(state.region+' · '+state.mode+' · '+(state.opDisplay==='change'?(i===2?'pct':'%'):(i===2?'%':'美元')))+'</small>'+plotTools('operating-'+i)+'</div>'+'<div class="oh-plot" id="oh-op-plot-'+i+'" data-label-key="operating-'+i+'"></div>'+historyTable(table(['地区',...tableQuarters],regions.map(region=>'<tr><td>'+esc(region)+'</td>'+tableQuarters.map(q=>{const r=all.find(r=>r.region===region&&r.quarter===q);return '<td><span>'+M.fmt(r?.values[i],i===2?1:2)+(i===2&&M.finite(r?.values[i])?'%':'')+'</span><small class="'+(r?.changes[i]<0?'oh-negative':'')+'">'+M.growth(r?.changes[i],i===2)+'</small></td>';}).join('')+'</tr>')))+'</article>';});
  $('oh-content').innerHTML=html;metrics.forEach((m,i)=>drawPlot('oh-op-plot-'+i,[data],quarters,i,{display:state.opDisplay}));bindPeriods();bind('oh-region',v=>state.region=v);bind('oh-op-display',v=>state.opDisplay=v==='数值'?'value':'change');$('oh-export-view').onclick=()=>exportOperating(all.filter(r=>r.region===state.region&&quarters.includes(r.quarter)));
 }

 async function comparison(){
  const run=++compareRun;
  $('oh-workspace').setAttribute('aria-busy','true');
  const all=await Promise.all(manifest.companies.filter(c=>state.peers.includes(c.id)).map(loadCompany));if(run!==compareRun||state.tab!=='comparison')return;$('oh-status').textContent='';
  const selected=state.peers.map(id=>all.find(d=>d.company.id===id)),regions=['全球',...new Set(selected.flatMap(d=>d.operating.map(r=>r.region)).filter(r=>r!=='全球'))];if(!regions.includes(state.peerRegion))state.peerRegion='全球';
  $('oh-toolbar').innerHTML='<div class="oh-peer-filters">'+periodTools()+select('oh-peer-region','地区',regions,state.peerRegion)+select('oh-peer-display','显示',['同比','数值'],state.peerDisplay==='value'?'数值':'同比')+'<button id="oh-export-view"'+(!selected.length?' disabled':'')+'>导出对比数据</button></div>';
  bindPeriods();bind('oh-peer-region',v=>state.peerRegion=v);bind('oh-peer-metric',v=>state.peerMetric=({'全部指标':'all',RevPAR:'revpar',ADR:'adr',OCC:'occ'})[v]);bind('oh-peer-display',v=>state.peerDisplay=v==='数值'?'value':'change');
  $('oh-profile').innerHTML='<div><h2>'+esc(manifest.companies.filter(c=>state.peers.includes(c.id)).map(c=>c.name).join(' · '))+'</h2><p>'+esc(state.peerRegion+' · '+state.mode)+'</p></div>';
  if(!selected.length){$('oh-content').innerHTML='<div class="oh-empty">请选择公司</div>';return;}
  const quarters=M.range(manifest.quarters,state.from,state.quarter),series=selected.map(d=>({...d,operating:M.operating(d.operating,{mode:state.mode,region:state.peerRegion})})),current=series.map(d=>({company:d.company,row:d.operating.find(r=>r.quarter===state.quarter)}));
  let html='<article class="oh-block"><div class="oh-block-head"><h3>'+esc(state.quarter)+' · '+esc(state.peerRegion)+'</h3><small>'+esc(state.mode)+'</small></div>'+table(['集团','RevPAR 美元','ADR 美元','OCC'],current.map(({company,row})=>'<tr><td>'+esc(company.name)+'</td>'+[0,1,2].map(i=>'<td>'+M.fmt(row?.values[i],i===2?1:2)+(i===2&&M.finite(row?.values[i])?'%':'')+'<small>'+M.growth(row?.changes[i],i===2)+'</small></td>').join('')+'</tr>'),'oh-comparison')+'</article>';
  const metrics=[0,1,2];
  metrics.forEach(i=>{const change=state.peerDisplay==='change',title=metricNames[i]+(change?(i===2?'同比变化':'同比'):'数值'),columns=[...quarters].reverse(),key='peer-'+i;html+='<article class="oh-block"><div class="oh-block-head"><h3>'+title+'</h3><small>'+(change?(i===2?'pct':'%'):(i===2?'%':'美元'))+'</small>'+plotTools(key)+'</div><div class="oh-plot" id="oh-peer-plot-'+i+'" data-label-key="'+key+'"></div>'+historyTable(table(['集团',...columns],series.map(d=>'<tr><td>'+esc(d.company.name)+'</td>'+columns.map(q=>{const r=d.operating.find(r=>r.quarter===q);return '<td>'+(change?M.growth(r?.changes[i],i===2):M.fmt(r?.values[i],i===2?1:2)+(i===2&&M.finite(r?.values[i])?'%':''))+'</td>';}).join('')+'</tr>')))+'</article>';});
  $('oh-content').innerHTML=html;metrics.forEach(i=>drawPlot('oh-peer-plot-'+i,all,quarters,i,{ids:state.peers,region:state.peerRegion,display:state.peerDisplay}));
  $('oh-export-view').onclick=()=>exportOperating(series.flatMap(d=>d.operating.filter(r=>quarters.includes(r.quarter))),'海外酒店_'+state.peerRegion+'_同业对比.csv');
 }
 function financial(){
  const regions=[...new Set(data.finance.map(r=>r.region))];if(!regions.includes(state.financeRegion))state.financeRegion=regions[0];
  const matrix=M.financeMatrix(data.finance,state.financeRegion),periods=[...matrix.periods].reverse(),periodLabels=periods.map(p=>p+(matrix.rows.some(r=>r.period===p&&/测算/.test(r.method))?' · 测算':'')),metrics=matrix.metrics;
  if(!periods.includes(state.financePeriod))state.financePeriod=periods[0];const current=state.financePeriod;
  $('oh-toolbar').innerHTML=select('oh-fin-region','范围',regions,state.financeRegion)+select('oh-fin-period','报告期',periods,current)+'<span class="oh-tag">百万美元</span><button id="oh-export-view">'+(state.financeRegion==='集团'?'导出集团及地区':'导出财务数据')+'</button>';
  let html='<div class="oh-kpis">';
  for(const metric of ['营业收入',state.financeRegion==='集团'?'归母净利润':'分部利润','营业利润']){const r=matrix.rows.find(r=>r.metric===metric&&r.period===current),change=M.financialChange(matrix.rows,r);html+='<article class="oh-kpi"><span>'+esc(metric)+'</span><strong>'+M.fmt(r?.value,0)+'</strong><div class="oh-growth">'+esc(current||'')+'</div><div class="oh-growth">'+esc(change?.label||'')+'</div></article>';}
  html+='</div>';
  if(state.financeRegion==='集团'){
   const segment=M.regionalFinance(data.finance,current);
   html+='<article class="oh-block" id="oh-regional-finance"><div class="oh-block-head"><h3>分地区财务 · '+esc((current||'')+(segment.rows.some(r=>/测算/.test(r.method))?' · 测算':''))+'</h3><small>分部口径 · 百万美元</small></div>'+(segment.rows.length?table(['地区 / 分部',...segment.metrics],segment.regions.map(region=>'<tr data-finance-region="'+esc(region)+'"><td>'+esc(region)+'</td>'+segment.metrics.map(metric=>{const r=segment.rows.find(r=>r.region===region&&r.metric===metric),change=M.financialChange(data.finance,r);return '<td>'+M.fmt(r?.value,0)+'<small>'+esc(change?.label||'')+'</small></td>';}).join('')+'</tr>'),'oh-region-finance-table'):'<div class="oh-empty">暂无分地区财务数据</div>')+'</article>';
  }
  html+='<article class="oh-block"><div class="oh-block-head"><h3>'+esc(state.financeRegion)+'财务</h3><small>百万美元</small></div>'+table(['指标',...periodLabels],metrics.map(m=>'<tr><td>'+esc(m)+'</td>'+periods.map(p=>{const r=matrix.rows.find(r=>r.metric===m&&r.period===p),change=M.financialChange(matrix.rows,r);return '<td>'+M.fmt(r?.value,0)+'<small>'+esc(change?.label||'')+'</small></td>';}).join('')+'</tr>'))+'</article>';
  $('oh-content').innerHTML=html;bind('oh-fin-region',v=>{state.financeRegion=v;state.financePeriod='latest';});bind('oh-fin-period',v=>state.financePeriod=v);$('oh-export-view').onclick=()=>exportFinance(state.financeRegion==='集团'?data.finance:matrix.rows);
 }
 function brands(){
  $('oh-toolbar').innerHTML=select('oh-brand','内容',['品牌规模','品牌经营','开发管线','收费与资本'],state.brandView==='scale'?'品牌规模':state.brandView==='metrics'?'品牌经营':state.brandView==='pipeline'?'开发管线':'收费与资本');let html='';
  if(state.brandView==='scale')html='<article class="oh-block"><div class="oh-block-head"><h3>品牌规模</h3><small>'+esc(data.snapshotDate||'2026-06-30')+'</small></div>'+table(['品牌或产品','物业或酒店数','房间数'],data.brandScale.map(r=>'<tr><td>'+esc(r.label)+'</td><td>'+M.fmt(r.properties,0)+'</td><td>'+M.fmt(r.rooms,0)+'</td></tr>'))+'</article>';
  else if(state.brandView==='metrics')html='<article class="oh-block"><div class="oh-block-head"><h3>品牌经营</h3><small>'+esc(data.snapshotPeriod||'2026Q2')+'</small></div>'+(data.brandMetrics.length?table(['品牌或层级','RevPAR 美元','同比','ADR 美元','同比','OCC','OCC变化 pp'],data.brandMetrics.map(r=>'<tr><td>'+esc(r.label)+'</td><td>'+M.fmt(r.values[0])+'</td><td>'+M.growth(r.changes[0])+'</td><td>'+M.fmt(r.values[1])+'</td><td>'+M.growth(r.changes[1])+'</td><td>'+M.fmt(r.values[2],1)+'%</td><td>'+M.growth(r.changes[2],true)+'</td></tr>')):'<div class="oh-empty">暂无品牌量价数据</div>')+'</article>';
  else if(state.brandView==='pipeline')html='<article class="oh-block"><h3>品牌开发管线</h3><small>'+esc(data.snapshotDate||'2026-06-30')+'</small>'+(data.pipeline.length?table(['品牌或产品','管线酒店数','管线房间数'],data.pipeline.map(r=>'<tr><td>'+esc(r.label)+'</td><td>'+M.fmt(r.properties,0)+'</td><td>'+M.fmt(r.rooms,0)+'</td></tr>')):'<div class="oh-empty">暂无分品牌管线数据</div>')+'</article>';
  else html=[...new Set(data.capital.map(r=>r.section))].map(section=>{const rows=data.capital.filter(r=>r.section===section),heads=[...new Set(rows.flatMap(r=>r.fields.map(f=>f[0])))];return '<article class="oh-block"><h3>'+esc(section)+'</h3>'+table(heads,rows.map(r=>'<tr>'+heads.map(k=>'<td>'+esc(displayCell(r.fields.find(f=>f[0]===k)?.[1],r.formats?.[k]))+'</td>').join('')+'</tr>'),'oh-capital')+'</article>';}).join('');
  $('oh-content').innerHTML=html;bind('oh-brand',v=>state.brandView=({'品牌规模':'scale','品牌经营':'metrics','开发管线':'pipeline','收费与资本':'capital'})[v]);
 }
 function profile(){
  $('oh-toolbar').innerHTML='';$('oh-content').innerHTML='<article class="oh-block"><h3>集团概况</h3>'+data.profile.map(p=>'<p class="oh-profile-copy">'+esc(p)+'</p>').join('')+table(['项目','内容'],data.overview.map(([k,v])=>'<tr><td>'+esc(k)+'</td><td>'+esc(v)+'</td></tr>'),'oh-profile-table')+'</article><article class="oh-block"><h3>公告索引</h3>'+table(['季度','资料','来源'],data.announcements.map(a=>'<tr><td>'+esc(a.quarter)+'</td><td>'+esc(a.role)+'</td><td>'+direct(a.source)+'</td></tr>'))+'</article>';
 }
 function exportOperating(rows,filename){D.downloadCsv(rows.map(r=>({'集团':r.company,'季度':r.quarter,'期间':r.period,'口径':r.mode,'地区':r.region,'原地区':r.originalRegion,'样本组':r.group,'RevPAR 美元':r.values[0],'RevPAR同比 %':r.changes[0],'ADR 美元':r.values[1],'ADR同比 %':r.changes[1],'OCC %':r.values[2],'OCC变化 pp':r.changes[2],'来源':r.source,'原文定位':r.where,'工作簿定位':r.workbookCell})),filename||data.company.name+'_经营数据.csv');window.HotelWorkspace?.notify('已导出 '+rows.length+' 条');}
 function exportFinance(rows){D.downloadCsv(rows.map(r=>({'集团':r.company,'期间':r.period,'范围':r.region,'指标':r.metric,'金额':r.value,'单位':r.unit,'口径':r.basis,'披露或复算':r.method,'来源':r.source,'原文定位':r.where,'工作簿定位':r.workbookCell,'上年同期':M.financialChange(data.finance,r)?.base.value,'同比 %':M.financialChange(data.finance,r)?.percent,'同比状态':M.financialChange(data.finance,r)?.label})),data.company.name+'_财务数据.csv');window.HotelWorkspace?.notify('已导出 '+rows.length+' 条');}
 async function details(){CompanyWorkspace.begin();
  const kinds=['经营明细','财务明细','工作簿原表'];$('oh-toolbar').innerHTML=select('oh-kind','类别',kinds,state.detailKind==='operating'?kinds[0]:state.detailKind==='financial'?kinds[1]:kinds[2])+(state.detailKind==='raw'?'<span class="oh-tag">四集团原表</span>'+select('oh-sheet','原表',manifest.sheets.map(s=>s.name),state.sheet):'<input id="oh-query" type="search" placeholder="期间、地区、指标" aria-label="明细搜索" value="'+esc(state.query)+'">')+'<button id="oh-clear">清除筛选</button><button id="oh-export-view">导出当前数据</button>';
  $('oh-clear').onclick=()=>{state.query='';state.page=1;render();};bind('oh-kind',v=>{state.detailKind=v===kinds[0]?'operating':v===kinds[1]?'financial':'raw';state.query='';});bind('oh-sheet',v=>state.sheet=v);
  if(state.detailKind==='raw'){
   const selected=manifest.sheets.find(s=>s.name===state.sheet);if(!sheetCache.has(selected.file))sheetCache.set(selected.file,await D.json(selected.file));if(state.tab!=='details'||state.detailKind!=='raw'||selected.name!==state.sheet)return;
   const grid=sheetCache.get(selected.file),pageRows=grid.rows.slice((state.page-1)*35,state.page*35);
   const val=c=>{if(!c)return '';let text=c.v;if(M.finite(text)){text=c.f?.includes('%')?M.fmt(text*100,1)+'%':M.fmt(text,c.f?.includes('0.00')?2:c.f?.includes('0.0')?1:0);if(c.f?.includes(' pp'))text+=' pp';}return c.url?direct(c.url,String(text)):esc(text);};
   $('oh-content').innerHTML='<article class="oh-block"><h3>'+esc(grid.name)+'</h3>'+table(['行',...Array.from({length:grid.columns},(_,i)=>String.fromCharCode(65+i))],pageRows.map(r=>'<tr><td>'+r.r+'</td>'+Array.from({length:grid.columns},(_,i)=>'<td>'+val(r.cells.find(c=>c.c===i+1))+'</td>').join('')+'</tr>'),'oh-raw')+pager(grid.rows.length,35)+'</article>';
   $('oh-export-view').onclick=()=>D.downloadCsv(grid.rows.map(r=>Object.fromEntries([['原表行',r.r],...Array.from({length:grid.columns},(_,i)=>[String.fromCharCode(65+i),r.cells.find(c=>c.c===i+1)?.v??null])])),grid.name+'.csv');pageBind(grid.rows.length,35);CompanyWorkspace.enhance();return;
  }
  const isOp=state.detailKind==='operating',all=isOp?data.operating:data.finance,rows=M.search(all,state.query).sort((a,b)=>M.periodRank(b.period)-M.periodRank(a.period)),pageRows=rows.slice((state.page-1)*35,state.page*35);
  const headers=isOp?['期间','口径','地区','RevPAR 美元','同比','ADR 美元','同比','OCC','OCC变化','来源']:['期间','范围','指标','百万美元','来源'];
  $('oh-content').innerHTML='<article class="oh-block"><div class="oh-block-head"><h3>'+esc(isOp?'经营明细':'财务明细')+'</h3><small>'+rows.length+' 条</small></div>'+table(headers,pageRows.map(r=>isOp?'<tr><td>'+esc(r.period)+'</td><td>'+esc(r.mode)+'</td><td>'+esc(r.region)+'</td><td>'+M.fmt(r.values[0])+'</td><td>'+M.growth(r.changes[0])+'</td><td>'+M.fmt(r.values[1])+'</td><td>'+M.growth(r.changes[1])+'</td><td>'+M.fmt(r.values[2],1)+(M.finite(r.values[2])?'%':'')+'</td><td>'+M.growth(r.changes[2],true)+'</td><td>'+source(r)+'</td></tr>':'<tr><td>'+esc(r.period)+'</td><td>'+esc(r.region)+'</td><td>'+esc(r.metric)+'</td><td>'+M.fmt(r.value,0)+'</td><td>'+source({...r,comparison:M.financialChange(data.finance,r)})+'</td></tr>'))+pager(rows.length,35)+'</article>';
  $('oh-query').oninput=DUMMY=>{state.query=$('oh-query').value;state.page=1;updateURL();const at=$('oh-query').selectionStart;details().then(()=>{$('oh-query')?.focus();$('oh-query')?.setSelectionRange(at,at);});};$('oh-export-view').onclick=()=>isOp?exportOperating(rows):exportFinance(rows);pageBind(rows.length,35);CompanyWorkspace.enhance();
 }
 function pager(count,size){return '<div class="oh-pagination"><span>'+state.page+' / '+Math.max(1,Math.ceil(count/size))+' · '+count+' 条</span><input id="oh-jump" type="number" min="1" max="'+Math.max(1,Math.ceil(count/size))+'" value="'+state.page+'" aria-label="跳转页码"><button id="oh-go">跳转</button><button id="oh-prev" '+(state.page<=1?'disabled':'')+'>上一页</button><button id="oh-next" '+(state.page*size>=count?'disabled':'')+'>下一页</button></div>';}
 function pageBind(count,size){if($('oh-go'))$('oh-go').onclick=()=>{state.page=Math.max(1,Math.min(Math.ceil(count/size)||1,Math.trunc(Number($('oh-jump').value))||1));details();};if($('oh-jump'))$('oh-jump').onkeydown=e=>{if(e.key==='Enter')$('oh-go').click();};if($('oh-prev'))$('oh-prev').onclick=()=>{state.page--;details();};if($('oh-next'))$('oh-next').onclick=()=>{state.page++;details();};}
 function researchFinance(rows){
  const result=[...rows],groups=new Map();for(const r of rows){if(!/Q[1-4]$/.test(r.period))continue;const key=JSON.stringify([r.region,r.metric,r.unit,r.basis]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
  for(const group of groups.values())for(const year of new Set(group.map(r=>r.period.slice(0,4))))for(const [suffix,count] of [['H1',2],['9M',3],['FY',4]]){const period=year+suffix;if(result.some(r=>r.period===period&&r.region===group[0].region&&r.metric===group[0].metric))continue;const inputs=Array.from({length:count},(_,i)=>group.filter(r=>r.period===year+'Q'+(i+1)));if(inputs.some(a=>a.length!==1||!M.finite(a[0].value)))continue;const rr=inputs.map(a=>a[0]);result.push({...rr[0],id:rr[0].id+'-sum-'+period,period,value:rr.reduce((n,r)=>n+r.value,0),method:'计算：同口径完整单季相加',where:rr.map(r=>r.period+' '+r.where).join('；'),note:rr.map(r=>r.period+' '+r.source).join('；'),inputRecords:JSON.stringify(rr.map(r=>({id:r.id,period:r.period,value:r.value,source:r.source,where:r.where})))});}
  return result;
 }
 const marginInputs = new Map([['归母净利率','归母净利润'], ['营业利润率','营业利润']]);
 const tone = value => value > 0 ? 'up' : value < 0 ? 'down' : '';
 function reportLabel(value) {
  return value.replace(/^\d{2}(\d{2})/, '$1').replace('9M', 'Q1-3');
 }
 function researchSelect(id, label, values, current) {
  return '<label>' + label + '<select id="' + id + '">' + values.map(value =>
   '<option value="' + esc(value) + '"' + (value === current ? ' selected' : '') + '>' +
   esc(reportLabel(value)) + '</option>').join('') + '</select></label>';
 }
 function evidenceButton(record, content, label) {
  if (!record) return content;
  evidence.set(record.id, record);
  return '<button type="button" class="or-evidence" data-source="' + esc(record.id) +
   '" title="查看来源与口径" aria-label="' + esc(label + '，查看来源与口径') + '">' + content + '</button>';
 }
 function financialReading(company, metric, period, at) {
  const numerator = marginInputs.get(metric);
  if (!numerator) {
   const raw = at(company, metric, period);
   const change = M.financialChange(company.finance, raw);
   return {
    value: raw?.value ?? null, change: change?.percent ?? null,
    direction: change?.delta, label: change?.label.replace(/^同比\s*/, '') || '',
    record: raw && {...raw, id: company.company.id + '-' + raw.id, comparison: change}
   };
  }
  const ratio = date => {
   const profit = at(company, numerator, date);
   const revenue = at(company, '营业收入', date);
   if (!M.finite(profit?.value) || !M.finite(revenue?.value) || !revenue.value || profit.unit !== revenue.unit) return null;
   return 100 * profit.value / revenue.value;
  };
  const value = ratio(period);
  const prior = ratio(M.previous(period));
  const change = M.finite(value) && M.finite(prior) ? value - prior : null;
  const input = at(company, numerator, period);
  const denominator = at(company, '营业收入', period);
  return {
   value, change, direction: change,
   label: M.finite(change) ? (change>0?'+':'') + M.fmt(change,Math.abs(change)<0.005 && change!==0 ? 3 : 2) + 'pct' : '',
   record: M.finite(value) ? {
    ...input, id: company.company.id + '-' + input.id + '-margin', metric, value, unit: '%',
    method: '计算', where: numerator + ' · ' + input.where + '；营业收入 · ' + denominator.where,
    note: numerator + ' ÷ 营业收入 × 100% = ' + M.fmt(input.value) + ' ÷ ' + M.fmt(denominator.value) +
     ' × 100%（' + input.unit + '）' + (input.note ? '。' + input.note : '')
   } : null
  };
 }
 function companyColor(id) {
  return companyColors[manifest.companies.findIndex(c => c.id === id)];
 }
 function companyHeading({company}) {
  const focused = company.id === state.researchFocus;
  const label = focused ? '恢复所有公司趋势' : '单看' + company.name + '趋势';
  return '<th scope="col"><button class="or-company" type="button" title="' + esc(label) + '" ' +
   'aria-label="' + esc(label) + '" data-or-company="' + esc(company.id) + '" aria-pressed="' + focused + '">' +
   '<i style="background:' + companyColor(company.id) + '"></i>' + esc(company.name) +
   '<small>' + esc(company.ticker.split(' ').at(-1)) + '</small></button></th>';
 }
 function operatingReading(d, metric, date) {
  const row = d.operating.find(r => r.quarter === date && r.mode === state.mode && r.region === '全球');
  const i = metricNames.indexOf(metric);
  const change = row?.changes[i];
  return {
   value:row?.values[i] ?? null, change, direction:change,
   label:M.finite(change) ? M.growth(change,i===2).replace(' pp','pct') : '',
   record:row && {...row,id:d.company.id + '-' + row.id}
  };
 }
 function matrixReading(reading, company, metric, showChange) {
  const percent = marginInputs.has(metric) || metric === 'OCC';
  const formatted = M.fmt(reading.value, metric === 'OCC' ? 1 : 2) +
   (percent && M.finite(reading.value) ? '%' : '');
  const change = showChange && reading.label ?
   '<span class="or-yoy ' + tone(reading.direction) + '">' + esc(reading.label) + '</span>' : '';
  const missing = !M.finite(reading.value);
  const label = [company.name, metric, formatted, showChange ? reading.label : ''].join(' ');
  return '<td' + (missing ? ' class="or-missing" title="本期暂无可比披露"' : '') + '>' +
   evidenceButton(reading.record, formatted + change, label) + '</td>';
 }
 function matrixRows(all, metrics, end, at) {
  const single = all.length === 1;
  return metrics.map(metric => {
   const active = state.researchMetric === metric;
   const operating = metricNames.includes(metric);
   const read = (d,p) => operating ? operatingReading(d,metric,p) : financialReading(d,metric,p,at);
   const cells = all.map(d => {
    const reading = read(d,end);
    const latest = matrixReading(reading,d.company,metric,!single);
    if (!single) return latest;
    const before = read(d,M.previous(end));
    const prior = matrixReading(before,d.company,metric,false);
    // A published OCC change can differ from the subtraction of rounded occupancy figures.
    if (marginInputs.has(metric) || metric === 'OCC') {
     return latest + prior + '<td colspan="2" class="' + tone(reading.direction) + '">' +
      esc(reading.label || '—') + '</td>';
    }
    const compatible = operating || reading.record?.comparison?.base?.period === M.previous(end);
    const delta = compatible && M.finite(reading.value) && M.finite(before.value) ? reading.value-before.value : null;
    const difference = M.finite(delta) ? (delta > 0 ? '+' : '') + M.fmt(delta,2) : '—';
    return latest + prior +
     '<td class="' + tone(delta) + '">' + difference + '</td>' +
     '<td class="' + tone(reading.direction) + '">' + esc(reading.label || '—') + '</td>';
   }).join('');
   return '<tr' + (active ? ' class="or-current"' : '') + '><td><button type="button" data-research-metric="' +
    esc(metric) + '" aria-pressed="' + active + '" title="查看' + esc(metric) + '趋势">' + esc(metric) + '</button></td>' + cells + '</tr>';
  }).join('');
 }
 function financePanel(all, metrics, period, at) {
  const margins = Array.from(marginInputs.keys()).filter(metric =>
   metrics.includes(marginInputs.get(metric)) && metrics.includes('营业收入'));
  const overview = state.tab === 'overview';
  const choices = [...metrics, ...margins, ...(overview ? metricNames : [])];
  if (!choices.includes(state.researchMetric)) state.researchMetric = choices[0] || '营业收入';
  const single = all.length === 1;
  const columns = single ? 5 : all.length + 1;
  const heads = single ? '<th>指标</th><th>本期</th><th>去年同期</th><th>增减</th><th>同比</th>' :
   '<th>指标 / 同比</th>' + all.map(companyHeading).join('');
  const financialRows = matrixRows(all,metrics,period,at);
  const operatingRows = overview ? '<tbody class="or-operating"><tr class="or-section"><th colspan="' + columns + '">' +
   '<div class="or-periods"><b>全球经营</b><span>美元 / %</span>' +
   researchSelect('oh-period','截至',[...manifest.quarters].reverse(),state.quarter) +
   select('oh-mode','口径',['单季度','年初累计'],state.mode) + '</div></th></tr>' +
   matrixRows(all,metricNames,state.quarter,at) + '</tbody>' : '';
  const unavailable = all.filter(d => !metrics.some(m=>M.finite(at(d,m,period)?.value)));
  const gap = unavailable.length ? '<div class="or-gap">' + esc(unavailable.map(d=>d.company.name).join('、')) +
   ' · ' + esc(reportLabel(period)) + ' 暂无该口径财务数据</div>' : '';
  const modes = [['value','数值'],['change','同比']].map(([key,text]) =>
   '<button type="button" data-research-display="' + key + '" aria-pressed="' +
   (state.researchDisplay === key) + '">' + text + '</button>').join('');
  const focused = all.find(d=>d.company.id===state.researchFocus);
  const focus = focused ? '<button type="button" id="or-reset" title="恢复所有公司趋势">' +
   esc(focused.company.name) + ' ×</button>' : '';
  return '<div class="or-analysis"><article class="or-matrix">' +
   '<div class="or-head"><h3>同报告期财务 · ' + esc(reportLabel(period)) + '</h3><small>百万美元 / %</small></div>' +
   '<div class="or-scroll"><table class="or-finance"><thead><tr>' + heads + '</tr></thead>' +
   '<tbody>' + financialRows + '</tbody><tbody class="or-margins">' + matrixRows(all,margins,period,at) +
   '</tbody>' + operatingRows + '</table></div>' + gap + '</article>' +
   '<article class="or-trends"><div class="or-head">' +
   '<select id="oh-trend-metric" aria-label="趋势指标">' + option(choices,state.researchMetric) + '</select>' +
   '<div class="site-segment or-display" role="group" aria-label="趋势显示">' + modes + '</div>' +
   '<span data-chart-annotation-slot></span></div><div class="or-trend-meta">' + focus +
   '<span id="or-series-context"></span></div><div id="oh-research-trend" class="oh-plot"></div></article></div>';
 }

 function researchTrend(companies, at, period) {
  const all = state.researchFocus ? companies.filter(d => d.company.id === state.researchFocus) : companies;
  const host = $('oh-research-trend');
  if (!host) return;
  const quarterly = /Q[1-4]$/.test(period);
  const dates = quarterly ? M.range(manifest.quarters, state.from, period) :
   Array.from({length: Number(period.slice(0,4)) - Number(state.from.slice(0,4)) + 1},
    (_,i) => (Number(state.from.slice(0,4)) + i) + period.slice(4));
  const metric = state.researchMetric;
  const margin = marginInputs.has(metric);
  const operatingIndex = metricNames.indexOf(metric);
  const history = operatingIndex >= 0 ? M.comparisonRows(all, M.range(manifest.quarters,state.from,state.quarter), {
   mode:state.mode, region:'全球', metric:operatingIndex
  }) : dates.map(p => ({
   period: p,
   values: all.map(d => {
    const reading = financialReading(d, metric, p, at);
    return {name:d.company.name, value:reading.value, change:reading.change};
   })
  }));
  const colors = all.map(d => companyColor(d.company.id));
  const scope = operatingIndex >= 0 ? '全球 · ' + state.mode : state.financeRegion;
  const start = history[0]?.period;
  const end = history.at(-1)?.period;
  $('or-series-context').textContent = scope + (start ? '  ' + reportLabel(start) + ' – ' + reportLabel(end) : '');
  const reset = $('or-reset');
  if (reset) reset.onclick = () => { state.researchFocus = ''; render(); };
  $('oh-content').querySelectorAll('[data-or-company]').forEach(button => {
   button.onclick = () => {
    const id = button.dataset.orCompany;
    state.researchFocus = id === state.researchFocus ? '' : id;
    render();
   };
  });
  SiteCharts.drawPaired(host, history, {
   name: metric, unit: margin || operatingIndex === 2 ? '%' : operatingIndex >= 0 ? '美元' : '百万美元',
   changeUnit: margin || operatingIndex === 2 ? 'pct' : '%', layout:'spacious',
   mode: state.researchDisplay, valueStyle: 'line', legend:'series', gap:1.5,
   trimEmpty:false, colors, basis:operatingIndex >= 0 ? '全球 · ' + state.mode : state.financeRegion, source:'公司公告及财务报表'
  });
  bind('oh-trend-metric', value => state.researchMetric = value);
  $('oh-content').querySelectorAll('[data-research-metric]').forEach(button => {
   button.onclick = () => { state.researchMetric = button.dataset.researchMetric; render(); };
  });
  $('oh-content').querySelectorAll('[data-research-display]').forEach(button => {
   button.onclick = () => { state.researchDisplay = button.dataset.researchDisplay; render(); };
  });
 }
 function scalePanel(all,snapshot) {
  const entries = all.map(d => {
   const s = snapshot(d);
   const total = s?.brandScale?.find(r => /^(Grand Total|Total system|System-wide|Global system size)$/.test(r.label));
   const pipeline = s?.capital?.find(r => /开发规模/.test(r.section));
   const fields = Object.fromEntries(pipeline?.fields || []);
   const scaleURL = total?.source || s?.source;
   const pipelineURL = pipeline?.source || s?.source;
   const disclosure = (v,k) => v == null ? '—' : esc(displayCell(v,pipeline?.formats?.[k]));
   const link = (url,label) => direct(url,label) || esc(label);
   const growth = fields['净增房同比'];
   return '<tr><td><i class="or-company-dot" style="background:' + companyColor(d.company.id) + '"></i>' + esc(d.company.name) + '</td><td>' + M.fmt(total?.properties,0) + '</td>' +
    '<td>' + M.fmt(total?.rooms,0) + '</td><td class="' + tone(growth) + '">' +
    disclosure(growth,'净增房同比') + '</td><td>' + disclosure(fields['管线酒店或物业'],'管线酒店或物业') +
    '</td><td>' + disclosure(fields['管线房间'],'管线房间') + '</td><td>' +
    (total ? link(scaleURL,total.label) : '—') + (pipeline ? '<small>' +
     link(pipelineURL,fields['提示'] || '开发管线') + '</small>' : '') + '</td></tr>';
  });
  return '<article class="or-scale"><h3>开业规模与开发管线 · ' + esc(reportLabel(state.quarter)) +
   '</h3>' + table(['集团','酒店或物业数','客房数','净增房同比','管线酒店或物业','管线房间','统计范围 / 来源'],entries) + '</article>';
 }

 async function researchPeers(){
  const run=++compareRun,all=(await Promise.all(state.peers.map(id=>loadCompany(manifest.companies.find(c=>c.id===id))))).map(d=>({...d,finance:researchFinance(d.finance)}));if(run!==compareRun)return;
  const financial = all.flatMap(d => d.finance.map(r => ({...r,id:d.company.id+'-'+r.id})));
  const periods = [...new Set([state.quarter, ...financial.map(r => r.period)])]
   .sort((a,b) => M.periodRank(b) - M.periodRank(a) || b.localeCompare(a));
  const period = periods.includes(state.financePeriod) ? state.financePeriod : state.quarter;
  const regions = [...new Set(financial.map(r => r.region))];
  if (!regions.includes(state.financeRegion)) state.financeRegion = '集团';
  const region = state.financeRegion;
  const rows = financial.filter(r => r.region === region);
  const metrics = [...new Set(rows.map(r => r.metric))];
  const at = (d,m,p=period) => {
   const matches = d.finance.filter(r => r.metric === m && r.region === region && r.period === p);
   return matches.length === 1 ? matches[0] : null;
  };
  const snapshot = d => {
   if (d.snapshotPeriod === state.quarter) return d;
   if (Array.isArray(d.historicalSnapshots)) return d.historicalSnapshots.find(s=>[s.period,s.snapshotPeriod].includes(state.quarter));
   return d.historicalSnapshots?.[state.quarter];
  };
  const hasFinance = ['overview','financial','segments','returns'].includes(state.tab);
  const starts = manifest.quarters.filter(q => M.periodRank(q) <= M.periodRank(period));
  if (hasFinance && starts.length && !starts.includes(state.from)) state.from = starts.slice(-8)[0];
  const inWindow=p=>/Q[1-4]$/.test(period)?/Q[1-4]$/.test(p)&&p>=state.from&&p<=period:p.endsWith(period.slice(4))&&p.slice(0,4)>=state.from.slice(0,4)&&p.slice(0,4)<=period.slice(0,4);
  const filters = [];
  if (hasFinance) {
   filters.push(researchSelect('oh-fin-period','报告期',periods,period),
    researchSelect('oh-fin-region','范围',regions,region),
    researchSelect('oh-from','趋势起点',starts,state.from));
  }
  if (['brands','returns'].includes(state.tab)) {
   filters.push(researchSelect('oh-period',state.tab==='brands'?'规模截至':'回报截至',[...manifest.quarters].reverse(),state.quarter));
  }
  $('oh-toolbar').innerHTML = '<div class="or-filters">' + filters.join('') +
   '</div><button id="oh-export-view">导出当前筛选</button>';
  bind('oh-fin-period',v=>state.financePeriod=v);
  bind('oh-fin-region',v=>state.financeRegion=v);
  let html = hasFinance ? financePanel(all, metrics, period, at) : '';
  let exports = rows.filter(r=>inWindow(r.period));

  if(['overview','brands'].includes(state.tab)){
   html += scalePanel(all,snapshot);
   exports=all.flatMap(d=>{const s=snapshot(d);return [...(s?.brandScale||[]).map(r=>({...r,companyId:d.company.id})),...(s?.capital||[]).filter(r=>/开发规模/.test(r.section)).map(r=>({...r,companyId:d.company.id}))];});
  }
  if(state.tab==='returns')html+='<article class="oh-block"><h3>股东回报快照 · 实际披露期间</h3>'+table(['集团','项目','披露值','来源'],all.flatMap(d=>(snapshot(d)?.capital||[]).filter(r=>/实际/.test(r.section)).flatMap(r=>r.fields.map(([k,v])=>'<tr><td>'+esc(d.company.name)+'</td><td>'+esc(k)+'</td><td>'+esc(v??'—')+'</td><td>'+direct(r.source)+'</td></tr>'))))+'</article>';
  if(state.tab==='details'){html='<article class="oh-block"><h3>财务明细 · 所选公司</h3>'+table(['公司','报告期','范围','指标','数值','单位','来源'],financial.map(r=>'<tr><td>'+esc(r.company)+'</td><td>'+esc(r.period.slice(2))+'</td><td>'+esc(r.region)+'</td><td>'+esc(r.metric)+'</td><td>'+M.fmt(r.value,2)+'</td><td>'+esc(r.unit)+'</td><td>'+source(r)+'</td></tr>'))+'</article>';exports=financial;}
  if(state.tab==='overview')exports=[...rows.filter(r=>inWindow(r.period)),...exports,...all.flatMap(d=>d.operating.filter(r=>r.quarter===state.quarter&&r.mode===state.mode&&r.region==='全球'))];
  if(state.tab==='returns')exports=[...exports,...all.flatMap(d=>(snapshot(d)?.capital||[]).filter(r=>/实际/.test(r.section)).map(r=>({...r,companyId:d.company.id})))];
  exports=exports.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,v&&typeof v==='object'?JSON.stringify(v):v])));
  $('oh-content').innerHTML=html;$('oh-export-view').onclick=()=>D.downloadCsv(exports,'海外酒店_研究筛选.csv',[...new Set(exports.flatMap(Object.keys))]);
  bindPeriods();
  researchTrend(all,at,period);
  const title=document.querySelector('[data-board-nav] strong');if(title)title.textContent=all.length>1?'海外酒店同业对比':all[0].company.name;
 }

 function render(){const current=++token;++compareRun;CompanyWorkspace.begin();if(!manifest||!comparisonPage&&!data)return;normalize();$('oh-workspace').dataset.orView=state.tab;evidence=new Map();updateURL();const c=data?.company;const heading=document.querySelector('[data-board-nav] strong');if(heading)heading.textContent=comparisonPage?'海外酒店同业对比':c.name;$('oh-profile').innerHTML=state.tab==='comparison'?'<div><h2>'+esc(manifest.companies.filter(c=>state.peers.includes(c.id)).map(c=>c.name).join(' · '))+'</h2><p>'+esc(state.peerRegion+' · '+state.mode)+'</p></div>':'<div><h2>'+esc(c.name)+'</h2><p>'+esc(c.englishName+' · '+c.ticker)+'</p></div><span class="oh-tag">'+esc(state.from+'—'+state.quarter)+'</span>';document.querySelectorAll('[data-tab]').forEach(b=>{const yes=b.dataset.tab===state.tab||(state.tab==='comparison'&&b.dataset.tab==='operating');b.setAttribute('aria-selected',String(yes));});const fn=state.tab==='overview'||state.tab==='returns'||comparisonPage&&state.tab!=='comparison'?researchPeers:({operating,comparison,financial,segments:financial,brands,profile,details}[state.tab]||operating);Promise.resolve(fn()).then(()=>{if(current!==token)return;updateURL();CompanyWorkspace.enhance();$('oh-workspace').removeAttribute('aria-busy');}).catch(()=>{if(current===token)showError();});}
 function showError(){ $('oh-workspace').removeAttribute('aria-busy');$('oh-status').textContent='数据读取失败，请重试。';$('oh-retry').hidden=false;}
 async function loadCompany(c){if(!cache.has(c.id)){const pending=D.json(c.file).catch(error=>{cache.delete(c.id);throw error;});cache.set(c.id,pending);}return cache.get(c.id);}
 async function choose(id){if(!state.peers.length){++token;++compareRun;data=null;state.company='';state.tab='operating';comparisonPage=false;evidence.clear();document.body.dataset.view='empty';document.querySelectorAll('[data-company]').forEach(b=>b.setAttribute('aria-pressed','false'));updateURL();CompanyWorkspace.clearSelection();$('oh-retry').hidden=true;$('oh-status').textContent='请选择公司';return;}++compareRun;const current=++token,c=manifest.companies.find(c=>c.id===id)||manifest.companies[0];$('oh-workspace').setAttribute('aria-busy','true');if($('oh-workspace').hidden)$('oh-status').textContent='正在读取数据…';$('oh-retry').hidden=true;try{const result=await loadCompany(c);if(current!==token)return;data=result;state.company=c.id;state.page=1;document.querySelectorAll('[data-company]').forEach(b=>b.setAttribute('aria-pressed',String(state.peers.includes(b.dataset.company))));$('oh-profile').innerHTML='<div><h2>'+esc(c.name)+'</h2><p>'+esc(c.englishName+' · '+c.ticker)+'</p></div><span class="oh-tag">'+esc(manifest.quarters[0]+'—'+manifest.quarters.at(-1))+'</span>';$('oh-status').textContent='';$('oh-workspace').hidden=false;render();}catch(e){if(current===token)showError();}}
 async function init(){try{manifest=await D.json('data/companies/overseas-hotels.json');if(!params.has('peers')&&!params.has('company')&&!params.has('backCompany'))state.peers=manifest.companies.map(c=>c.id);if(comparisonPage){$('oh-retry').hidden=true;$('oh-workspace').hidden=false;render();return;}$('oh-companies').innerHTML=manifest.companies.map(c=>CompanyWorkspace.companyButton(c)).join('');document.querySelectorAll('[data-company]').forEach(b=>b.onclick=()=>{const id=b.dataset.company;if(state.peers.includes(id)){state.peers=state.peers.filter(x=>x!==id);}else state.peers.push(id);choose(state.peers[0]);});state.peers=state.peers.filter(id=>manifest.companies.some(c=>c.id===id));await choose(state.peers[0]);}catch(e){showError();}}
 if($('oh-tabs'))$('oh-tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(b){state.tab=b.dataset.tab;state.page=1;render();}};$('oh-retry').onclick=()=>comparisonPage?init():manifest?choose(state.company):init();$('oh-close').onclick=()=>$('oh-evidence').close();
 $('oh-content').onclick=e=>{const b=e.target.closest('[data-source]');if(!b)return;const r=evidence.get(b.dataset.source);if(!r)return;$('oh-evidence-body').innerHTML=table(['项目','内容'],[['公司',r.company],['报告期',r.period],['地区',r.region],['口径',r.mode||r.basis],['披露或测算',r.method],['原文定位',r.where],['工作簿定位',r.workbookCell],['详细口径',r.note],['上年同期',r.comparison?M.fmt(r.comparison.base.value)+' '+r.unit+' · '+r.comparison.base.period:null],['同比计算',r.comparison?(r.comparison.percent===null?r.comparison.label:'(本期 ÷ 上年同期 − 1) × 100 = '+M.growth(r.comparison.percent)):null]].filter(x=>x[1]).map(([k,v])=>'<tr><td>'+esc(k)+'</td><td>'+esc(v)+'</td></tr>'),'oh-profile-table')+'<p>'+direct(r.source)+'</p>';$('oh-evidence').showModal();};
 if($('oh-export-all'))$('oh-export-all').onclick=async()=>{const b=$('oh-export-all');b.disabled=true;try{const all=await Promise.all(manifest.companies.map(loadCompany));const rows=all.flatMap(d=>[...d.operating.map(r=>({类别:'经营',集团:r.company,期间:r.period,范围:r.region,指标:'RevPAR / ADR / OCC',口径:r.mode,RevPAR:r.values[0],ADR:r.values[1],OCC:r.values[2],RevPAR同比:r.changes[0],ADR同比:r.changes[1],OCC变化pp:r.changes[2],金额:'',单位:'USD / % / pp',来源:r.source,定位:r.where})),...d.finance.map(r=>({类别:'财务',集团:r.company,期间:r.period,范围:r.region,指标:r.metric,口径:r.basis,金额:r.value,单位:r.unit,来源:r.source,定位:r.where})),...d.brandScale.map(r=>({类别:'品牌规模',集团:d.company.name,期间:r.period||d.snapshotPeriod||'2026Q2',范围:r.label,指标:'酒店数 / 房间数',酒店数:r.properties,房间数:r.rooms,来源:d.source})),...d.brandMetrics.map(r=>({类别:'品牌经营',集团:d.company.name,期间:r.period||d.snapshotPeriod||'2026Q2',范围:r.label,口径:r.basis,RevPAR:r.values[0],ADR:r.values[1],OCC:r.values[2],RevPAR同比:r.changes[0],ADR同比:r.changes[1],OCC变化pp:r.changes[2],来源:d.source})),...d.pipeline.map(r=>({类别:'开发管线',集团:d.company.name,期间:r.period||d.snapshotPeriod||'2026Q2',范围:r.label,酒店数:r.properties,房间数:r.rooms,来源:d.source})),...d.capital.flatMap(r=>r.fields.map(([k,v])=>({类别:'收费与资本',集团:d.company.name,范围:r.section,指标:k,金额:v,来源:r.source,定位:r.where}))) ]);D.downloadCsv(rows,'海外四大酒店集团_全部数据.csv',[...new Set(rows.flatMap(Object.keys))]);}catch(e){showError();}finally{b.disabled=false;}};init();
})();

