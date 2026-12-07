/* Linked month cursor, data readout and curve legend for the hotel comparison. */
(() => {
  'use strict';
  const panels = new WeakMap();
  const svgNS = 'http://www.w3.org/2000/svg';
  const finite = Number.isFinite;
  const formats = [0, 1, 2].map(digits =>
    new Intl.NumberFormat('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
  const unitFormat = (value, unit) => {
    if (!finite(value)) return '—';
    const digits = ['家', '间'].includes(unit) ? 0 : unit === '%' ? 1 : 2;
    return formats[digits].format(value) + (unit || '');
  };
  const signed = (value, unit) =>
    finite(value) ? (value > 0 ? '+' : '') + formats[1].format(value) + unit : '—';
  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function axisLabel(column) {
    return column.axis === 'left' ? '左轴' : column.axis === 'right' ? '右轴' : '';
  }
  function sourceNote(column) {
    if (column.source) return column.source;
    if (column.field === 'investment') return '全国住宿和餐饮业，年初至当月累计';
    if (column.field === 'rooms') return column.key === 'rooms:0' ? '月末客房存量' : '月内最后一份周报';
    if (column.field === 'demand') return '供给与入住率估算的已售间夜';
    return '';
  }
  function swatch(column) {
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '26'); svg.setAttribute('height', '10');
    svg.setAttribute('aria-hidden', 'true');
    const line = document.createElementNS(svgNS, 'line');
    for (const [attr, value] of Object.entries({
      x1: 0, x2: 26, y1: 5, y2: 5, stroke: column.color, 'stroke-width': 2.5,
      'stroke-dasharray': column.dash || 'none'
    })) line.setAttribute(attr, value);
    svg.append(line);
    const marker=document.createElementNS(svgNS,'path');
    marker.setAttribute('d',SiteCharts.markerPath(column.shape,13,5,3.1));
    marker.setAttribute('fill','white');
    marker.setAttribute('stroke',column.color);
    marker.setAttribute('stroke-width','1.6');
    marker.setAttribute('data-point-shape',column.shape);
    svg.append(marker);
    return svg;
  }
  function monthGeometry(svg, months) {
    if (!svg || !months.length) return [];
    if (svg.dataset.monthXs) {
      const xs = JSON.parse(svg.dataset.monthXs);
      if (xs.length === months.length && xs.every(finite)) return xs;
    }
    const ticks = svg.querySelectorAll('.site-period-tick');
    if (!ticks.length) return [];
    const left = Number(ticks[0].getAttribute('x'));
    const right = Number(ticks[ticks.length - 1].getAttribute('x'));
    const dates = months.map(m => Date.parse(m + '-01'));
    const span = dates[dates.length - 1] - dates[0];
    return dates.map(x => span ? left + (right - left) * (x - dates[0]) / span : left);
  }

  class Readout {
    constructor({ chart, legend, host }) {
      this.chart = chart; this.legend = legend; this.host = host;
      this.lockedKey = null; this.hoverKey = null; this.chosenMonth = null;
      this.buttons = new Map();
      this.host.classList.add('hm-readout');
      this.legend.classList.add('hm-curve-legend');
      const header = element('div', undefined, 'hm-read-head');
      const label = element('label', '按月核对');
      this.select = element('select');
      this.select.id = 'hm-read-month';
      label.htmlFor = this.select.id;
      this.status = element('span', undefined, 'hm-read-status');
      this.status.setAttribute('role', 'status');
      header.append(label, this.select, this.status);
      this.frame = element('div', undefined, 'hm-read-scroll site-table-scroll');
      this.frame.tabIndex = 0;
      this.frame.setAttribute('role', 'region');
      this.frame.setAttribute('aria-label', '所选月份的曲线数据');
      const table = element('table', undefined, 'hd-table board-table');
      const head = table.createTHead().insertRow();
      for (const title of ['曲线', '当期', '上年同期', '同比增速', '说明']) {
        const th = element('th', title); th.scope = 'col'; head.append(th);
      }
      this.body = table.createTBody(); this.body.id = 'hm-read-rows';
      this.frame.append(table); this.host.replaceChildren(header, this.frame);
      this.select.addEventListener('change', () => this.choose(this.select.value));

      const buttonAt = target => target.closest('button[data-key]');
      legend.addEventListener('pointerover', event => {
        if (event.pointerType === 'mouse') this.hover(buttonAt(event.target)?.dataset.key || null);
      });
      legend.addEventListener('pointerleave', () => this.hover(null));
      legend.addEventListener('focusin', event => {
        const button = buttonAt(event.target);
        if (button?.matches(':focus-visible')) this.hover(button.dataset.key);
      });
      legend.addEventListener('focusout', () => this.hover(null));
      legend.addEventListener('click', event => {
        const button = buttonAt(event.target);
        if (!button) return;
        this.lockedKey = this.lockedKey === button.dataset.key ? null : button.dataset.key;
        this.hoverKey = null; this.highlight();
      });
      legend.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          this.lockedKey = null; this.hover(null);
          this.highlight();
        }
      });
      this.chart.addEventListener('click', event => {
        const svg = event.target.closest('svg.site-paired-chart');
        const matrix = svg?.getScreenCTM();
        if (!matrix) return;
        const point = svg.createSVGPoint(); point.x = event.clientX; point.y = event.clientY;
        const x = point.matrixTransform(matrix.inverse()).x;
        const xs = monthGeometry(svg, this.months);
        if (xs.length) {
          const index = xs.reduce((best, pos, i) => Math.abs(pos-x) < Math.abs(xs[best]-x) ? i : best, 0);
          this.choose(this.months[index]);
        }
      });
      // SiteCharts independently replaces its SVG on width changes.
      new MutationObserver(() => { this.marker(); this.highlight(); })
        .observe(this.chart, { childList: true });
    }

    render({ columns, months }) {
      this.columns = columns; this.months = months;
      const keys = new Set(columns.map(c => c.key));
      if (!keys.has(this.lockedKey)) this.lockedKey = null;
      this.hoverKey = null;
      const focusedKey = this.legend.contains(document.activeElement) ? document.activeElement.dataset.key : null;
      this.buttons.clear();
      const buttons = columns.map(c => {
        const b = element('button'); b.type = 'button'; b.dataset.key = c.key;
        b.append(swatch(c), document.createTextNode(c.legendName||c.name));
        b.setAttribute('aria-label',c.name+(c.axis?' · '+axisLabel(c):''));
        const axis = axisLabel(c);
        if (axis) b.append(element('small', axis));
        this.buttons.set(c.key, b);
        return b;
      });
      this.legend.replaceChildren(...buttons);
      this.buttons.get(focusedKey)?.focus({ preventScroll: true });
      this.legend.hidden = !buttons.length;
      if (!months.includes(this.chosenMonth)) this.chosenMonth = null;
      this.lastCommon = columns.length ? months.findLastIndex((_, i) => columns.every(c => finite(c.values[i]))) : -1;
      this.lastValid = months.findLastIndex((_, i) => columns.some(c => finite(c.values[i])));
      const index = this.lastCommon >= 0 ? this.lastCommon : this.lastValid;
      this.month = this.chosenMonth || months[index] || (columns.length ? months.at(-1) : '') || '';
      this.select.replaceChildren(...months.map(m => new Option(m, m)));
      this.select.value = this.month; this.select.disabled = !columns.length || !months.length;
      this.paint(); this.highlight();
    }

    choose(month) {
      if (!this.months.includes(month)) return;
      this.chosenMonth = month; this.month = month;
      this.select.value = month; this.paint();
    }

    paint() {
      const index = this.months.indexOf(this.month);
      let status = '';
      if (!this.columns.length) status = '尚未选择曲线';
      else if (this.lastValid < 0) status = '所选区间暂无有效同比';
      else if (!this.chosenMonth) status = this.lastCommon >= 0 ? '最近共同有效月份' : '最近有数据月份 · 所选曲线无共同有效月份';
      this.status.textContent = status;
      this.frame.hidden = !this.columns.length || index < 0;
      const rows = this.frame.hidden ? [] : this.columns.map(c => {
        const row = element('tr'); row.dataset.key = c.key;
        const th = element('th', c.name); th.scope = 'row';
        if (axisLabel(c)) th.append(element('small', axisLabel(c), 'hm-axis-label'));
        const current = c.current[index], prior = c.prior[index], growth = c.values[index];
        const unit = c.unit;
        const info = [];
        const source = sourceNote(c); if (source) info.push(source);
        if (!finite(growth)) info.push(c.reason?.[index] || (prior === 0 ? '上年基数为零' : !finite(current) ? '当期缺失' : '缺少同比基期'));
        if (c.field === 'investment' && !finite(current) && finite(growth)) info.push('累计金额未取得');
        if (c.field === 'occ' && finite(c.occPoints?.[index])) info.push('入住率周同比变动均值 '+signed(c.occPoints[index], 'pct'));
        row.append(th, element('td', unitFormat(current, unit)), element('td', unitFormat(prior, unit)),
          element('td', signed(growth, '%')), element('td', info.join(' · ')));
        return row;
      });
      this.body.replaceChildren(...rows);
      this.marker();
    }

    marker() {
      const svg = this.chart.querySelector('svg.site-paired-chart');
      if (!svg) return;
      const xs = monthGeometry(svg, this.months);
      const x = xs[this.months.indexOf(this.month)];
      let line = svg.querySelector('[data-hm-month-marker]');
      if (!finite(x)) { line?.remove(); return; }
      if (!line) {
        line = document.createElementNS(svgNS, 'line');
        line.setAttribute('data-hm-month-marker', ''); line.setAttribute('aria-hidden', 'true');
        svg.prepend(line);
      }
      const grid = svg.querySelectorAll('line.site-grid');
      line.setAttribute('x1',x); line.setAttribute('x2',x);
      const ys = Array.from(grid, g => Number(g.getAttribute('y1')));
      line.setAttribute('y1',ys.length ? Math.min(...ys) : 42);
      line.setAttribute('y2',ys.length ? Math.max(...ys) : svg.viewBox.baseVal.height - 48);
    }

    hover(key) {
      if (this.hoverKey === key) return;
      this.hoverKey = key; this.highlight();
    }

    highlight() {
      const active = this.lockedKey || this.hoverKey;
      const index = active ? this.columns.findIndex(c => c.key === active) : -1;
      for (const [key, button] of this.buttons) button.setAttribute('aria-pressed', String(key === this.lockedKey));
      this.chart.querySelectorAll('.site-change-line').forEach((line, i) => {
        const muted = index >= 0 && i !== index;
        line.classList.toggle('hm-muted', muted);
        if (line.previousElementSibling?.classList.contains('site-line-halo')) {
          line.previousElementSibling.classList.toggle('hm-muted', muted);
        }
      });
      this.chart.querySelectorAll('[data-chart-point]').forEach(point => {
        point.classList.toggle('hm-muted', index >= 0 && Number(point.dataset.chartPoint) !== index);
      });
    }
  }
  window.HotelMonthReadout = {
    render(options) {
      let view = panels.get(options.host);
      if (!view) { view = new Readout(options); panels.set(options.host, view); }
      view.render(options);
    }
  };
})();
