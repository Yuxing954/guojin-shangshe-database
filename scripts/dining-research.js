(function(){
'use strict';
const D=SiteData, e=D.esc, $=id=>document.getElementById(id), num=Number.isFinite;
const fmt=(n,p=1)=>num(n)?n.toLocaleString('zh-CN',{maximumFractionDigits:p}):'—';
const pct=n=>num(n)?(n>0?'+':'')+n.toFixed(1)+'%':'—';
const tabs={brand:'品牌经营',demand:'行业需求',supply:'供给与出清',chain:'连锁格局',category:'品类对比',cost:'成本盈利',finance:'上市公司'};
const host=$('dining-research'),nav=$('dining-tabs'),cache=new Map();
let ticket=0,tab='brand',sector,supply,companies,period='2026-06-30',metric='revenue',range=24,selected='肯德基',view='combo';
function get(path){
  if(!cache.has(path))cache.set(path,D.json(path).catch(err=>{cache.delete(path);throw err;}));
  return cache.get(path);
}
const opt=(items,value,id,label)=>'<label>'+label+'<select id="dr-'+id+'">'+Object.entries(items).map(([k,v])=>'<option value="'+e(k)+'"'+(k===String(value)?' selected':'')+'>'+e(v)+'</option>').join('')+'</select></label>';
const link=(url,label='原文 ↗')=>D.link(url)?'<a target="_blank" rel="noopener" href="'+e(D.link(url))+'">'+e(label)+'</a>':'—';
const src=id=>sector.sources.find(s=>s.id===id)||{};
const text=v=>e(String(v??'—'));
function section(title,body,actions=''){
  return '<section class="dining-panel dr-block"><div class="dr-head"><h2>'+text(title)+'</h2>'+actions+'</div>'+body+'</section>';
}
function table(head,rows,name){
  return '<div tabindex="0" class="dr-table" role="region" aria-label="'+e(name)+'"><table><thead><tr>'+head.map(x=>'<th scope="col">'+text(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((x,i)=>i?'<td>'+x+'</td>':'<th scope="row">'+x+'</th>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function matrix(title,head,rows){
  return section(title,table(head,rows,title),'<button type="button" data-dr-export>导出 CSV</button>');
}
host.addEventListener('click',ev=>{
  const btn=ev.target.closest('[data-dr-export]');
  if(!btn)return;
  const panel=btn.closest('.dr-block'),[head,...rows]=[...panel.querySelectorAll('tr')].map(tr=>[...tr.cells].map(cell=>{
    const a=cell.querySelector('a');return a?a.textContent+' '+a.href:cell.innerText;
  }));
  D.downloadCsv(rows.map(row=>Object.fromEntries(head.map((k,i)=>[k,row[i]]))),panel.querySelector('h2').textContent+'.csv');
});
function readout(cells){
  return '<div class="dr-stats">'+cells.map(([k,v,sub])=>'<div><span>'+text(k)+'</span><strong>'+text(v)+'</strong><small>'+text(sub)+'</small></div>').join('')+'</div>';
}
function series(id){return sector.metrics.find(m=>m.id==='dining_'+id)?.points||[];}
function plot(rows,options){
  SiteCharts.drawPaired($('dr-chart'),rows,{precision:1,legend:'series',...options});
}
function lines(title,rows,names,unit,source){
  plot(rows.map(([period,...v])=>({period,values:names.map((name,i)=>({name,value:v[i]}))})),{name:title,source,unit,mode:'value',valueStyle:'line'});
}
const demandMetrics={revenue:'全国餐饮收入',above_revenue:'限额以上餐饮收入',revenue_ytd:'全国收入累计',above_ytd:'限上收入累计',revenue_annual:'全国全年',above_annual:'限上全年'};
const costs={pork_cpi_yoy:'猪肉 CPI · 当月同比',food_cpi_ytd:'食品 CPI · 累计同比'};
function demand(isCost=false){
  const metrics=isCost?costs:demandMetrics;
  if(!Object.hasOwn(metrics,metric))metric=Object.keys(metrics)[0];
  const byId=id=>{
    const changes=new Map(series(id==='above_revenue'?'above_yoy':id+'_yoy').map(r=>[r.period,r]));
    return series(id).map(r=>({...r,change:r.change??changes.get(r.period)?.value,changeSource:r.changeSourceId||changes.get(r.period)?.sourceId||r.sourceId}));
  };
  const data=byId(metric),name=metrics[metric],annual=metric.includes('annual'),rows=data.slice(annual?0:-range);
  const cards=isCost?'':readout(Object.entries(metrics).slice(0,4).map(([k,label])=>{
    const r=byId(k).at(-1);
    return [label+' · 亿元',fmt(r?.value,2),(r?.periodLabel||'')+'　同比 '+pct(r?.change)];
  }));
  const controls=opt(metrics,metric,'metric','指标')+(annual?'':opt({12:'近 12 期',24:'近 24 期',36:'近 36 期',0:'全部'},range,'range','范围'))+
    (isCost?'':opt({combo:'金额与同比',change:'同比',value:'金额'},view,'mode','显示'));
  const unit=isCost?'%':'亿元';
  const head=['期间',name+'（'+unit+'）',...(isCost?[]:['同比']),'来源'];
  const detail=rows.slice().reverse().map(r=>{
    const s=src(r.sourceId),alt=src(r.changeSource);
    return [e(r.periodLabel),fmt(r.value,4),...(isCost?[]:[pct(r.change)]),link(s.url,s.publisher||'来源 ↗')+(!isCost&&alt.url&&s.url!==alt.url?' '+link(alt.url,'同比 ↗'):'')];
  });
  host.innerHTML=cards+section(isCost?'食材价格参考':name,'<div id="dr-chart"></div><small>'+(isCost?'居民消费价格指数 · 仅作价格参考':'国家统计局 / Choice · 1—2 月合并发布')+'</small>',controls)+
    (isCost?margin():operating(['turnover','spend_person','atp','same_sales','same_sales_yoy','same_ads','same_transactions_yoy'],'客流与同店经营'))+
    matrix(name+'明细',head,detail);
  plot(rows.map(r=>({period:r.periodLabel,value:r.value,change:r.change})),{name,unit,mode:isCost?'value':view,valueStyle:isCost?'line':'bar',source:isCost?'Choice · 价格指数':'国家统计局 / Choice · 统计局可比口径',precision:2});
  $('dr-metric').onchange=ev=>{metric=ev.target.value;demand(isCost);};
  if(!annual)$('dr-range').onchange=ev=>{range=+ev.target.value;demand(isCost);};
  if(!isCost)$('dr-mode').onchange=ev=>{view=ev.target.value;demand();};
}
function operating(keys,title){
  const periodRows=sector.companyObservations.filter(x=>keys.includes(x.metricId));
  return matrix(title,['公司','报告期','指标','数值','单位','统计范围','来源'],periodRows.map(x=>[
    text(sector.companies.find(c=>c.id===x.companyId)?.name),text(x.period),text(x.label),fmt(x.value,x.precision),text(x.unit),text(x.scope),link(src(x.sourceId).url)
  ]));
}
function margin(){
  return matrix('百胜中国 · 占自营餐厅销售额比例',[...supply.costHeaders,'来源'],supply.cost.map(([brand,date,...values])=>[text(brand),text(date),...values.map(x=>x.toFixed(1)+'%'),link(supply.sources[supply.costSource].split('#')[0],'公告 ↗')]))+
    operating(['raw_material_ratio','labor_ratio','store_margin'],'原材料、人工与门店利润率');
}
function supplyPage(){
  const brands=['肯德基','必胜客'];
  const subset=supply.stores.filter(x=>x.brand===selected&&/^\d{4}$/.test(x.period));
  const points=subset.map(r=>[r.period,series('revenue_annual_yoy').find(p=>p.period===r.period)?.value,(r.ending/r.opening-1)*100]);
  host.innerHTML=section('全国需求与样本品牌供给 · 年度同比','<div id="dr-chart"></div><small>全国餐饮收入 · 品牌年末门店含加盟 · '+link(supply.sources.cc25,'行业来源 ↗')+'</small>',opt(Object.fromEntries(brands.map(x=>[x,x])),selected,'supply','品牌'))+
    matrix('品牌门店变动 · 家',['品牌','报告期','期初','新开','关闭','净增','期末','期末同比','同期全国收入同比','来源'],
    supply.stores.slice().sort((a,b)=>b.period.localeCompare(a.period)).map(x=>{
      const sales=series('revenue_annual_yoy').find(r=>r.period===x.period);
      return [text(x.brand),text(x.period),...[x.opening,x.added,x.closed,x.added-x.closed,x.ending].map(n=>fmt(n,0)),/^\d{4}$/.test(x.period)?pct((x.ending/x.opening-1)*100):'—',pct(sales?.value),link(supply.sources[x.period],'门店 ↗')+(sales?' '+link(src(sales.sourceId).url,'收入 ↗'):'')];
    }))+matrix('行业供给与出清 · 中国连锁经营协会 / 美团',['期间','样本及指标','数值','来源'],supply.market.map(([p,k,v,s])=>[text(p),text(k),text(v),link(supply.sources[s])]))+
    operating(['stores','stores_self','stores_franchise','new_stores'],'其他品牌门店披露');
  lines('年度同比',points,['全国餐饮收入',selected+'年末门店'],'%','国家统计局 · 百胜中国公告');
  $('dr-supply').onchange=ev=>{selected=ev.target.value;supplyPage();};
}
function chain(){
  const rows=supply.chain;
  host.innerHTML=section('餐饮连锁化率','<div id="dr-chart"></div><small>中国连锁经营协会 / 美团 · 门店口径</small>')+
    matrix('连锁与非连锁占比',['年份','餐饮连锁化率','非连锁占比（差额）','饮品店连锁化率','原始披露'],rows.map(r=>[text(r.period),r.all+'%',(100-r.all)+'%',r.beverage+'%',link(supply.sources.cc24,'2025 版 ↗')+' '+link(supply.sources.cc25,'2026 版 ↗')]))+
    matrix('不同规模连锁品牌 · 门店同比',['年份','门店规模','同比','来源'],supply.market.filter(r=>r[1].includes('连锁品牌')).map(([p,k,v,s])=>[text(p),text(k),text(v),link(supply.sources[s])]));
  lines('连锁化率',rows.map(r=>[r.period,r.all,r.beverage]),['全国餐饮','饮品店'],'%','中国连锁经营协会 / 美团');
}
function category(){
  const seriesByBrand=['肯德基','必胜客'].map(b=>supply.stores.filter(x=>x.brand===b));
  const names=['快餐 · 肯德基','西式正餐 · 必胜客','咖啡 · 瑞幸（全球）'];
  const rows=supply.coffee.map(r=>[r.period,...seriesByBrand.map(x=>x.find(a=>a.period===r.period)?.ending),r.ending]);
  host.innerHTML=section('分品类代表品牌 · 年末门店变化','<div id="dr-chart"></div><small>百胜中国旗下两品牌及瑞幸全球门店 · 样本品牌口径</small>')+
    matrix('年末门店 · 家',['年份',...names,'公司公告'],rows.map(([p,...v],i)=>[p,...v.map(x=>fmt(x,0)),link(supply.sources[p],'百胜 ↗')+' '+link(supply.sources[supply.coffee[i].source],'瑞幸 ↗')]));
  lines('品牌门店',rows,names,'家','百胜中国与瑞幸咖啡年度及季度报告');
}
function finance(){
  const reports=companies.flatMap(c=>c.rows.filter(r=>r.basis==='FY'||r.basis==='YTD'));
  const dates=[...new Set(reports.map(r=>r.period))].sort().reverse();
  if(!dates.includes(period))period=dates[0];
  const label=p=>p.endsWith('-12-31')?p.slice(0,4)+' 全年':p.slice(0,4)+' 年 1–'+Number(p.slice(5,7))+' 月';
  const money=x=>num(x)?fmt(x/1e8,2):'—';
  const rows=companies.map(c=>{
    const find=p=>c.rows.find(r=>r.period===p&&['FY','YTD'].includes(r.basis));
    const x=find(period),y=find((+period.slice(0,4)-1)+period.slice(4));
    if(!x)return null;
    const yoy=k=>x.currency===y?.currency&&x.basis===y.basis&&num(x[k])&&y[k]>0?pct((x[k]/y[k]-1)*100):'—';
    return ['<a target="_top" href="company-history.html?code='+encodeURIComponent(c.code)+'">'+e(c.name)+' ↗</a>',label(period),text(x.currency),money(x.revenue),yoy('revenue'),money(x.parent_profit),yoy('parent_profit'),money(x.operating_cf),num(x.net_profit)&&x.revenue>0?(100*x.net_profit/x.revenue).toFixed(1)+'%':'—','<a target="_top" href="research.html?kind=views&amp;q='+encodeURIComponent(c.name)+'">观点 ↗</a>'];
  }).filter(Boolean);
  host.innerHTML=section('上市公司财务 · '+rows.length+' 家','<small>东方财富公开财务报表 · 集团合并 · 亿元 / 亿美元，分币种列示 · 非正基数不计算同比</small>',opt(Object.fromEntries(dates.map(p=>[p,label(p)])),period,'report','报告期'))+
    matrix('经营财务横向对比',['公司','报告期','币种','营收','营收同比','归母净利','归母同比','经营现金流净额','净利率','研究'],rows);
  $('dr-report').onchange=ev=>{period=ev.target.value;finance();};
}
async function display(id){
  const seq=++ticket;
  tab=Object.hasOwn(tabs,id)?id:'brand';
  for(const b of nav.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.dr===tab));
  const isBrand=tab==='brand';
  $('dr-brands').hidden=!isBrand;
  $('asof').hidden=!isBrand;
  document.querySelector('.dining-actions').hidden=!isBrand;
  host.hidden=isBrand;
  const hash=new URLSearchParams(location.hash.slice(1));
  if(isBrand)hash.delete('tab');else hash.set('tab',tab);
  history.replaceState(null,'','#'+hash);
  if(window!==window.parent)window.parent.postMessage({type:'industry-view'},location.origin);
  if(isBrand){$('trend-brand').onchange?.();return;}
  host.innerHTML='<p role="status">正在读取数据…</p>';
  try{
    if(tab==='finance'){
      const meta=await get('data/history/companies-index.json');
      companies=await Promise.all(meta.rows.filter(r=>r.sector==='餐饮&茶饮'||r.code==='9658.HK').map(r=>get(r.path)));
    }else{
      if(!['chain','category'].includes(tab))sector=await get('data/sectors/dining.json');
      if(tab!=='demand')supply=await get('data/dining/supply.json');
    }
    if(seq!==ticket)return;
    ({finance,demand,supply:supplyPage,chain,category,cost:()=>demand(true)})[tab]();
  }catch(err){
    if(seq!==ticket)return;
    host.innerHTML='<p role="alert">数据加载失败</p><button type="button">重试</button>';
    host.querySelector('button').onclick=()=>display(tab);
  }
}
for(const [key,name] of Object.entries(tabs)){
  const btn=document.createElement('button');
  btn.type='button';btn.dataset.dr=key;btn.textContent=name;
  btn.onclick=()=>display(key);nav.append(btn);
}
const initial=new URLSearchParams(location.hash.slice(1)).get('tab');
window.DiningResearch={start:()=>display(initial),get tab(){return tab;}};
})();
