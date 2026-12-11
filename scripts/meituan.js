(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const {esc, downloadCsv} = SiteData;
  const params = new URLSearchParams(location.search);
  const channels = {food: '餐饮外卖', flash: '闪购', mix: '闪购构成'};
  // Read the original table without coercing UE ranges to point estimates.
  const rows = Array.from($('mt-source').tBodies[0].rows, tr => {
    const fields = Array.from(tr.cells, cell => cell.textContent.trim());
    const [label, food, foodUE, flash, elephant, other, flashUE] = fields;
    const [, yy, mm, estimate] = label.match(/^(\d{2})M(\d+)(E?)$/);
    const month = '20' + yy + '-' + mm.padStart(2, '0');
    const volume = raw => raw !== '' && Number.isFinite(+raw) ? +raw : null;
    return {tr, month, label, forecast: Boolean(estimate), food: volume(food), flash: volume(flash),
      elephant: volume(elephant), other: volume(other), foodUE, flashUE};
  });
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
  const citation = source.dataset.source + ' · ' + source.dataset.published;
  const latestEstimate = rows.filter(r => !r.forecast).at(-1)?.month;
  for (const row of rows) {
    if (row.forecast) row.tr.classList.add('mt-forecast');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = row.label;
    button.dataset.mtMonth = row.month;
    button.title = '查看 ' + row.label + ' 与上月对比';
    row.tr.cells[0].replaceChildren(button);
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
    const points = selectedRows().map(r => {
      const period = r.month + (r.forecast ? 'E' : '');
      const values = mix ? [{name:'小象超市',value:r.elephant}, {name:'其他闪购',value:r.other}] :
        [{name:channels[state.series],value:r[state.series]}];
      return {period, values};
    });
    SiteCharts.drawPaired($('mt-chart'), points, {
      name: channels[state.series] + '日均单量', unit:'万单', mode:'value', precision:0,
      source:citation, basis:'专家访谈测算，E 为预测', trimEmpty:false,
      valueStyle: mix ? 'line' : 'bar', legend: 'series', layout: 'spacious'
    });
    // Keep forecasts distinguishable even when the axis has to drop labels on narrow screens.
    $('mt-chart').classList.toggle('mt-has-forecast', state.scope === 'all');
    $('mt-chart').classList.toggle('mt-mix', mix);
  }
  function sync() {
    SiteUI.save({mtMonth:state.month,mtScope:state.scope,mtSeries:state.series});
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
    来源:citation,原文:document.querySelector('.mt-controls a').href
  })),'美团外卖与闪购_2026_'+(state.scope==='all'?'含预测':'专家测算')+'.csv');
  setMonths();renderReading();chart();
})();
