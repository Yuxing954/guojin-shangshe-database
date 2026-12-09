'use strict';

const table = document.querySelector('.pe-sheet table');
const sector = document.querySelector('#pe-sector');
const query = document.querySelector('#pe-query');
const order = document.querySelector('#pe-order');
const status = document.querySelector('#pe-status');
const download = document.querySelector('#pe-export');
const number = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const colors = ['#edf5fa','#dfedf6','#c9e1f0','#aad1e9','#82b9db','#5b9ec9','#397eab','#2d709c','#225b88'];
let snapshot;
let visible = [];

function cell(row, value, className, heading = false) {
  const node = document.createElement(heading ? 'th' : 'td');
  node.className = className;
  node.textContent = value;
  row.append(node);
  return node;
}

function render() {
  const term = query.value.trim().toLowerCase();
  const column = Number(order.value);
  visible = [];
  table.querySelectorAll('tbody').forEach(group => group.remove());
  for (const current of Array.from(sector.options).slice(1).map(option => option.value)) {
    if (sector.value && sector.value !== current) continue;
    const rows = snapshot.rows.filter(row => row.sector === current &&
      (row.name.toLowerCase().includes(term) || row.code.toLowerCase().includes(term)));
    rows.sort((a,b) => (a.pe[column] ?? Infinity) - (b.pe[column] ?? Infinity) || a.code.localeCompare(b.code));
    if (!rows.length) continue;
    visible.push(...rows);
    const body = table.createTBody();
    const group = body.insertRow();
    group.className = 'pe-group';
    const label = cell(group, current, '', true);
    label.colSpan = 5;
    label.scope = 'rowgroup';
    for (const item of rows) {
      const row = body.insertRow();
      const name = cell(row, item.name, '', true);
      name.scope = 'row';
      const code = document.createElement('span');
      code.className = 'pe-inline-code';
      code.textContent = item.code;
      name.append(code);
      cell(row, item.code, 'pe-code');
      item.pe.forEach(value => {
        const node = cell(row, value === null ? '—' : number.format(value), 'pe-value');
        if (value === null) return;
        const level = Math.max(0, Math.min(colors.length - 1, Math.floor(value / 5)));
        node.style.backgroundColor = colors[level];
        if (level >= 6) node.style.color = '#fff';
      });
    }
  }

  status.textContent = visible.length ? visible.length + ' 家公司' : '没有匹配的公司';
  download.disabled = !visible.length;
  table.parentElement.hidden = !visible.length;
}

download.addEventListener('click', () => {
  const lines = [['估值日','行业','公司','证券代码',...snapshot.years.map(year => year + 'E')],
    ...visible.map(row => [snapshot.date,row.sector,row.name,row.code,...row.pe])];
  const csv = lines.map(line => line.map(value => '"' + String(value ?? '').replaceAll('"','""') + '"').join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], {type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = '商社预测PE_' + snapshot.date + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

async function load() {
  status.textContent = '正在读取数据…';
  try {
    const response = await fetch('data/products/forecast-pe/2026-12-08.json');
    if (!response.ok) throw new Error('读取失败');
    snapshot = await response.json();
    document.querySelector('#pe-date').textContent = snapshot.date + ' 收盘 · ' + snapshot.rows.length + ' 家年度策略覆盖及茶饮样本';
    for (const name of new Set(snapshot.rows.map(row => row.sector))) sector.add(new Option(name,name));
    sector.addEventListener('change', render);
    query.addEventListener('input', render);
    order.addEventListener('change', render);
    render();
  } catch {
    status.textContent = '预测 PE 数据读取失败。';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = '重试';
    retry.addEventListener('click', load, {once:true});
    status.append(retry);
  }
}

load();
