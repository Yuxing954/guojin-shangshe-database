/* Opening reports use their own published units and population, separate from weekly operations. */
(() => {
  'use strict';
  const root = document.getElementById('opening-chart');
  if (!root) return;
  const landing = new URLSearchParams(location.search).get('section') === 'opening';
  const months = ['2026-08','2026-09','2026-10'];
  const periods = ['8月','9月','10月'];
  const tiers = ['经济型','中档型','高档型','豪华型'];
  const levels = ['一线','新一线','二线','三线','四线及以下'];
  const supply = ['新开','连锁新开','新开连锁率','新开同比','新开环比','连锁新开同比','连锁新开环比'];
  const dims = ['酒店档次','城市线级','全国概览','城市样本','城市月榜','市场经营'];
  const titles = {'新开':'新开酒店数','连锁新开':'连锁新开酒店数','新开连锁率':'新开酒店连锁率','新开同比':'新开酒店数同比','新开环比':'新开酒店数环比','连锁新开同比':'连锁新开酒店数同比','连锁新开环比':'连锁新开酒店数环比','OCC同比':'入住率（OCC）同比','ADR环比':'平均房价（ADR）环比','OCC环比':'入住率（OCC）环比','ADR同比':'平均房价（ADR）同比'};
  const area = root.querySelector('.hoc-plots'), select = root.querySelector('select');
  const dimButtons = root.querySelector('.hoc-dims');
  const note = root.querySelector('.hoc-note'), title = root.querySelector('.hoc-title');
  const el = (tag, cl, txt) => {const n=document.createElement(tag); if(cl)n.className=cl; if(txt!=null)n.textContent=txt;return n;};
  const data = new Map();
  const key = (...parts) => JSON.stringify(parts);
  const get = (cat,obj,met,month) => data.get(key(cat,obj,met,month));
  let dim=dims[0];
  function readSeries(cat, obj, met, label=obj) {
    const rows=months.map(m => get(cat,obj,met,m));
    return {cat,obj,label,values:rows.map(r=>r?.value ?? null),unit:rows.find(r=>r?.unit)?.unit || '', rows};
  }
  function continuous(cats,met) {
    const out=[];
    for(const cat of cats) {
      const names=new Set([...data.values()].filter(r=>r.cat===cat && r.metric===met).map(r=>r.obj));
      for(const obj of names) {
        const s=readSeries(cat,obj,met);
        if(s.values.every(v=>v!==null))out.push(s);
      }
    }
    return out;
  }
  function series(met) {
    switch(dim) {
      case '酒店档次': return tiers.map(n=>readSeries('档次供给',n,met));
      case '城市线级': return levels.map(n=>readSeries('线级供给',n,met));
      case '城市样本': return continuous(['城市榜'],met);
      case '市场经营': return continuous(['档次经营','线级经营'],met);
      default: return ['分项加总','全国新开'].map((c,i)=>readSeries(c,'全国',met,i?'报告全国概览':'当月分项合计')).filter(s=>s.values.some(v=>v!==null));
    }
  }
  const desc = {
    '酒店档次':'各档次共用同一刻度。连锁率及同环比采用报告图示值。',
    '城市线级':'各线级共用同一刻度。连锁率及同环比采用报告图示值。',
    '全国概览':'分项合计按当月档次加总。全国概览来自10月报告，9月环比来自9月正文；两组家数口径不同，分开比较。',
    '城市样本':'展示三个月均披露新开家数的城市。各月完整TOP20及累计供给排名见下方逐月明细。',
    '市场经营':'仅列简报连续三个月披露的经营比较值；ADR、OCC 同比与环比均为简报图示百分比，独立于周数据折算的月度经营指标。'
  };
  function render() {
    const met=select.value;
    if(dim==='城市月榜') {
      const month=months[periods.indexOf(met)];
      const names=[...data.values()].filter(r=>r.cat==='城市榜'&&r.metric==='图示顺序')
        .map(r=>r.obj).filter((n,i,ns)=>ns.indexOf(n)===i && get('城市榜',n,'图示顺序',month))
        .sort((a,b)=>get('城市榜',a,'图示顺序',month).value-get('城市榜',b,'图示顺序',month).value);
      const count=n=>get('城市榜',n,'新开',month)?.value??null;
      const max=Math.max(...names.map(n=>count(n)??0));
      title.textContent=met+'新开酒店供给 TOP20';root.querySelector('.hoc-unit').textContent='单位：家';
      note.textContent=(met==='8月'?'累计供给排名取自原图；9个城市未标家数，上海柱标49家与排列顺序不一致。':(parseInt(met)-1)+'月累计供给排名取自原图。')+' 城市按当月榜单原图顺序排列。';
      area.replaceChildren();const chart=el('div','hoc-ranking');
      for(const n of names){
        const v=count(n),rank=get('城市榜',n,'存量排名',month)?.value;
        const line=el('div','hoc-rank-row'),track=el('span','hoc-track');track.setAttribute('aria-hidden','true');
        if(v!==null){const bar=el('i','hoc-bar hoc-m'+periods.indexOf(met));bar.style.left='0';bar.style.width=(100*v/max)+'%';track.append(bar);}
        line.append(el('span','',get('城市榜',n,'图示顺序',month).value+'. '+n),track,el('span','hoc-value',v===null?'—':v+'家'),el('span','hoc-yoy','存量第'+rank));chart.append(line);
      }
      area.append(chart);return;
    }
    const groups=series(met);
    const showYoy=(met==='新开'||met==='连锁新开') && groups.some(g=>months.some(m=>get(g.cat,g.obj,met+'同比',m)?.value!=null));
    const yoyValue=(g,i)=>get(g.cat,g.obj,met+'同比',months[i])?.value ?? null;
    const all=groups.flatMap(g=>g.values).filter(v=>v!==null);
    const lo=Math.min(0,...all),hi=Math.max(0,...all),span=hi-lo||1;
    const zero=-100*lo/span;
    const fmt=(v,u)=>v==null?'—':(v>0 && /同比|环比/.test(met)?'+':'')+v.toLocaleString('zh-CN')+(u==='%'?'%':'');
    title.textContent=titles[met]||met;
    const unit=groups[0]?.unit||'';
    root.querySelector('.hoc-unit').textContent=showYoy?'家数（家） / 同比增速（%）':unit==='家'?'单位：家':'单位：%';
    note.textContent=desc[dim]+(groups.some(s=>s.values.includes(null)||(showYoy&&months.some((_,i)=>yoyValue(s,i)===null)))?'　— 表示原图未披露或数值不可辨。':'');
    if(dim==='市场经营' && met==='OCC环比') note.textContent+=' 9月豪华型为−22%，中档型为−18%；原文所称“中档降幅最深”与图示不符，此处取图示。';
    if((dim==='酒店档次'||dim==='城市线级')&&met==='新开连锁率')note.textContent+=' 图示连锁率与按门店家数相除的结果并不一致，报告未说明分母。';
    if(dim==='全国概览' && (met==='新开'||met==='连锁新开')) note.textContent+=' 10月全国概览为1,442家（连锁281家），当月分项合计为1,403家（连锁268家）。';
    area.replaceChildren();
    for(const g of groups) {
      const fig=el('figure','hoc-figure');
      fig.append(el('figcaption','',g.label));
      if(dim==='市场经营')fig.firstElementChild?.setAttribute('data-group',g.cat==='档次经营'?'档次':'城市线级');
      g.values.forEach((v,i)=>{
        const line=el('div',showYoy?'hoc-row hoc-count-row':'hoc-row'), track=el('span','hoc-track');
        track.setAttribute('aria-hidden','true');track.style.setProperty('--zero',zero+'%');
        if(v!==null) {
          const bar=el('i','hoc-bar hoc-m'+i);
          bar.style.left=(v<0?(v-lo)*100/span:zero)+'%';bar.style.width=Math.abs(v)*100/span+'%';track.append(bar);
        }
        line.append(el('span','hoc-month',periods[i]),track,el('span','hoc-value',fmt(v,g.unit)));
        if(showYoy){
          const yoy=yoyValue(g,i);
          line.append(el('span','hoc-yoy','同比 '+(yoy===null?'—':(yoy>0?'+':'')+yoy+'%')));
        }
        fig.append(line);
      });
      area.append(fig);
    }
  }
  function activate(d) {
    const old=select.value;dim=d;
    dimButtons.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===d)));
    const opts=d==='城市月榜'?periods:d==='市场经营'?['ADR同比','ADR环比','OCC同比','OCC环比']:d==='城市样本'?['新开']:d==='全国概览'?supply.filter(m=>m!=='新开连锁率'):supply;
    select.replaceChildren(...opts.map(m=>new Option(titles[m]||m,m)));
    select.value=opts.includes(old)?old:d==='城市月榜'?opts[opts.length-1]:opts[0];render();
  }
  async function init() {
    try {
      const response=await fetch('data/hotel-opening-reports.csv?v=20261208report2');
      if(!response.ok)throw Error(response.status);
      for(const r of HotelMetrics.csv(await response.text())) {
        if(!months.includes(r['月份']))continue;
        data.set(key(r['类别'],r['对象'],r['指标'],r['月份']),{cat:r['类别'],obj:r['对象'],metric:r['指标'],value:HotelMetrics.num(r['值']),unit:r['单位']});
      }
      if(!data.has(key('档次供给','经济型','新开',months[0])))throw Error('缺少分项数据');
      for(const d of dims) {const b=el('button','',d);b.type='button';b.onclick=()=>activate(d);dimButtons.append(b);}
      select.onchange=render;activate(dim);
      root.querySelector('.hoc-controls').hidden=false;
    } catch { note.textContent='图表暂时无法读取，可查看下方逐月明细或下载 CSV。'; }
  }
  init();
  if(landing) {
    const panel=root.closest('#hotel-opening-reports');
    const ready=() => {
      if(!panel.getClientRects().length)return false;
      requestAnimationFrame(()=>requestAnimationFrame(()=>panel.scrollIntoView({block:'start'})));
      return true;
    };
    if(!ready()){const mo=new MutationObserver(()=>{if(ready())mo.disconnect();});for(const id of ['dashboard','view-monthly'])mo.observe(document.getElementById(id),{attributes:true});}
  }
})();
