(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const card = el('le-construction');
  if (!card) return;
  const focusCard = () => card.focus();
  el('le-jump').addEventListener('click', focusCard);
  if (new URLSearchParams(location.search).get('section') === 'le') {
    const supply = card.closest('.hd-view');
    if (supply.hidden) {
      const ready = new MutationObserver(() => {
        if (supply.hidden) return;
        ready.disconnect();
        requestAnimationFrame(focusCard);
      });
      ready.observe(supply, { attributes: true, attributeFilter: ['hidden'] });
    } else requestAnimationFrame(focusCard);
  }
  const metric = el('le-metric');
  const range = el('le-range');
  const format = number => number.toLocaleString('zh-CN');
  const growth = number => number == null ? '—' : number.toFixed(1) + '%';
  const index = quarter => Number(quarter.slice(0, 2)) * 4 + Number(quarter.slice(-1)) - 1;

  function addRow(target, values, record) {
    const row = target.insertRow();
    values.forEach(value => { row.insertCell().textContent = value; });
    const link = document.createElement('a');
    link.href = record.url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = record.basis || '原文';
    row.insertCell().append(link);
  }

  async function load() {
    const response = await fetch('data/hotel-le-quarterly.json');
    if (!response.ok) throw new Error('季度数据读取失败');
    const { rows, supplement } = await response.json();
    const latest = rows.at(-1);
    el('le-latest').textContent = latest.quarter + ' · ' + format(latest.rooms) + ' 间 · 同比 ' + growth(latest.yoyPct);
    el('le-source').href = latest.url;
    el('le-source').hidden = false;
    for (const row of [...rows].reverse()) {
      addRow(el('le-rows'), [row.quarter, format(row.rooms), growth(row.yoyPct)], row);
    }
    for (const row of supplement) {
      addRow(el('le-extra'), [row.period, format(row.rooms), row.basis], {url:row.url, basis:'原文'});
    }

    function render() {
      const first = range.value === 'all' ? index(rows[0].quarter) : index(latest.quarter) - 11;
      const points = rows.filter(row => index(row.quarter) >= first).map(row => ({
        period: row.quarter, x: index(row.quarter), value: row.rooms, change: row.yoyPct
      }));
      SiteCharts.drawPaired(el('le-chart'), points, {
        mode: { combo: 'combo', rooms: 'value', yoyPct: 'change' }[metric.value], name:'在建客房',
        unit:'间', changeUnit:'%', changeLabel:'同比增速', gap:1.1, precision:0, changePrecision:1
      });
    }
    metric.addEventListener('change', render);
    range.addEventListener('change', render);
    render();

    el('le-export').disabled = false;
    el('le-export').onclick = () => {
      const csv = [['统计期间','在建客房（间）','同比（%）','记录类型','出处或口径','来源链接'],
        ...rows.map(r => [r.quarter,r.rooms,r.yoyPct,'季度主序列',r.basis,r.url]),
        ...supplement.map(r => [r.period,r.rooms,null,'早期补充披露',r.basis,r.url])];
      const text = csv.map(row => row.map(v => '"' + String(v ?? '').replaceAll('"','""') + '"').join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob(['\uFEFF',text], {type:'text/csv;charset=utf-8'}));
      const a = document.createElement('a');
      a.href = url; a.download = '中国酒店在建客房_LE.csv'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
  }
  load().catch(() => { el('le-latest').textContent = '季度数据加载失败，请刷新重试'; });
})();
