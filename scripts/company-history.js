(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const {esc, fmt, json, downloadCsv} = SiteData;
  const query = Object.fromEntries(new URLSearchParams(location.search));
  const defaults = {mode:'finance',basis:'FY',code:'600754.SH',sector:'',currency:'',peer:'',metric:'',range:'10',
                    scale:'100000000',change:'value',search:'',order:'desc',from:'',to:''};
  const state = {...defaults, ...Object.fromEntries(Object.entries(query).filter(([k])=>Object.hasOwn(defaults,k)))};
  const names = {CNY:'人民币',HKD:'港元',USD:'美元',GBP:'英镑'};
  const cache = new Map(), finite = Number.isFinite;
  const pick = (key,options) => {
    $(key).replaceChildren(...options.map(([value,text])=>new Option(text,value)));
    select(key);
  };
  function select(key) {
    const el=$(key);
    el.value=state[key];
    if (el.selectedIndex<0) el.selectedIndex=0;
    state[key]=el.value;
  }
  function load(path) {
    if(!cache.has(path)) cache.set(path,json(path).catch(err=>{cache.delete(path);throw err;}));
    return cache.get(path);
  }
  let directory, list, current, peer, view, downloadRows, version=0;
  const financial=()=>state.mode==='finance', market=()=>state.mode==='market';
  const hide=(key,hidden)=>$(key).closest('label').hidden=hidden;
  const yearKey=r=>r.report?.slice(0,4);
  const quarterKey=r=>r.report?.slice(5);
  const fiscal={Q1:'Q1',Q6:'H1',Q9:'Q1-3',FY:'FY',Q2:'Q2',Q3:'Q3',Q4:'Q4'};
  const label=r=>financial()?yearKey(r).slice(-2)+fiscal[quarterKey(r)]:r.period;
  const chars=(k)=>String(k??'').toLowerCase().trim();
  function quarters(shard,raw) {
    const result=[], source=shard.sources;
    const balance=Object.keys((source.bs||source.hkb||source.usb).fields);
    const flow=[...Object.keys((source.inc||source.hki||source.usi).fields),...Object.keys((source.cf||source.hkc||source.usc).fields),'gross_profit'].filter(k=>k!=='eps');
    const byReport=new Map(raw.map(r=>[r.report,r]));
    for (const row of raw) {
      const key=quarterKey(row), year=yearKey(row);
      if(key==='Q1') {result.push(row); continue;}
      if(row.basis==='Q') {
        const combined=byReport.get(year+'/'+({Q2:'Q6',Q3:'Q9',Q4:'FY'})[key]);
        const copy={...row};
        if(combined?.period===row.period) for(const k of balance) if(finite(combined[k])) copy[k]=combined[k];
        result.push(copy);continue;
      }
      if(!(source.inc||source.hki) || !['Q6','Q9','FY'].includes(key)) continue;
      const prev=byReport.get(year+'/'+({Q6:'Q1',Q9:'Q6',FY:'Q9'})[key]);
      if(!prev||prev.start!==row.start)continue;
      const q={period:row.period,report:year+'/'+({Q6:'Q2',Q9:'Q3',FY:'Q4'})[key],basis:'Q',currency:row.currency,
               disclosedAt:row.disclosedAt,formula:row.report+' − '+prev.report,alerts:row.alerts};
      for(const k of flow)if(finite(row[k])&&finite(prev[k]))q[k]=Number((row[k]-prev[k]).toFixed(2));
      for(const k of balance)if(finite(row[k]))q[k]=row[k];
      if(finite(q.gross_profit)&&q.revenue>0)q.gross_margin=q.gross_profit/q.revenue*100;
      if(finite(q.liabilities)&&q.assets>0)q.debt_ratio=q.liabilities/q.assets*100;
      result.push(q);
    }
    return result.sort((a,b)=>a.period.localeCompare(b.period));
  }
  function financeRows(shard) {
    const raw=shard.rows.filter(r=>r.currency===state.currency);
    if(state.basis==='Q')return quarters(shard,raw);
    return raw.filter(r=>state.basis==='YTD'?r.basis!=='Q':quarterKey(r)===state.basis);
  }
  function forecast(shard) {
    const reports=new Map(),labels={},units={};
    for(const r of shard.rows) {
      const key=r.metric;
      const parts=String(r.displayValue).replaceAll(',','').match(/^(-?[\d.]+)(.*)$/);
      if(!parts||!finite(Number(parts[1])))continue;
      const row=reports.get(r.asOf)||{period:r.asOf,currency:r.currency};
      row[key]=Number(parts[1]);labels[key]=key;units[key]=parts[2]||'倍';reports.set(r.asOf,row);
    }
    return {raw:[...reports.values()].sort((a,b)=>a.period.localeCompare(b.period)),labels,units};
  }
  function prepare(shard) {
    if(financial()) return {raw:financeRows(shard),labels:directory.metrics,units:{}};
    if(!market())return forecast(shard);
    const labels={},units={};
    shard.columns.slice(1).forEach((key,i)=>{labels[key]=shard.labels[i+1];units[key]=list.units[i+1];});
    const raw=shard.rows.map(r=>Object.fromEntries([['period',r[0]],['currency','CNY'],...shard.columns.slice(1).map((key,i)=>[key,r[i+1]])]));
    return {raw,labels,units};
  }
  function amount(k) {
    return financial()?k!=='eps'&&!directory.percent.includes(k):market()&&k==='TOTAL_MARKET_CAP';
  }
  function unit(k) {
    if(state.change==='cagr')return '%';
    if(state.change!=='value')return directory.percent.includes(k)?'pct':'%';
    if(amount(k))return ({100000000:'亿',1000000:'百万',1:''})[state.scale]+(state.currency==='CNY'?'元':names[state.currency]);
    if(financial())return k==='eps'?names[state.currency]+'/股':'%';
    return view.units[k];
  }
  function converted(raw) {
    const byReport=new Map(raw.map(r=>[r.report,r]));
    return raw.map((r,i)=>{
      const year=Number(yearKey(r)), key=quarterKey(r);
      const prior=state.change==='cagr'?byReport.get((year-3)+'/'+key):state.change==='yoy'?byReport.get((year-1)+'/'+key):raw[i-1];
      const contiguous=state.change==='qoq'&&prior&&((year-Number(yearKey(prior)))*4+Number(key.slice(1))-Number(quarterKey(prior).slice(1))===1);
      const result={...r};
      for(const k of view.keys) {
        const n=r[k], p=prior?.[k];
        if(!finite(n)){result[k]=null;continue;}
        if(state.change==='value'){result[k]=amount(k)?n/Number(state.scale):n;continue;}
        if(!finite(p)||(state.change==='qoq'&&!contiguous)){result[k]=null;continue;}
        if(state.change==='cagr'){
          result[k]=!directory.percent.includes(k)&&p>0&&n>=0&&prior.currency===r.currency?(Math.cbrt(n/p)-1)*100:null;
          continue;
        }
        result[k]=directory.percent.includes(k)?n-p:p>0?(n/p-1)*100:null;
        if(!directory.percent.includes(k)&&p<0&&k.includes('profit'))result[k]=n>=0?'扭亏':n>p?'减亏':n<p?'增亏':'持平';
      }
      return result;
    });
  }
  function bound(rows) {
    const end=rows.at(-1)?.period;
    if(!end)return [];
    if(state.range==='custom')return rows.filter(r=>(!state.from||r.period>=state.from)&&(!state.to||r.period<=state.to));
    if(state.range==='all')return rows;
    const first=(Number(end.slice(0,4))-Number(state.range))+end.slice(4);
    return rows.filter(r=>r.period>first);
  }
  function enrich(meta) {
    if(!meta)return null;
    if(!list.forecasts)return load(meta.path);
    return {...meta,path:null,rows:list.forecasts.filter(r=>r.companyId===meta.id)};
  }
  async function init() {
    const task=++version;
    $('state').hidden=false;$('state').textContent='正在读取历史数据…';$('workspace').hidden=true;
    try {
      if(!['finance','market','consensus'].includes(state.mode))state.mode='finance';
      directory=await load('data/history/companies-index.json');
      let index=directory;
      if(market()) index=await load('data/history/companies-market-index.json');
      else if(!financial()){
        const val=await load('data/companies/research/valuation.json');
        const forecasts=val.observations.filter(r=>r.status==='forecast');
        index={forecasts,notes:val.notes,rows:directory.rows.filter(c=>forecasts.some(r=>r.companyId===c.id))};
      }
      if(task!==version)return;
      list=index;
      $('modes').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode)));
      pick('sector',[['','全部行业'],...[...new Set(list.rows.map(x=>x.sector))].map(k=>[k,k])]);
      const companies=list.rows.filter(c=>!state.sector||c.sector===state.sector);
      pick('code',companies.map(c=>[c.code,c.name+'  '+c.code]));
      const target=companies.find(c=>c.code===state.code);
      const currencies=financial()?target.currencies:market()?['CNY']:[list.forecasts.find(r=>r.companyId===target.id).currency];
      if(!state.currency||!currencies.includes(state.currency))state.currency=currencies.includes('USD')?'USD':currencies.at(-1);
      pick('currency',currencies.map(k=>[k,names[k]||k]));
      hide('currency',currencies.length<2);
      const peers=list.rows.filter(c=>c.code!==target.code&&(financial()?c.currencies.includes(state.currency):market()||list.forecasts.some(r=>r.companyId===c.id&&r.currency===state.currency)));
      pick('peer',[['','不对比'],...peers.map(c=>[c.code,c.name+'  '+c.code])]);
      const resolved=await Promise.all([enrich(target),enrich(peers.find(c=>c.code===state.peer))]);
      if(task!==version)return;
      [current,peer]=resolved;
      hide('basis',!financial());hide('change',!financial());hide('scale',!financial()&&!market());
      select('basis');select('range');select('scale');
      if(!financial())state.change='value';
      if(state.basis!=='Q'&&state.change==='qoq')state.change='value';
      $('change').querySelector('[value="qoq"]').disabled=state.basis!=='Q';
      select('change');
      for(const key of ['from','to','search'])$(key).value=state[key];
      if(financial()){
        const options=[...$('basis').options];
        const old=state.basis;
        for(const opt of options){state.basis=opt.value;opt.disabled=!financeRows(current).length;}
        state.basis=options.find(o=>!o.disabled&&o.value===old)?.value||options.find(o=>!o.disabled)?.value;
        select('basis');
      }
      const prepared=prepare(current);
      const keys=Object.keys(prepared.labels).filter(k=>(state.change!=='cagr'||!directory.percent.includes(k))&&prepared.raw.some(r=>finite(r[k])));
      if(!keys.length)throw Error('所选口径没有可用的历史记录');
      view={...prepared,keys};
      if(!keys.includes(state.metric))state.metric=market()?'PE_TTM':keys[0];
      pick('metric',keys.map(k=>[k,view.labels[k]]));
      const last=prepared.raw.at(-1).period;
      SiteUI.asOf($('asof'),last,[current.name,financial()?names[state.currency]:market()?'日行情':'预测快照']);
      $('coverage').textContent=list.rows.length+' 家公司 · '+current.name+'  '+prepared.raw[0].period+' 至 '+last;
      $('workspace').hidden=false;$('state').hidden=true;
      render();
    }catch(err){
      if(task!==version)return;
      $('state').innerHTML='读取失败，'+esc(err.message)+' <button class="portal-button" id="reload">重试</button>';
      $('reload').onclick=()=>{cache.clear();init();};
    }
  }
  function display(n,k) {
    if(typeof n==='string')return n;
    if(!finite(n))return '—';
    if(n!==0&&Math.abs(n)<.005)return n.toPrecision(3);
    return fmt(n,k==='eps'||!financial()&&!market()?4:2);
  }
  function draw(rows) {
    const k=state.metric,title=view.labels[k]+(state.change==='cagr'?' · 三年 CAGR':''), suffix=unit(k);
    const last=rows.at(-1);
    const values=rows.map(r=>r[k]).filter(finite);
    const rank=market()&&finite(last?.[k])?values.filter(n=>n<=last[k]).length/values.length*100:null;
    const extra=finite(rank)?'<span>区间分位 <b>'+fmt(rank,1)+'%</b></span>':'';
    $('chartHead').innerHTML='<strong>'+esc(title)+' · '+esc(suffix)+'</strong>'+(!last?'': '<span>'+esc(current.name)+'  '+esc(label(last))+' <b>'+esc(display(last[k],k))+'</b></span>')+extra;
    let points=rows;
    if(market()&&rows.length>365)points=rows.filter((r,i)=>r.period.slice(0,7)!==rows[i+1]?.period.slice(0,7));
    const comparable=peer?new Map(converted(prepare(peer).raw).map(r=>[r.period+'|'+(quarterKey(r)||''),r])):null;
    const chart=points.map(r=>{
      const value=finite(r[k])?r[k]:null;
      const values=[{name:current.name,value}];
      if(peer) {
        const n=comparable.get(r.period+'|'+(quarterKey(r)||''))?.[k];
        values.push({name:peer.name,value:finite(n)?n:null});
      }
      return {period:label(r),values};
    });
    SiteCharts.drawPaired($('curve'),chart,{name:title,source:market()||financial()?current.source:'东方财富 Choice',unit:suffix,mode:'value',legend:'series',precision:2,valueStyle:market()||peer||points.length>35?'line':'bar'});
    const hints=[];
    if(financial()&&state.basis==='Q'&&(current.sources.inc||current.sources.hki))hints.push('单季流量由同年累计值相减，期末余额直接取原值，缺少基期时不推算');
    if(financial()&&state.basis==='YTD')hints.push('按财年累计，含年报');
    if(market())hints.push((rows.length>365?'图表显示每月最后一个交易日，':'')+'分位按区间内不高于最新值的有效交易日占比计算，表格保留全部日线');
    if(!financial()&&!market())hints.push('Choice 预测快照，NTM 指未来十二个月，FY1 至 FY3 沿用供应商财年定义');
    if(peer)hints.push(chart.some(p=>finite(p.values[1].value))?'对比图仅匹配同币种、同截止日及同报告口径，明细为主选公司':'对比公司无同口径数据');
    if(state.change==='cagr')hints.push('同币种、同财年期间与三年前比较。比率、非正基期和负终值不计算');
    else if(state.change!=='value')hints.push('非正基数不计算增速，利润负基数以盈亏变化标示');
    $('hint').textContent=hints.join('。');
  }
  function exportData(rows,keys) {
    return rows.map(r=>{
      const obj={公司:current.name,证券代码:current.code,记录日期:r.period,币种:r.currency};
      if(financial())Object.assign(obj,{财年期间:r.report,显示:$('change').selectedOptions[0].text,口径:r.basis,披露日期:r.disclosedAt,单季流量公式:r.formula,勾稽异常:r.alerts?.join(',')});
      for(const k of keys)obj[view.labels[k]+'（'+unit(k)+'）']=r[k]??'';
      obj.来源=financial()?current.source:market()?list.source:'东方财富Choice';
      return obj;
    });
  }
  const pager=document.createElement('div');
  pager.className='desk-actions';
  $('message').after(pager);
  let copyMatrix;
  function table(rows,offset=0) {
    const keys=view.keys.filter(k=>chars(view.labels[k]+' '+k).includes(chars(state.search)));
    const ordered=state.order==='asc'?rows:[...rows].reverse();
    const limit=60,sorted=ordered.slice(offset,offset+limit);
    pager.hidden=!keys.length||ordered.length<=limit;
    if(!pager.hidden){
      pager.innerHTML='<button type="button">上一组</button><span>'+(offset+1)+' – '+(offset+sorted.length)+' / '+ordered.length+' 期</span><button type="button">下一组</button>';
      const [prev,next]=pager.querySelectorAll('button');
      prev.disabled=!offset;next.disabled=offset+limit>=ordered.length;
      prev.onclick=()=>table(rows,offset-limit);next.onclick=()=>table(rows,offset+limit);
    }
    $('matrix').scrollLeft=0;
    $('order').textContent=state.order==='asc'?'最早在前':'最新在前';
    $('detailTitle').textContent=current.name+' · '+(financial()?'财务明细':market()?'交易明细':'预测明细');
    $('message').textContent=ordered.length+' 期 · '+keys.length+' 个指标'+(financial()?' · '+names[state.currency]+' · 点击指标查看趋势':'');
    const header='<thead><tr><th>指标 / '+(financial()?'报告期':market()?'交易日':'预测时点')+'</th>'+sorted.map(r=>'<th>'+esc(label(r))+'</th>').join('')+'</tr></thead>';
    const line=(name,fn)=>'<tr><th scope="row">'+name+'</th>'+sorted.map(r=>'<td>'+esc(fn(r)||'—')+'</td>').join('')+'</tr>';
    const dates=financial()?line('期末日',r=>r.period)+line('来源标注披露日',r=>r.disclosedAt):'';
    const alert=sorted.some(r=>r.alerts)?line('勾稽提示',r=>r.alerts?.map(a=>a==='balance'?'资产负债待核':'净利润待核').join('、')):'';
    const body=keys.map(k=>'<tr class="'+(k===state.metric?'active':'')+'"><th scope="row"><button data-key="'+esc(k)+'">'+esc(view.labels[k])+' · '+esc(unit(k))+'</button></th>'+sorted.map(r=>'<td>'+esc(display(r[k],k))+'</td>').join('')+'</tr>').join('');
    $('matrix').innerHTML=keys.length&&rows.length?'<table>'+header+'<tbody>'+dates+alert+body+'</tbody></table>':'<div class="portal-empty">当前筛选无数据</div>';
    $('export').disabled=$('copy').disabled=!keys.length||!sorted.length;
    downloadRows=()=>exportData(ordered,keys);
    copyMatrix=()=>{
      const records=downloadRows();
      return Object.keys(records[0]).map(k=>[k,...records.map(r=>r[k]??'')].join('\t')).join('\r\n');
    };
  }
  function sources() {
    const links=financial()?Object.entries(current.sources).map(([key,s])=>'<a href="'+esc(s.url)+'" target="_blank" rel="noopener">'+esc(s.name)+' ↗</a>').join(''):
      market()?'<a href="'+esc(current.sourceUrl)+'" target="_blank" rel="noopener">历史估值接口 ↗</a>':'<a href="data/companies/research/valuation.json" target="_blank" rel="noopener">预测记录与定位 ↗</a>';
    let notes=financial()?[directory.scope,...directory.notes]:market()?['收盘价和总市值为人民币口径，估值倍数采用原始交易日记录，未将当前盈利预测回填历史。']:list.notes;
    if(financial()&&current.code==='1179.HK')notes=[...notes,'华住使用同一上市集团 HTHT.O 的合并财务报表，不代表港股每股或交易口径。'];
    if(financial()&&state.basis==='Q')notes=[...notes,'美股按单季报列示。A 股及港股一季度直接取值，其余季度用同财年相邻累计流量求差。毛利率为当季毛利润除以收入，资产负债率为期末负债除以资产。EPS 和收益率不直接相减。'];
    if(financial())notes=[...notes,'单项披露日不同的，表中显示各表最晚披露日。历史重述和更正可能使供应商日期晚于首次公告日，分表日期和字段代码见原始记录。'];
    const restated=financial()&&current.code==='600754.SH'?'<p>锦江酒店营业收入取次年重述值。2021 年调整前 113.39 亿元，调整后 114.00 亿元，见 <a target="_blank" rel="noopener" href="https://static.cninfo.com.cn/finalpage/2023-04-12/1216380683.PDF#page=7">2022 年报第 7 页 ↗</a>。2022 年调整前 110.08 亿元，调整后 113.10 亿元，见 <a target="_blank" rel="noopener" href="https://static.cninfo.com.cn/finalpage/2024-04-02/1219492848.PDF#page=8">2023 年报第 8 页 ↗</a>。</p>':'';
    if(financial()||market())notes=[current.source+' · '+(current.sourceCode||current.code)+' · 采集于 '+SiteUI.date(current.updatedAt),...notes];
    $('sources').innerHTML='<p>'+links+(current.path?'<a href="'+esc(current.path)+'" download>下载原始记录</a>':'')+'</p>'+restated+notes.map(n=>'<p>'+esc(n)+'</p>').join('');
  }
  function render() {
    hide('from',state.range!=='custom');hide('to',state.range!=='custom');
    const rows=bound(converted(view.raw));
    draw(rows);table(rows);sources();SiteUI.save(state);
  }
  $('modes').onclick=e=>{
    const mode=e.target.closest('button')?.dataset.mode;
    if(!mode||mode===state.mode)return;
    Object.assign(state,{mode,peer:'',sector:'',currency:'',metric:'',search:'',change:'value',range:mode==='market'?'3':'10',from:'',to:''});
    init();
  };
  for(const key of ['sector','code','peer','basis','currency','metric','range','from','to','scale','change']){
    $(key).onchange=()=>{
      state[key]=$(key).value;
      if(['sector','code'].includes(key)){state.currency='';state.search='';}
      if(['sector','code','peer','basis','currency','change'].includes(key)){init();return;}
      render();
    };
  }
  $('search').oninput=SiteUI.debounce(()=>{state.search=$('search').value;table(bound(converted(view.raw)));SiteUI.save(state);});
  $('matrix').onclick=e=>{const key=e.target.closest('[data-key]')?.dataset.key;if(key){state.metric=key;$('metric').value=key;render();}};
  $('order').onclick=()=>{state.order=state.order==='asc'?'desc':'asc';render();};
  $('export').onclick=()=>downloadCsv(downloadRows(),current.name+'-'+state.mode+'-筛选.csv');
  $('all').onclick=()=>{
    if(!financial()){downloadCsv(exportData(converted(view.raw),view.keys),current.name+'-'+state.mode+'-完整历史.csv');return;}
    const rows=current.rows.map(r=>{
      const record={公司:current.name,代码:current.code,期末日:r.period,报告期:r.report,口径:r.basis,币种:r.currency,披露日:r.disclosedAt,来源:current.source,口径核验:r.alerts?.join(',')};
      for(const [k,title] of Object.entries(directory.metrics))record[title+'（'+(directory.percent.includes(k)?'%':k==='eps'?'原币元/股':'原币元')+'）']=r[k]??'';
      return record;
    });
    downloadCsv(rows,current.name+'-原币财报完整历史.csv');
  };
  $('copy').onclick=async()=>{
    const text=copyMatrix();
    try{await navigator.clipboard.writeText(text);$('message').textContent='已复制，可粘贴至 Excel';}
    catch{$('message').textContent='浏览器未允许复制，可导出当前筛选。';}
  };
  init();
})();
