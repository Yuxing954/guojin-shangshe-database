(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const {esc, downloadCsv} = SiteData;
  const params = new URLSearchParams(location.search);
  const channels = {food: '餐饮外卖', flash: '闪购', mix: '闪购构成'};
  let revisions,rows,latestEstimate,citation;
  const fields=['food','foodUE','flash','elephant','other','flashUE'];
  function loadVersion(id) {
    const idx=revisions.findIndex(v=>v.version===id);
    if(idx===-1)throw Error('版本不存在');
    const snapshots=new Map(),meta=revisions[idx];
    for(const v of revisions.slice(0,idx+1)){
      for(const row of v.rows)snapshots.set(row.period,{...row,meta:v});
    }
    const sorted=[...snapshots.values()].sort((a,b)=>a.period.localeCompare(b.period));
    latestEstimate=sorted.filter(r=>!r.forecast).at(-1).period;
    citation=meta.source+' · '+meta.published+' · '+meta.version+' 版';
    if(![meta.url,meta.document].every(x=>new URL(x).protocol==='https:'))throw Error('来源无效');
    document.querySelectorAll('.mt-controls a').forEach((a,i)=>a.href=i?meta.document:meta.url);
    source.dataset.published=meta.published;
    source.dataset.source=meta.source;
    const tbody=source.tBodies[0];tbody.replaceChildren();
    rows=sorted.map(r=>{
      const tr=tbody.insertRow(),th=document.createElement('th');
      th.scope='row';tr.append(th);
      const label=r.period.slice(2,4)+'M'+Number(r.period.slice(5))+(r.forecast?'E':'');
      for(const k of fields)tr.insertCell().textContent=r[k]??'—';
      tr.title=r.meta.source+' · '+r.meta.version+' 版';
      return {...r,tr,label,month:r.period};
    });
    $('mt-version').value=id;
    $('dashboard').hidden=false;
    setupRows();setMonths();renderReading();chart();
  }
  const volume = value => Number.isFinite(value) ? value.toLocaleString('zh-CN') : '—';
  const columns = [
    ['food', '餐饮外卖', '万单'], ['flash', '闪购', '万单'],
    ['elephant', '小象超市', '万单'], ['other', '其他闪购', '万单'],
    ['foodUE', '餐饮外卖 UE', '元'], ['flashUE', '闪购 UE', '元']
  ];
  const state = {month: params.get('mtMonth'), scope: params.get('mtScope') === 'estimated' ? 'estimated' : 'all',
    series: Object.hasOwn(channels, params.get('mtSeries')) ? params.get('mtSeries') : 'flash'};
  const selectedRows = () => rows.filter(r => state.scope === 'all' || !r.forecast);
  const source = $('mt-source');
  function setupRows(){
  for (const row of rows) {
    if (row.forecast) row.tr.classList.add('mt-forecast');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = row.label;
    button.dataset.mtMonth = row.month;
    button.title = '查看 ' + row.label + ' 与上月对比';
    row.tr.cells[0].replaceChildren(button);
  }
  }
  function setMonths() {
    const visible = selectedRows();
    const forecasts = visible.filter(r => r.forecast);
    const start = forecasts[0]?.month, end = forecasts.at(-1)?.month;
    let forecastRange = '';
    if (start) {
      const sameYear = [start, end].every(month => month.slice(0, 4) === latestEstimate?.slice(0, 4));
      const label = month => sameYear ? Number(month.slice(-2)) + '月' : SiteUI.periodLabel(month);
      forecastRange = '预测 ' + (start === end ? label(start) : label(start) + '–' + label(end));
    }
    SiteUI.asOf($('asof'), latestEstimate, ['专家测算', forecastRange, source.dataset.source + ' · 发布于 ' + source.dataset.published]);
    if (!visible.some(r => r.month === state.month)) state.month = latestEstimate || visible.at(-1).month;
    for(const key of ['estimate','forecast']){
      const items=visible.filter(r=>r.forecast===(key==='forecast'));
      const span=document.querySelector('.mt-'+key+'-key');
      span.textContent=items.length?[...new Set([items[0].label,items.at(-1).label])].join('–')+(key==='estimate'?' 专家测算':' 预测'):'';
    }
    document.querySelector('.mt-history .mt-note').textContent=$('mt-version').value+' 版'+(start?' · E 为预测':'');
    $('mt-scope').value = state.scope;
    $('mt-month').replaceChildren(...visible.map(r => new Option(r.label, r.month)));
    for (const row of rows) row.tr.hidden = !visible.includes(row);
  }
  function renderReading() {
    const visible = selectedRows();
    const current = visible.find(r => r.month === state.month);
    const before = new Date(current.month + '-01T00:00:00Z');
    before.setUTCMonth(before.getUTCMonth() - 1);
    const prev = visible.find(r => r.month === before.toISOString().slice(0, 7));
    $('mt-month').value = current.month;
    $('mt-basis').textContent = current.label + ' · ' + (current.forecast ? '预测' : '专家测算');
    source.querySelectorAll('[data-mt-month]').forEach(btn => {
      const active = btn.dataset.mtMonth === current.month;
      btn.setAttribute('aria-pressed', active);
      btn.closest('tr').classList.toggle('mt-current', active);
    });
    const cells = columns.map(([key, label, unit]) => {
      const raw = key.endsWith('UE');
      const value = current[key], prior = prev?.[key];
      const show = n => raw ? esc(n || '—').replace(/～(.+)$/, '～<span class="mt-limit">$1</span>') : esc(volume(n));
      const change = !raw && Number.isFinite(value) && Number.isFinite(prior) && prior > 0 ? (value / prior - 1) * 100 : null;
      const comparison = change === null ? '—' : (change > 0 ? '+' : '') + change.toFixed(1) + '%';
      const cls = change === null || change === 0 ? '' : change > 0 ? 'up' : 'down';
      const title = label.replace(' UE', '<span class="mt-limit"> UE</span>');
      return '<tr><th scope="row">' + title + '<small>' + unit + '</small></th><td>' + show(value) +
        '</td><td>' + show(prior) + '</td><td class="' + cls + '">' + comparison + '</td></tr>';
    });
    $('mt-readout').innerHTML = '<thead><tr><th>指标</th><th>' + current.label + '</th><th>' +
      (prev?.label || '上月') + '</th><th>环比</th></tr></thead><tbody>' + cells.join('') + '</tbody>';
  }
  function chart() {
    document.querySelectorAll('[data-mt-series]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mtSeries === state.series));
    const mix = state.series === 'mix';
    const visible=selectedRows(),calendar=[];
    for(const row of visible){
      if(calendar.length){
        const d=new Date(calendar.at(-1).month+'-01T00:00:00Z');
        for(d.setUTCMonth(d.getUTCMonth()+1);d.toISOString().slice(0,7)<row.month;d.setUTCMonth(d.getUTCMonth()+1)){
          calendar.push({month:d.toISOString().slice(0,7)});
        }
      }
      calendar.push(row);
    }
    const points = calendar.map(r => {
      const period = r.month + (r.forecast ? 'E' : '');
      const values = mix ? [{name:'小象超市',value:r.elephant}, {name:'其他闪购',value:r.other}] :
        [{name:channels[state.series],value:r[state.series]}];
      return {period, values, forecast:r.forecast};
    });
    SiteCharts.drawPaired($('mt-chart'), points, {
      name: channels[state.series] + '日均单量', unit:'万单', mode:'value', precision:0,
      source:citation, basis:'专家访谈测算，E 为预测', trimEmpty:false,
      valueStyle: mix ? 'line' : 'bar', legend: 'series', layout: 'spacious'
    });
    // Keep forecasts distinguishable even when the axis has to drop labels on narrow screens.
    $('mt-chart').classList.toggle('mt-has-forecast',visible.some(r=>r.forecast));
    $('mt-chart').classList.toggle('mt-mix', mix);
  }
  function sync() {
    SiteUI.save({mtVersion:$('mt-version').value,mtMonth:state.month,mtScope:state.scope,mtSeries:state.series});
    if (parent !== window) parent.postMessage({type:'industry-view'},location.origin);
  }
  $('mt-scope').onchange = e => {state.scope=e.target.value;setMonths();renderReading();chart();sync();};
  $('mt-month').onchange = e => {state.month=e.target.value;renderReading();sync();};
  source.onclick = e => {
    const b = e.target.closest('[data-mt-month]');
    if (!b) return;
    state.month = b.dataset.mtMonth;
    renderReading();sync();
    if ($('mt-readout').getBoundingClientRect().top < 0) $('mt-readout').closest('article').scrollIntoView({block:'start'});
  };
  document.querySelectorAll('[data-mt-series]').forEach(b => b.onclick = () => {state.series=b.dataset.mtSeries;chart();sync();});
  $('mt-export').onclick = () => downloadCsv(selectedRows().map(r=>({
    月份:r.month,口径:r.forecast?'预测':'专家测算','餐饮外卖日均单量（万单）':r.food,'餐饮外卖UE（元）':r.foodUE,
    '闪购日均单量（万单）':r.flash,'小象超市（万单）':r.elephant,'其他闪购（万单）':r.other,'闪购UE（元）':r.flashUE,
    选定版本:$('mt-version').value,数据版本:r.meta.version,来源:r.meta.source,发布日期:r.meta.published,原文:r.meta.url,文档:r.meta.document
  })),'美团外卖与闪购_'+$('mt-version').value+'_'+(state.scope==='all'?'含预测':'专家测算')+'.csv');
  $('mt-version').onchange=e=>{loadVersion(e.target.value);sync();};
  async function init(){
    $('retry').hidden=true;
    $('asof').textContent='正在读取美团数据…';
    try{
      const res=await fetch('data/meituan/versions.json',{cache:'no-cache'});
      if(!res.ok)throw Error('数据暂时不可用');
      const data=await res.json();
      if(data.schema!==1||!data.versions.length)throw Error('未取得有效数据');
      revisions=data.versions;
      $('mt-version').replaceChildren(...revisions.slice().reverse().map(v=>new Option(v.version,v.version)));
      const requested=params.get('mtVersion');
      if(requested&&!revisions.some(v=>v.version===requested)){
        $('asof').textContent='未找到所选版本';
        $('retry').textContent='查看最新版本';
        $('retry').onclick=()=>{params.delete('mtVersion');init().then(sync);};
        $('retry').hidden=false;
        return;
      }
      loadVersion(requested||revisions.at(-1).version);
    }catch{
      $('dashboard').hidden=true;
      $('asof').textContent='美团数据读取失败';
      $('retry').textContent='重新加载';$('retry').hidden=false;
      $('retry').onclick=init;
    }
  }
  init();
})();
