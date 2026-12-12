(function(){
 'use strict';
 const D=SiteData,M=HotelResearchModel,esc=D.esc;
 const tabs=[['overview','业绩总览'],['operating','经营数据'],['financial','财务报表'],['segments','分部拆解'],['expansion','开店与储备'],['returns','盈利与股东回报'],['research-details','数据明细']];
 const sets={overview:['revenue','parent_profit','net_margin','revpar','adr','occ','gross_margin','deducted_profit','adjusted_profit','ebitda','ebitda_margin','operating_cf','hotels','rooms','opened','closed','net_opened','pipeline','franchise_ratio'],financial:['revenue','cost','gross_profit','gross_margin','net_margin','ebitda_margin','sales_expense','sales_ratio','admin_expense','admin_ratio','rd_expense','rd_ratio','finance_expense','finance_ratio','investment_income','fair_value_gain','depreciation_amortization','impairment_loss','credit_loss','eps','eps_diluted','operating_profit','pretax_profit','income_tax','net_profit','minority_profit','parent_profit','deducted_profit','adjusted_profit','ebitda','adjusted_ebitda','assets','liabilities','parent_equity','monetary_funds','cash_equivalents','receivables','inventories','fixed_assets','construction_in_progress','right_of_use_assets','goodwill','short_debt','long_debt','lease_liabilities','operating_cf','investing_cf','financing_cf','capex','capex_ratio','fcf','fcf_margin','adjusted_net_margin','deducted_net_margin','leverage_ratio','ocf_to_profit','roe_ttm','roa_ttm'],segments:['revenue','leased_revenue','managed_revenue','hotel_revenue','retail_revenue','other_revenue','upfront_franchise_revenue','ongoing_franchise_labor_revenue','parent_profit','pretax_profit','hotel_cost','retail_cost','gross_profit','hotel_gross_profit','retail_gross_profit','retail_gross_margin','retail_revenue_ratio','managed_revenue_ratio','operating_profit','rental_cost','personnel_cost','depreciation_amortization','gmv','system_turnover'],expansion:['hotels','rooms','opened','closed','net_opened','to_pipeline','pipeline','signed_hotels','franchise_ratio','exit_rate','opening_rate'],returns:['dividends','buybacks','parent_profit','deducted_profit','adjusted_profit','gross_margin','net_margin','ebitda','adjusted_ebitda','operating_cf','capex','capex_ratio','fcf','fcf_margin','adjusted_net_margin','deducted_net_margin','leverage_ratio','ocf_to_profit','roe_ttm','roa_ttm']};
 let promise;const get=()=>promise||(promise=D.json('data/companies/research/index.json').catch(e=>{promise=null;throw e;}));
 async function loadPart(part,id,status){const chunks=await Promise.all((Array.isArray(part)?part:[part]).map(D.json));return {observations:chunks.flatMap(x=>x.observations||[]).filter(r=>r.companyId===id&&(status==='verified'||(r.reportUrl?.startsWith('https://')&&!r.basis?.includes('模型')))).map(r=>({...r,researchStatus:status}))};}
 const fmt=(r,unit)=>r&&M.finite(r.value)?(r.value/(r.unit==='百万元'&&unit==='亿元'?100:1)).toLocaleString('zh-CN',{maximumFractionDigits:2}):'—';
 const select=(id,label,options,v)=>'<label>'+label+'<select id="'+id+'">'+options.map(([k,t])=>'<option value="'+esc(k)+'"'+(k===v?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
 const table=(headers,rows)=>'<div class="oh-scroll hr-scroll"><table class="hr-table"><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 function download(rows,name){const u=URL.createObjectURL(new Blob([M.csv(rows)],{type:'text/csv;charset=utf-8'}));Object.assign(document.createElement('a'),{href:u,download:name+'.csv'}).click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
 async function render(state,isCurrent=()=>true,onOperatingExport){
  const index=await get(),params=new URLSearchParams(location.search),ids=state.peers.length?state.peers:[state.company],companies=ids.map(id=>index.companies.find(c=>c.id===id)).filter(Boolean);
  const controls={
   solo:ids.length>1&&ids.includes(params.get('hr-solo'))?params.get('hr-solo'):'',
   chart:params.get('hr-chart')==='bars'?'bars':'line',
   layout:params.get('hr-layout')==='sheet'?'sheet':'split',
   statement:params.get('hr-statement')||'all',
   scope:params.get('hr-scope')==='all'?'all':'consolidated',
   focus:params.get('hr-focus')||'',basis:params.get('hr-basis')||'单季',unit:params.get('hr-unit')||'亿元',display:params.get('hr-display')||'value',query:params.get('hr-query')||'',metric:params.get('hr-metric')||'revenue',valuation:params.get('hr-valuation')||'',status:params.get('hr-status')||'verified',region:params.get('hr-region')||'',mode:params.get('hr-mode')||'',page:Math.max(1,Number(params.get('hr-page'))||1)};
  const chunks=await Promise.all(ids.flatMap(id=>['verified',...(controls.status==='all'?['transcribed']:[])].map(status=>loadPart(index.parts[id][status],id,status))));
  const db={...index,observations:chunks.flatMap(x=>x.observations)};
  const valuation=state.tab==='returns'?await D.json('data/companies/research/valuation.json'):null;
  const valuationDate=valuation?[...new Set(valuation.observations.filter(r=>ids.includes(r.companyId)).map(r=>r.asOf))].sort().at(-1):null;
  const manifest=await D.json('data/companies/domestic-hotels.json');const operating=await Promise.all(manifest.companies.filter(c=>ids.includes(c.id)).map(c=>D.json(c.file)));
  if(!isCurrent())return;
  const localEvidence=new Map();
  function paint(){
   localEvidence.clear();
   const statementGroups=[
    ['all','全部'],['income','利润表'],['balance','资产负债表'],['cash','现金流量表'],['ratios','财务比率']
   ];
   const balance=new Set(['assets','liabilities','parent_equity','monetary_funds','cash_equivalents','receivables','inventories','fixed_assets','construction_in_progress','right_of_use_assets','goodwill','short_debt','long_debt','lease_liabilities','leverage_ratio']);
   const cash=new Set(['operating_cf','investing_cf','financing_cf','capex','capex_ratio','fcf','fcf_margin']);
   const ratios=new Set(['net_margin','gross_margin','sales_ratio','admin_ratio','rd_ratio','finance_ratio','ebitda_margin','capex_ratio','fcf_margin','adjusted_net_margin','deducted_net_margin','leverage_ratio','ocf_to_profit','roe_ttm','roa_ttm']);
   if(!statementGroups.some(([k])=>k===controls.statement))controls.statement='all';
   const chooseStatement=m=>controls.statement==='all'||(controls.statement==='ratios'?ratios.has(m):
    controls.statement==='cash'?cash.has(m):controls.statement==='balance'?balance.has(m):
    !cash.has(m)&&!balance.has(m)&&!['ocf_to_profit','roe_ttm','roa_ttm'].includes(m));
   const metrics=state.tab==='financial'?sets.financial.filter(chooseStatement):sets[state.tab]||db.metrics.map(m=>m.id),period=controls.basis==='全年累计'?state.to.slice(0,4)+'FY':state.to;
   const yearFrom=state.from.slice(0,4);let base=db.observations.map(r=>controls.basis==='全年累计'&&r.periodBasis==='期末'&&r.period.endsWith('Q4')?{...r,originalPeriod:r.period,period:r.period.slice(0,4)+'FY'}:r).filter(r=>ids.includes(r.companyId)&&r.period>=(controls.basis==='全年累计'?yearFrom+'FY':state.from)&&r.period<=period&&(r.periodBasis===controls.basis||(r.periodBasis==='期末'&&(controls.basis!=='全年累计'||r.period.endsWith('FY'))))&&(controls.status==='all'||r.researchStatus==='verified'));
   if(state.tab==='overview'&&['单季','年初至今累计'].includes(controls.basis)){for(const d of operating){const qs=manifest.quarters.filter(q=>q>=M.prior(state.from)&&q<=state.to);const pts=DomesticHotelModel.mainSeries(d,'全部',qs,controls.basis==='单季'?'单季度':'累计');for(const point of pts)for(const r of point.records.filter(Boolean)){const src=d.sources[r.source];base.push({id:'operating-'+d.company.id+'-'+r.period+'-'+r.metric,companyId:d.company.id,period:DomesticHotelModel.quarter(r.period),metric:r.metric.toLowerCase(),value:r.value,reportedYoY:r.change,unit:r.metric==='OCC'?'%':'元',currency:r.currency,scope:'全部',mode:'全部',region:'集团整体',basis:[r.region,r.category,r.mode].join(' · '),periodBasis:controls.basis,researchStatus:'verified',sourceType:'经营数据底稿',reportUrl:src.url,pages:src.pdf_page,note:src.note});}}}
   // Include a year of out-of-window records only for exact prior-period lookups.
   const operatingPrior=base.filter(r=>r.id?.startsWith('operating-'));
   base=base.filter(r=>!r.id?.startsWith('operating-')||r.period>=state.from);
   const dimensions=base;
   base=base.filter(r=>(!controls.region||r.region===controls.region)&&(!controls.mode||r.mode===controls.mode));
   const extraNames={impairment_loss:'资产减值损失',credit_loss:'信用减值损失',depreciation_amortization:'折旧与摊销',eps:'基本每股收益',other_cost:'其他成本'};
   const names=new Map(db.metrics.map(m=>[m.id,m.name]));
   const name=m=>names.get(m)||extraNames[m]||m;
   const canScope=state.tab==='financial'&&ids.length===1&&!controls.mode&&!controls.region;
   const includeRow=r=>!canScope||controls.scope==='all'||(r.scope==='全部'&&r.mode==='全部'&&['全部','集团整体'].includes(r.region));
   const filtered=base.filter(r=>includeRow(r)&&metrics.includes(r.metric)&&(!controls.query||[r.metric,name(r.metric),r.scope,r.region,r.mode].join(' ').toLowerCase().includes(controls.query.toLowerCase())));
   const periodLabel=p=>controls.basis==='年初至今累计'?p.slice(2).replace('Q2','H1').replace('Q3','Q1-3').replace('Q4','FY'):p.slice(2);
   function series(r){return [r.companyId,r.metric,r.currency,r.unit,r.scope,r.region,r.mode,r.basis].join('|');}
   function getRow(rows,p){const rr=rows.filter(r=>r.period===p);return rr.length===1?rr[0]:null;}
   const byId = id => document.getElementById(id);
   const moneyUnit = r => r.unit === '百万元' ? controls.unit : r.unit;
   const units = r => [r.currency && r.currency !== 'CNY' && r.unit !== '%' ? r.currency : '', moneyUnit(r)].filter(Boolean).join(' ');
   const colors = {jinjiang:'#246bb2',btg:'#be872f',hworld:'#128784',atour:'#8663b5'};
   const companyColor = id => colors[id] || '#426886';
   const formatValue = r => {
    if (!M.finite(r?.value)) return '—';
    const value = r.unit==='百万元' || r.unit==='%' ?
     (r.value/(r.unit==='百万元' && controls.unit==='亿元'?100:1)).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}) : fmt(r,controls.unit);
    return value + (r.unit === '%' ? '%' : '');
   };
   const byObservation = new Map();
   for (const r of [...db.observations,...operatingPrior]) {
    const key = [M.key(r), r.periodBasis, r.researchStatus, r.period].join('|');
    byObservation.set(key, byObservation.has(key) ? null : r);
   }
   function priorRow(r, rows) {
    if (!r) return null;
    const before = M.prior(r.period);
    const previous = getRow(rows,before);
    if (previous && M.key(previous) === M.key(r)) return previous;
    const original = M.prior(r.originalPeriod || r.period);
    return byObservation.get([M.key(r),r.periodBasis,r.researchStatus,original].join('|')) || null;
   }
   function movement(r, prev) {
    if (!M.finite(r?.reportedYoY)) return M.change(r?.value,prev?.value,r?.unit==='%');
    const value = r.reportedYoY;
    return {value,label:(value>0?'+':'')+value.toFixed(2)+(r.unit==='%'?'pct':'%')};
   }
   function direction(change) {
    const n = change.value ?? change.delta;
    return n > 0 ? 'up' : n < 0 ? 'down' : '';
   }
   function reading(r, prev, view) {
    if (view==='prior') return prev?.value ?? null;
    if (view==='delta') return M.finite(r?.value) && M.finite(prev?.value) ? r.value-prev.value : null;
    return r?.value ?? null;
   }
   function cell(r, all, view=controls.display) {
    if (!r) return '<span class="hr-missing">—</span>';
    const prev=priorRow(r,all), change=movement(r,prev);
    const value=reading(r,prev,view);
    if(view==='prior'&&!prev)return '<span class="hr-missing">—</span>';
    const source=view==='prior' ? prev : r;
    localEvidence.set(source.id,source);
    const text=view==='change' ? change.label : view==='delta' && r.unit==='%' && M.finite(value)
     ? (value>0?'+':'')+value.toFixed(2)+'pct' : formatValue({...r,value});
    const hint=[name(r.metric),source.period,source.basis,source.currency,source.unit,'查看来源'].filter(Boolean).join(' · ');
    const color=view==='change' ? direction(change) : view==='delta' ? direction({value}) : '';
    return '<button type="button" class="hr-value '+color+'" data-hr-source="'+esc(source.id)+'" title="'+esc(hint)+'">'+
     '<span>'+esc(text)+'</span>'+(view==='value' ? '<span class="hr-yoy '+direction(change)+'">'+esc(change.label)+'</span>' : '')+'</button>';
   }
   const toolbar=byId('oh-toolbar');

   const allQuarters=Array.from(new Set([...manifest.quarters,...db.coverage.flatMap(c=>c.periods).filter(p=>/^20\d{2}Q[1-4]$/.test(p))])).sort().reverse();
   const quarterOptions=allQuarters.map(q=>[q,q.slice(2)]);
   const currentFilterCount=[controls.mode,controls.region,controls.query,controls.status==='all'].filter(Boolean).length;
   const dimensionOptions=key=>[...new Set(dimensions.map(r=>r[key]).filter(x=>x && x!=='全部'))].sort().map(x=>[x,x]);
   const inlineSelect=(id,label,options,value)=>select(id,'',options,value).replace('<select ', '<select aria-label="'+label+'" title="'+label+'" ');
   toolbar.innerHTML='<div class="hr-filter-line">'+
    '<div class="hr-range">'+inlineSelect('hr-from','起期',quarterOptions,state.from)+'<span>至</span>'+inlineSelect('hr-to','止期',quarterOptions,state.to)+'</div>'+
    inlineSelect('hr-basis','统计频率',[['单季','单季度'],['年初至今累计','年初累计'],['全年累计','年度'],['滚动12个月','滚动12个月']],controls.basis)+
    inlineSelect('hr-display','展示方式',[['value','本期/同比'],['prior','去年同期'],['delta','同比增减额'],['change','同比 / pct']],controls.display)+
    inlineSelect('hr-unit','金额单位',[['亿元','亿元'],['百万元','百万元']],controls.unit)+
    '<details id="hr-filter" class="hr-popup"><summary aria-label="筛选" title="筛选"><span class="hr-filter-mark" aria-hidden="true"></span>筛选'+(currentFilterCount?' ('+currentFilterCount+')':'')+'</summary>'+
    '<div class="hr-more-fields">'+select('hr-region','地区',[['','全部地区'],...dimensionOptions('region')],controls.region)+
    select('hr-mode','模式',[['','全部模式'],...dimensionOptions('mode')],controls.mode)+
    select('hr-status','记录来源',[['verified','本次取证'],['all','含历史转录']],controls.status)+
    '<label>指标搜索<input type="search" id="hr-query" placeholder="名称或关键词" value="'+esc(controls.query)+'"></label>'+
    '<button id="hr-clear">重置筛选</button><button id="hr-done">完成</button></div></details></div>'+
    '<div class="hr-actions"><button id="hr-copy" title="复制表格" aria-label="复制表格"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V4Q16 2 14 2H4Q2 2 2 4V14Q2 16 4 16H5"/></svg><span>复制表格</span></button>'+
    '<div class="hr-download"><button id="hr-export" title="导出当前" aria-label="导出当前"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M12 3V16M7 11L12 16L17 11M3 16V21H21V16"/></svg><span>导出当前</span></button>'+
    '<details class="hr-popup"><summary aria-label="更多导出选项"></summary><div id="hr-download-menu"><button id="hr-all">完整历史</button><button id="hr-operating">全部经营数据</button></div></details></div></div>';
   byId('hr-operating').onclick=onOperatingExport;
   byId('hr-done').onclick=()=>{byId('hr-filter').open=false;};
   byId('hr-clear').onclick=()=>{
    Object.assign(controls,{mode:'',region:'',query:'',status:'verified',statement:'all',scope:'consolidated',page:1});
    save(); render(state,isCurrent,onOperatingExport);
   };

   const groups=new Map();for(const r of filtered){const k=series(r);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
   const periods=[...new Set(filtered.map(r=>r.period))].sort().reverse();
   const multi=ids.length>1, detail=state.tab==='research-details';
   const metricOrder=metrics.filter(m=>filtered.some(r=>r.metric===m));
   const shortScope=r=>[r.region,r.scope,r.mode].filter(v=>v && !['全部','合计','集团整体'].includes(v)).join(' · ');
   function standardRow(r) {
    if (r.scope!=='全部' || r.mode!==(controls.mode||'全部')) return false;
    if (controls.region) return r.region===controls.region;
    if (r.companyId==='hworld' && sets.expansion.includes(r.metric)) return r.region==='HWC';
    return ['集团整体','全部'].includes(r.region);
   }
   const seriesByMetric=new Map();
   for (const m of metricOrder) {
    const all=[...groups.values()].filter(rs=>rs[0].metric===m);
    const comparable=all.filter(rs=>standardRow(rs[0]));
    seriesByMetric.set(m, multi ? comparable : (comparable.length ? comparable : all));
   }
   const available=metricOrder.filter(m=>seriesByMetric.get(m).length);
   const defaultMetrics={
    overview:['revenue','parent_profit','net_margin','revpar'],
    financial:['revenue','parent_profit','gross_margin','operating_cf'],
    segments:ids[0]==='atour' && !multi ? ['retail_revenue','managed_revenue','retail_gross_margin','gmv'] : ['revenue','managed_revenue','leased_revenue','gross_profit'],
    expansion:['hotels','opened','net_opened','pipeline'],
    returns:['parent_profit','net_margin','operating_cf','fcf']
   };
   const primary=(defaultMetrics[state.tab]||[]).filter(m=>available.includes(m));
   const quick=[...new Set([...primary,...available])].slice(0,4);
   const scopeCode=c=>c.name.replace('-S','').replace(/酒店$|集团$/,'');
   if (!available.includes(controls.metric)) controls.metric=quick[0]||'';
   const metricButton=(m,caption=name(m),focus='')=>'<button type="button" data-hr-trend="'+esc(m)+'"'+
    (focus?' data-hr-focus="'+esc(focus)+'"':'')+' aria-pressed="'+(controls.metric===m)+'">'+esc(caption)+'</button>';
   const rowLabel=(m,r,focus='')=>metricButton(m,name(m),focus)+
    (r?'<span class="hr-unit">'+esc(units(r))+'</span>':'');
   const companyName=id=>companies.find(c=>c.id===id)?.name||id;
   const compareRow=(m,id)=>filtered.filter(r=>r.metric===m&&r.companyId===id&&standardRow(r));
   function companyLink(c) {
    const u=new URL(location.href);
    for(const [k,v] of Object.entries({company:c.id,peers:c.id,tab:state.tab,from:state.from,to:state.to,range:state.range,sampleView:'3'}))u.searchParams.set(k,v);
    for(const k of ['hr-focus','hr-layout','hr-page'])u.searchParams.delete(k);
    return esc(u.pathname+u.search);
   }
   const companyHeading=c=>'<a class="hr-symbol" style="--company:'+companyColor(c.id)+'" href="'+companyLink(c)+'" title="查看'+esc(c.name)+'">'+
    '<span class="hr-company"><span>'+esc(scopeCode(c))+'<span class="hr-name-end">'+esc(c.name.replace('-S','').slice(scopeCode(c).length))+'</span></span></span><small>'+esc(c.code)+'</small></a>';
   let grid;
   if (multi && !detail) {
    const columns=['<strong>指标</strong><small>'+esc({value:'本期 / 同比',prior:'去年同期',delta:'同比增减额',change:'同比 / pct'}[controls.display]||'')+'</small>',...companies.map(companyHeading)];
    const rows=available.map(m=>{
     const rowsByCompany=companies.map(c=>compareRow(m,c.id));
     const representative=rowsByCompany.flat()[0];
     const mixedUnits=new Set(rowsByCompany.flat().map(units)).size>1;
     return [rowLabel(m,mixedUnits?null:representative),...rowsByCompany.map(rs=>{
      const r=getRow(rs,period);
      return cell(r,rs)+(mixedUnits && r ? '<small>'+esc(units(r))+'</small>' : '');
     })];
    });
    grid=table(columns,rows);
   } else if (detail) {
    const pages=Math.max(1,Math.ceil(filtered.length/200));
    controls.page=Math.min(controls.page,pages);
    const items=filtered.slice().sort((a,b)=>b.period.localeCompare(a.period)).slice((controls.page-1)*200,controls.page*200);
    const statusLabels={disclosed:'公告披露',vendor:'标准化接口',derived:'计算',transcribed:'底稿转录',pending:'待核验'};
    grid='<div class="hr-pages">共'+filtered.length+'条 · 第'+controls.page+'/'+pages+'页 <button id="hr-prev" '+(controls.page===1?'disabled':'')+'>上一页</button> <button id="hr-next" '+(controls.page===pages?'disabled':'')+'>下一页</button></div>'+
     table(['公司','期间','指标','值','单位 / 币种','范围','状态','来源'],items.map(r=>[
      esc(companyName(r.companyId)),esc(periodLabel(r.period)),esc(name(r.metric)),cell(r,[]),
      esc(units(r)),esc([shortScope(r),r.basis,r.periodBasis].filter(Boolean).join(' · ')),
      esc(statusLabels[r.status]||r.status),'<button data-hr-source="'+esc(r.id)+'">查看</button>'
     ]));
   } else {
    const order=new Map(metrics.map((m,i)=>[m,i]));
    const ordered=[...groups.values()].sort((a,b)=>order.get(a[0].metric)-order.get(b[0].metric));
    grid=table(['指标 / 口径',...periods.map(p=>esc(periodLabel(p)))],ordered.map(rs=>{
     const r=rs[0];
     const scope=[shortScope(r),r.researchStatus==='transcribed'?'历史转录':''].filter(Boolean).join(' · ');
     return [rowLabel(r.metric,r,series(r))+(scope?'<small>'+esc(scope)+'</small>':''),
      ...periods.map(p=>cell(getRow(rs,p),rs))];
    }));
   }
   const content=byId('oh-content');
   const sectionTitles={overview:'核心指标',financial:'财务报表',segments:'分部明细',expansion:'开店与储备',returns:'盈利与股东回报','research-details':'数据明细'};
   const notes=[];
   if (available.some(m=>['revpar','adr','occ'].includes(m))) {
    const scopes=companies.map(c=>{
     const rows=compareRow('revpar',c.id);
     const current=getRow(rows,period);
     if (!current) return '';
     const title=current.basis.split(' · ').filter(v=>v!=='合计').join(' ');
     return c.name.replace('酒店','').replace('集团-S','').replace('集团','')+' '+title;
    }).filter(Boolean);
    if(scopes.length)notes.push('经营口径　'+scopes.join(' / '));
   }
   if (ids.includes('hworld') && available.some(m=>sets.expansion.includes(m)) && !controls.region && multi) notes.push('华住门店为中国业务');
   const filterText=[controls.region,controls.mode,controls.query,controls.status==='all'?'含历史转录':''].filter(Boolean);
   const focusBlock=(!detail && available.length) ?
    '<section class="hr-focus"><div id="hr-trend"></div><div id="hr-reading"></div></section>' : '';
   const statements=state.tab==='financial'?'<div class="hr-statements" role="group" aria-label="财务报表类型">'+
    statementGroups.map(([k,t])=>'<button data-statement="'+k+'" aria-pressed="'+(k===controls.statement)+'">'+t+'</button>').join('')+
    (canScope?inlineSelect('hr-scope','报表范围',[['consolidated','合并口径'],['all','含分部明细']],controls.scope):'')+'</div>':'';
   const sheetButton=focusBlock?'<button id="hr-layout" type="button" aria-pressed="'+(controls.layout==='sheet')+'">'+
     (controls.layout==='sheet'?'显示图表':'全宽表格')+'</button>':'';
   const header='<div class="hr-grid-heading"><h3>'+sectionTitles[state.tab]+' <span>'+esc(periodLabel(period))+'</span></h3>'+
    '<div class="hr-sheet-actions"><a href="data-notes.html#hotel-research">来源与说明</a>'+sheetButton+'</div></div>'+statements;
   const noData='<div class="hr-empty">当前筛选暂无匹配数据 <button id="hr-reset-view">清除筛选</button></div>';
   const panel='<article id="hr-matrix" class="hr-sheet">'+header+
    (notes.length?'<div class="hr-scopes">'+esc(notes.join('　·　'))+'</div>':'')+
    ((detail?filtered.length:multi?available.length:groups.size)?grid:noData)+'</article>';
   content.innerHTML=(filterText.length?'<div class="hr-applied">'+esc(filterText.join(' · '))+' <button id="hr-remove">清除筛选</button></div>':'')+
    '<div class="hr-desk'+(multi && focusBlock?' hr-peers':'')+'" data-layout="'+controls.layout+'">'+focusBlock+panel+'</div>'+
    '<article id="hr-bridge" class="oh-block"></article>';
   if(byId('hr-scope'))byId('hr-scope').onchange=e=>{controls.scope=e.target.value;controls.focus='';save();paint();};
   content.querySelectorAll('[data-statement]').forEach(b=>b.onclick=()=>{
    controls.statement=b.dataset.statement;controls.focus='';controls.page=1;save();paint();
    byId('hr-matrix').querySelector('[data-statement][aria-pressed=true]')?.focus({preventScroll:true});
   });
   function setLayout(layout) {
    controls.layout=layout;content.querySelector('.hr-desk').dataset.layout=layout;
    const b=byId('hr-layout');
    if(b){b.setAttribute('aria-pressed',String(layout==='sheet'));b.textContent=layout==='sheet'?'显示图表':'全宽表格';}
    save();
   }
   if(byId('hr-layout'))byId('hr-layout').onclick=()=>{
    setLayout(controls.layout==='sheet'?'split':'sheet');
    if(controls.layout==='split')trend();
   };
   for (const id of ['hr-reset-view','hr-remove']) if (byId(id)) byId(id).onclick=()=>byId('hr-clear').click();
   byId('hr-copy').disabled=!byId('hr-matrix').querySelector('table');
   byId('hr-export').disabled=!filtered.length;

   for(const [id,step] of [['hr-prev',-1],['hr-next',1]])if(document.getElementById(id))document.getElementById(id).onclick=()=>{controls.page=Math.max(1,Math.min(Math.ceil(filtered.length/200),controls.page+step));save();paint();};
   for(const key of ['basis','unit','display','status','region','mode','query','from','to']) {
    byId('hr-'+key).onchange=event=>{
     const value=event.target.value.trim();
     const fromPopup=Boolean(event.target.closest('#hr-filter'));
     if (key==='from'||key==='to') {
      state[key]=value;
      state.range='custom';
      if(state.from>state.to) state[key==='from'?'to':'from']=value;
     } else controls[key]=value;
     controls.page=1;
     save();
     if (key==='status') { render(state,isCurrent,onOperatingExport); return; }
     paint();
     if (fromPopup && key!=='query') byId('hr-filter').open=true;
    };
   }
   document.getElementById('hr-export').onclick=()=>download(filtered,'酒店研究_当前筛选');document.getElementById('hr-all').onclick=()=>download([...db.observations.filter(r=>ids.includes(r.companyId)),...operating.flatMap(d=>d.rows.map(r=>({...r,companyId:d.company.id,metric:r.metric.toLowerCase(),sourceRecord:d.sources[r.source]})))],'酒店研究_完整历史');
   // Keep a numeric observation and its change in separate spreadsheet columns.
   function clipboardTable() {
    const paired=controls.display==='value';
    const clean=str=>String(str??'').replace(/[\t\n\r]+/g,' ').trim();
    const numeric=str=>clean(str).replace(/,/g,'').replace(/^\+(?=\d)/,'').replace(/pct$/,'');
    const matrix=byId('hr-matrix').querySelector('table');
    return Array.from(matrix.rows,(row,i)=>Array.from(row.cells,(td,j)=>{
     if(detail?j!==3:j===0){
      if(!detail && !i)return ['指标 / 口径'+(multi?' · '+periodLabel(period):'')];
      return [clean(td.innerText)];
     }
     if(!i){
      const label=td.querySelector('.hr-symbol')?.title.replace(/^查看/,'')||clean(td.innerText);
      const suffix={prior:'去年同期',delta:'同比增减额',change:'同比（% / pct）'}[controls.display];
      return paired?[label,label+' 同比（% / pct）']:[label+' '+suffix];
     }
     const main=td.querySelector('.hr-value > span:first-child');
     const mixed=td.querySelector(':scope > small');
     const value=main?numeric(main.textContent)+(mixed?' '+clean(mixed.textContent):''):'—';
     const change=numeric(td.querySelector('.hr-yoy')?.textContent)||'—';
     return paired?[value,change]:[value];
    }).flat().join('\t')).join('\n');
   }
   byId('hr-copy').onclick=async()=>{
    try{
     await navigator.clipboard.writeText(clipboardTable());
     window.HotelWorkspace?.notify('表格已复制，可粘贴到 Excel');
    }catch{window.HotelWorkspace?.notify('复制失败，请导出 CSV');}
   };
   let focusedSeries=!multi && groups.has(controls.focus) && groups.get(controls.focus)[0].metric===controls.metric ? controls.focus : '';
   function seriesList() {
    if (focusedSeries) return [groups.get(focusedSeries)];
    const rs=seriesByMetric.get(controls.metric)||[];
    if (!multi) return rs.slice(0,1);
    return companies.map(c=>compareRow(controls.metric,c.id)).filter(rows=>rows.length);
   }
   function renderReadings(seriesRows) {
    const isPeers=multi;
    const current=seriesRows[0][0];
    const rows=isPeers ? companies.map(c=>{
     const rs=seriesRows.find(a=>a[0].companyId===c.id)||[];
     return {label:c.name,rs,color:companyColor(c.id)};
    }) : [...new Set([controls.metric,...quick])].slice(0,4).map(m=>{
     const rs=m===controls.metric ? seriesRows[0] : seriesByMetric.get(m)[0];
     return {metric:m,label:name(m),rs,color:companyColor(current.companyId)};
    });
    const values=rows.map(row=>getRow(row.rs,period));
    const amounts=values.map(r=>M.finite(r?.value)?r.value:null);
    const comparable=isPeers && new Set(seriesRows.map(rs=>units(rs[0]))).size===1;
    const previous=values.map((r,i)=>priorRow(r,rows[i].rs));
    const changes=values.map((r,i)=>movement(r,previous[i]));
    const deltas=amounts.map((v,i)=>M.finite(v)&&M.finite(previous[i]?.value)?v-previous[i].value:null);
    const scale=Math.max(0,...deltas.filter(M.finite).map(Math.abs));
    const title=isPeers ? name(controls.metric) : '核心指标';
    const heading='<div class="hr-read-head"><strong>'+esc(isPeers?title+' · 同比变动':title)+'</strong><span>'+
     esc(periodLabel(period))+(comparable?' · '+esc(units(current)):'')+'</span></div>';
    const list=rows.map(({label,metric,rs,color},i)=>{
     const r=values[i], prev=previous[i],delta=deltas[i];
     const labelHtml=metric ? metricButton(metric,label) :
      '<button type="button" class="hr-company" data-hr-solo="'+esc(companies[i].id)+'" aria-pressed="'+(controls.solo===companies[i].id)+'" '+
      (rs.length?'':'disabled ')+'title="'+(controls.solo===companies[i].id?'恢复全部公司':'单独查看'+esc(label)+'走势')+'">'+esc(label.replace('-S',''))+'</button>';
     const u=(!comparable && rs[0] && rs[0].unit!=='%')?'<span class="hr-unit">'+esc(units(rs[0]))+'</span>':'';
     const barWidth=scale>0&&M.finite(delta)?Math.abs(delta)*49/scale:0;
     const deltaText=!M.finite(delta)?'—':(delta>0?'+':'')+(r.unit==='%'?delta.toFixed(2)+'pct':formatValue({...r,value:delta}));
     const deltaCol=comparable && current.unit!=='%' ? '<span class="hr-delta '+direction({value:delta})+'">'+esc(deltaText)+
      (M.finite(delta)?'<i aria-hidden="true"><b style="'+(delta>=0?'left':'right')+':50%;width:'+barWidth+'%"></b></i>':'')+'</span>':'';
     return '<div class="hr-reading-row" style="--company:'+color+'"><div>'+labelHtml+u+'</div>'+
      cell(r,rs,'current')+cell(r,rs,'prior')+deltaCol+'<span class="hr-rate '+direction(changes[i])+'">'+esc(changes[i].label)+'</span></div>';
    }).join('');
    const showDelta=comparable && current.unit!=='%';
    byId('hr-reading').classList.toggle('hr-with-delta',showDelta);
    byId('hr-reading').innerHTML=heading+'<div class="hr-read-columns"><span>'+(isPeers?'公司':'指标')+'</span><span>本期</span><span>上年同期</span>'+
     (showDelta?'<span>增减额</span>':'')+'<span>同比</span></div><div class="hr-read-list">'+list+'</div>';
   }
   function trend() {
    const host=byId('hr-trend');
    if (!host) return;
    const seriesRows=seriesList();
    if (!seriesRows.length) return;
    if (!seriesRows.some(rs=>rs[0].companyId===controls.solo)) controls.solo='';
    const chartRows=controls.solo?seriesRows.filter(rs=>rs[0].companyId===controls.solo):seriesRows;
    const chartMode=controls.display==='change'?'change':'value';
    const caption={value:'',prior:' · 去年同期',delta:' · 同比增减额',change:' · 同比'}[controls.display];
    const chartChoices=quick.includes(controls.metric) ? quick : [...quick.slice(0,3),controls.metric];
    const endSlice=allQuarters.filter(q=>q<=state.to);
    const startFor=n=>n==='all'?endSlice.at(-1):endSlice[Math.min(Number(n),endSlice.length)-1];
    const rangeBar=[['4','1年'],['12','3年'],['20','5年'],['all','全部']].map(([n,label])=>
     '<button data-hr-window="'+n+'" aria-pressed="'+(startFor(n)===state.from&&(n==='all'||endSlice.length>Number(n)))+'">'+label+'</button>').join('');
    const chartToggle=chartMode==='change'?'':'<div class="hr-chart-kind" role="group" aria-label="图形">'+
     [['line','折线图','M3 16L9 9L14 13L21 4'],['bars','柱状图','M5 19V11M12 19V4M19 19V8']].map(([id,title,path])=>
     '<button title="'+title+'" aria-label="'+title+'" data-hr-kind="'+id+'" aria-pressed="'+(controls.chart===id)+'"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'" fill="none" stroke="currentColor" stroke-width="'+(id==='line'?2:3)+'" stroke-linecap="round" stroke-linejoin="round"/></svg></button>').join('')+'</div>';
    const suffix=!multi ? shortScope(seriesRows[0][0]) : '';
    const selector='<div class="hr-metric-line">'+chartChoices.map(m=>metricButton(m,name(m))).join('')+'</div>';
    host.innerHTML='<div class="hr-chart-heading">'+selector+chartToggle+'</div>'+
     '<div class="hr-time-tools"><span>'+esc(periodLabel(controls.basis==='全年累计'?state.from.slice(0,4)+'FY':state.from))+' – '+esc(periodLabel(period))+'</span>'+
     '<div class="hr-window" role="group" aria-label="历史区间">'+rangeBar+'</div></div>'+
     (controls.solo?'<button class="hr-show-all" data-hr-solo="" title="恢复全部公司">'+esc(companyName(controls.solo))+'　×</button>':'')+
     (suffix||caption?'<div class="hr-chart-subtitle">'+esc([caption.replace(/^ · /,''),suffix].filter(Boolean).join(' · '))+'</div>':'');
    host.querySelectorAll('[data-hr-window]').forEach(b=>b.onclick=()=>{
     const n=b.dataset.hrWindow;
     state.range='custom';state.from=startFor(n);
     save();paint();byId('hr-trend').querySelector('[data-hr-window="'+n+'"]')?.focus({preventScroll:true});
    });
    host.querySelectorAll('[data-hr-kind]').forEach(b=>b.onclick=()=>{
     controls.chart=b.dataset.hrKind;save();trend();host.querySelector('[data-hr-kind][aria-pressed=true]')?.focus({preventScroll:true});
    });
    const buckets=new Map();
    for (const rs of chartRows) {
     const k=units(rs[0]);
     if(!buckets.has(k)) buckets.set(k,[]);
     buckets.get(k).push(rs);
    }
    const qs=allQuarters.filter(q=>q>=state.from&&q<=state.to).reverse();
    const timeline=controls.basis==='全年累计'?[...new Set(qs.map(q=>q.slice(0,4)+'FY'))]:qs;
    let chartIndex=0;
    for (const [unit,group] of buckets) {
     const node=document.createElement('div');
     node.id='hr-chart-'+chartIndex++;
     node.className='hr-line-plot';
     host.append(node);
     const points=timeline.map(p=>({period:periodLabel(p),values:group.map(rs=>{
      const r=getRow(rs,p);
      const prev=priorRow(r,rs);
      const raw=reading(r,prev,controls.display);
      const divisor=rs[0].unit==='百万元' && controls.unit==='亿元'?100:1;
      return {name:companyName(rs[0].companyId),value:M.finite(raw)?raw/divisor:null,change:movement(r,prev).value};
     })}));
     SiteCharts.drawPaired(node,points,{
      name:name(controls.metric)+caption,colors:group.map(rs=>companyColor(rs[0].companyId)),
      unit:unit==='%'&&controls.display==='delta'?'pct':unit,changeUnit:group[0][0].unit==='%'?'pct':'%',
      mode:chartMode,valueStyle:controls.chart==='bars'&&chartMode!=='change'?'bar':'line',legend:'series',gap:1.5,trimEmpty:false
     });
    }
    renderReadings(seriesRows);
    content.querySelectorAll('#hr-matrix [data-hr-trend]').forEach(b=>{
     const match=b.dataset.hrTrend===controls.metric && (multi || b.dataset.hrFocus===series(seriesRows[0][0]));
     b.setAttribute('aria-pressed',String(match));
     b.closest('tr').classList.toggle('hr-selected',match);
    });
   }
   content.onclick=event=>{
    const target=event.target.closest('button');
    if (!target) return;
    if (target.hasAttribute('data-hr-solo')) {
     const id=target.dataset.hrSolo;
     controls.solo=controls.solo===id?'':id;
     trend();save();
     if(id)byId('hr-reading').querySelector('[data-hr-solo="'+id+'"]')?.focus({preventScroll:true});
     return;
    }
    if (target.hasAttribute('data-hr-source')) {
     const row=localEvidence.get(target.dataset.hrSource);
     if (!row) return;
     const rawFields=Object.entries(row).map(([k,v])=>[esc(k),esc(typeof v==='object'?JSON.stringify(v):String(v??'—'))]);
     const link=D.link(row.reportUrl);
     const receipt=['choice-20261211','choice-extra-20261211'].includes(row.sourceId);
     const fields=[
      ['公司',companyName(row.companyId)],['报告期',periodLabel(row.period)+' · '+row.periodBasis],['指标',name(row.metric)],
      ['观测值',formatValue(row)+(row.unit==='%'?'':' '+units(row))],['统计口径',[shortScope(row),row.basis].filter(Boolean).join(' · ')],
      ['来源',row.sourceType||({disclosed:'公司披露',derived:'计算值',vendor:'标准化接口',transcribed:'底稿转录'})[row.status]],
      ['披露日期',row.disclosedAt],['查询日期',row.queriedAt],['原始值',row.rawValue],['原文字段',row.sourceField],
      ['页码',row.pages],['定位',row.locator],['公式',row.formula],['核验说明',row.verification],['备注',row.note]
     ].filter(([,v])=>v!=null && String(v).trim()).map(([label,v])=>[label,esc(String(v))]);
     byId('oh-evidence-body').innerHTML=(link?'<a href="'+esc(link)+'" target="_blank" rel="noopener">原始来源 ↗</a>':'')+
      (receipt?' <a target="_blank" rel="noopener" href="data/companies/research/'+row.sourceId+'.json">查询回执 ↗</a>':'')+table(['项目','数据来源与口径'],fields)+
      '<details class="hr-raw"><summary>原始字段</summary>'+table(['字段','内容'],rawFields)+'</details>';
     byId('oh-evidence').showModal();
     return;
    }
    if (!target.hasAttribute('data-hr-trend')) return;
    const fromGrid=Boolean(target.closest('#hr-matrix'));
    controls.metric=target.dataset.hrTrend;
    controls.focus=focusedSeries=target.dataset.hrFocus||'';
    if (controls.layout==='sheet')setLayout('split');
    trend();save();
    if (fromGrid && ((!multi && byId('hr-trend').getBoundingClientRect().top<0) || (multi && content.clientWidth<970)))
     byId('hr-trend').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    const active=byId('hr-trend').querySelector('[data-hr-trend][aria-pressed=true]');
    if(active) active.focus({preventScroll:true});
   };
   trend();

   if(ids.length===1&&ids[0]==='atour'&&state.tab==='segments'){
    const point=(m,p)=>{const a=db.observations.filter(r=>r.companyId==='atour'&&r.period===p&&r.periodBasis===controls.basis&&r.metric===m&&r.scope==='全部'&&r.mode==='全部'&&r.region==='集团整体'&&r.researchStatus==='verified');return a.length===1?a[0]:null;};
    const delta=m=>{const r=point(m,period),b=point(m,M.prior(period));return M.finite(r?.value)&&M.finite(b?.value)?r.value-b.value:null;};
    const contributions=['revenue','hotel_revenue','retail_revenue','other_revenue','gross_profit','hotel_gross_profit','retail_gross_profit'].map(m=>{const r=point(m,period),b=point(m,M.prior(period)),v=delta(m),total=delta(m.includes('gross_profit')?'gross_profit':'revenue');return [esc(name(m)),fmt(r,controls.unit),fmt(b,controls.unit),fmt(r&&v!==null?{...r,value:v}:null,controls.unit),v!==null&&total!==null&&total!==0?(v/total*100).toFixed(2)+'%':'—'];});
    const g=delta('gross_profit'),h=delta('hotel_gross_profit'),retail=delta('retail_gross_profit');if([g,h,retail].every(M.finite))contributions.push(['其他/未分配毛利增量','—','—',fmt({value:g-h-retail,unit:'百万元'},controls.unit),g!==0?((g-h-retail)/g*100).toFixed(2)+'%':'—']);
    document.getElementById('hr-bridge').innerHTML='<h3>业务增量拆解 · '+esc(controls.unit)+'</h3>'+table(['业务指标','本期','上年同期','同比增量','占集团对应增量'],contributions);
   }
   const bridge=byId('hr-bridge');
   if (ids.length===1 && ['overview','returns'].includes(state.tab)) {
    const consolidated=db.observations.filter(r=>r.scope==='全部' && r.mode==='全部' &&
     r.region==='集团整体' && r.researchStatus==='verified');
    const profit=M.bridge(consolidated,ids[0],period,{periodBasis:controls.basis,currency:'CNY'});
    if (profit) {
     const factor=controls.unit==='亿元'?100:1;
     const formatDelta=v=>v==null?'—':(v>0?'+':'')+(v/factor).toFixed(2);
     const rows=profit.parts.map(p=>[esc(name(p.metric)),formatDelta(p.value)]);
     const core=consolidated.filter(r=>r.metric==='deducted_profit' && r.periodBasis===controls.basis && r.currency==='CNY');
     const now=getRow(core,period), before=getRow(core,M.prior(period));
     const breakdown=[['归母净利润',profit.delta]];
     if (now && before) {
      const delta=now.value-before.value;
      breakdown.push(['扣非归母净利润',delta],['归母减扣非差额',profit.delta-delta]);
     }
     const highlights=breakdown.map(([label,v])=>'<div><span>'+label+'同比增减</span><strong class="'+direction({value:v})+'">'+formatDelta(v)+'</strong></div>').join('');
     bridge.innerHTML='<div class="hr-grid-heading"><h3>归母净利润变动 <span>'+esc(periodLabel(period))+' · '+esc(controls.unit)+'</span></h3></div>'+
      '<div class="hr-profit-summary">'+highlights+'</div>'+waterfall(profit,name,controls.unit)+
      '<details class="hr-bridge-detail"><summary>查看各项贡献</summary>'+table(['项目','同比增减（'+esc(controls.unit)+'）'],rows)+'</details>';
    }
   }
   if (bridge.hasChildNodes() && ['returns','segments'].includes(state.tab)) {
    content.querySelector('.hr-desk').insertBefore(bridge,byId('hr-matrix'));
   }

   if(valuation){const vr=valuation.observations.filter(r=>ids.includes(r.companyId)&&r.asOf===valuationDate);content.insertAdjacentHTML('beforeend','<article class="oh-block"><h3>估值与一致预期 · '+esc(valuationDate)+'</h3>'+table(['公司','指标','数值','币种','期间定义','来源'],vr.map(r=>[esc(companies.find(c=>c.id===r.companyId)?.name),'<button data-hr-valuation="'+esc(r.metric)+'">'+esc(r.metric)+'</button>',esc(r.displayValue),esc(r.currency),esc(r.periodDefinition),(['valuation-a-response','valuation-us-response'].includes(r.sourceFile)?'<a href="data/companies/research/'+r.sourceFile+'.json" target="_blank" rel="noopener">'+esc(r.source)+'</a>':esc(r.source))]))+'<button id="hr-valuations">导出估值及预测历史</button><div id="hr-valuation-trend"></div></article>');document.getElementById('hr-valuations').onclick=()=>download(valuation.observations.filter(r=>ids.includes(r.companyId)),'估值与预测历史');
    if(!controls.valuation)controls.valuation=vr.find(r=>/PE|市盈率/.test(r.metric))?.metric||vr[0]?.metric||'';
    function valuationTrend(){const host=document.getElementById('hr-valuation-trend'),points=valuation.observations.filter(r=>ids.includes(r.companyId)&&r.metric===controls.valuation).map(r=>{const m=String(r.displayValue).replace(/,/g,'').match(/^([+-]?\d+(?:\.\d+)?)(.*)$/);return m?{...r,value:Number(m[1]),unit:m[2]||'倍'}:null;}).filter(Boolean),units=[...new Set(points.map(r=>r.currency+'|'+r.unit))];host.innerHTML='<h3>'+esc(controls.valuation)+'历史</h3>'+units.map((u,i)=>'<div id="hr-valuation-chart-'+i+'"></div>').join('');units.forEach((u,i)=>{const rs=points.filter(r=>r.currency+'|'+r.unit===u),dates=[...new Set(rs.map(r=>r.asOf))].sort();SiteCharts.drawPaired(document.getElementById('hr-valuation-chart-'+i),dates.map(date=>({period:date,values:companies.map(c=>{const a=rs.filter(r=>r.companyId===c.id&&r.asOf===date);return {name:c.name,value:a.length===1?a[0].value:null};})})),{name:controls.valuation,unit:u.replace('|',' · '),mode:'value',valueStyle:'line',legend:'series',gap:1.5,trimEmpty:false,colors:companies.map(c=>companyColor(c.id))});});}
    content.querySelectorAll('[data-hr-valuation]').forEach(b=>b.onclick=()=>{controls.valuation=b.dataset.hrValuation;save();valuationTrend();});valuationTrend();}

   const boardName=document.querySelector('[data-board-nav] strong');if(boardName)boardName.textContent=companies.length>1?'国内酒店同业对比':companies[0]?.name||'';
   save();
  }
  function save(){const u=new URL(location.href);u.searchParams.set('sampleView','3');for(const [k,v] of Object.entries(controls))v===''?u.searchParams.delete('hr-'+k):u.searchParams.set('hr-'+k,v);u.searchParams.set('tab',state.tab);u.searchParams.set('range',state.range);u.searchParams.set('peers',ids.join(','));u.searchParams.set('from',state.from);u.searchParams.set('to',state.to);history.replaceState(null,'',u);}
  paint();
 }
 function waterfall(profit,name,unit) {
  const factor=unit==='亿元'?100:1;
  const steps=[{label:'上年归母',from:0,to:profit.previous,total:true}];
  let running=profit.previous;
  for (const part of profit.parts) {
   if (!M.finite(part.value)) continue;
   const next=running+part.value;
   steps.push({label:name(part.metric),from:running,to:next,residual:part.metric==='unallocated'});
   running=next;
  }
  steps.push({label:'本期归母',from:0,to:profit.current,total:true});
  const levels=steps.flatMap(step=>[step.from,step.to]);
  const low=Math.min(0,...levels),high=Math.max(0,...levels);
  const width=Math.max(790,steps.length*77);
  const gap=width/steps.length;
  const y=value=>226-(value-low)/(high-low||1)*188;
  const bars=steps.map((step,i)=>{
   const center=gap*(i+.5);
   const amount=step.to-step.from, up=amount>=0;
   const color=step.total?'var(--site-accent)':step.residual?'#8593a4':up?'var(--site-up)':'var(--site-down)';
   const top=Math.min(y(step.from),y(step.to)), height=Math.abs(y(step.from)-y(step.to));
   const value=(amount>0 && !step.total?'+':'')+(amount/factor).toFixed(2);
   const anchor=top-8;
   const connector=i===steps.length-1?'':'<line x1="'+(center+20)+'" x2="'+(center+gap-20)+'" y1="'+y(step.to)+'" y2="'+y(step.to)+'" stroke="#a7b5c6" stroke-dasharray="3 3"/>';
   const labelParts=step.label.length>6?[step.label.slice(0,4),step.label.slice(4)]:[step.label];
   return '<g tabindex="0" text-anchor="middle"><title>'+esc(step.label)+' '+value+esc(unit)+'</title>'+connector+
    '<rect x="'+(center-20)+'" y="'+top+'" width="40" height="'+(amount===0?0:Math.max(.9,height))+'" rx="1" fill="'+color+'"/>'+
    '<text x="'+center+'" y="'+anchor+'" fill="'+color+'" font-size="12" font-weight="600">'+value+'</text>'+
    labelParts.map((t,j)=>'<text x="'+center+'" y="'+(249+16*j)+'" font-size="12" fill="#435972">'+esc(t)+'</text>').join('')+'</g>';
  });
  return '<div class="oh-scroll hr-waterfall"><svg role="img" aria-label="归母净利润同比变动瀑布图，'+esc(unit)+'" viewBox="0 0 '+width+' 278" style="min-width:'+width+'px;width:100%">'+
   '<line x1="0" x2="'+width+'" y1="'+y(0)+'" y2="'+y(0)+'" stroke="#a7b5c6"/>'+bars.join('')+'</svg></div>';
 }

 window.HotelResearch={tabs,render,quarters:async()=>{const d=await get();return [...new Set(d.coverage.flatMap(c=>c.periods).filter(p=>/^20\d\dQ[1-4]$/.test(p)))].sort();}};
})();
