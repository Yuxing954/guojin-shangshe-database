(() => {
  'use strict';
  const $=id=>document.getElementById(id),{esc:e,downloadCsv}=SiteData;
  const finite=Number.isFinite, fmt=(v,d=2)=>finite(v)?v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
  const percent=(v,unit='%',digits=2)=>finite(v)?`<span class="${v>0?'rises':v<0?'falls':''}">${v>0?'+':''}${fmt(v,digits)}${unit}</span>`:'—';
  const opt=(node,list,all)=>node.replaceChildren(...[...new Set([all,...list].filter(Boolean))].map(x=>new Option(x,x===all?'':x)));
  const day=RefreshModel.local();
  $('today').textContent=new Intl.DateTimeFormat('zh-CN',{dateStyle:'full',timeZone:'Asia/Shanghai'}).format(new Date());
  const get=async url=>{
    const r=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(18000)});
    if(!r.ok)throw Error(url);
    return r.json();
  };
  function load(id,fn){
    fn().catch(()=>{
      const host=$(id),retry=document.createElement('button');
      host.hidden=false;retry.textContent='重试';retry.onclick=()=>{retry.disabled=true;load(id,fn);};
      host.replaceChildren('读取失败 · ',retry);
    });
  }
  const params=new URLSearchParams(location.search);
  const spark=list=>{
    const v=list.map(x=>x[1]).filter(finite);
    if(v.length<2)return '';
    const min=Math.min(...v),range=Math.max(...v)-min;
    const path=list.map(([,n],i)=>finite(n)?`${finite(list[i-1]?.[1])?'L':'M'}${2+i*92/(list.length-1)} ${range?28-24*(n-min)/range:16}`:'').join(' ');
    return `<svg viewBox="0 0 96 32" aria-hidden="true" class="mini"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>`;
  };
  let data,companies,items,card,edition;
  const labels=x=>x.replace(/^20(\d\d)-(\d\d)$/,(_,y,m)=>y+'M'+Number(m)).replace(/^20(\d\d)([QW])/,'$1$2');
  function choose(index=0){
    const group=$('industry').value,rows=data.groups[group];
    if(!rows[index]?.values.length)index=rows.findIndex(r=>r.values.length);
    card=rows[index];
    $('open-board').href=card.href;
    $('pulse-list').innerHTML=rows.map((r,i)=>{
      const body=`<strong>${e(r.name)}</strong><time>${e(labels(r.asOf))}</time>${spark(r.values)||'<span></span>'}`;
      if(r.text)return `<a href="${e(r.href)}">${body}<b>${e(r.text)} ›</b></a>`;
      return `<button data-i="${i}" aria-pressed="${i===index}">${body}<b>${fmt(r.values.at(-1)[1],r.unit==='艘次'?0:2)} <small>${e(r.unit)}</small></b><span>${percent(r.change,r.pp?' pct':'%',1)}</span></button>`;
    }).join('');
    SiteUI.save({group,series:index,window:$('window').value});
    plot();
  }
  function plot(){
    const c=card;
    if(!c)return;
    const rows=c.values.slice(-Number($('window').value)),v=rows.map(x=>x[1]).filter(finite);
    const min=Math.min(...v),max=Math.max(...v),pad=(max-min)*.12||1;
    const w=Math.max(260,$('pulse-chart').clientWidth),h=156;
    const pts=rows.map(([date,n],i)=>({x:46+(w-62)*i/Math.max(1,rows.length-1),y:finite(n)?12+111*(max+pad-n)/(max-min+2*pad):null,
      text:`${date}  ${c.name}\n${n??'—'} ${c.unit}\n${c.source}`}));
    $('plot-title').textContent=c.name+' · '+c.unit;
    $('plot-source').innerHTML=`<span>${e(c.source)} · ${e(rows[0][0])} – ${e(rows.at(-1)[0])}</span><a href="${e(c.href)}">查看明细 ›</a>`;
    const ticks=[0,.5,1].map(f=>`<path d="M46 ${12+111*f}H${w-10}" stroke="var(--site-line)"/><text x="40" y="${16+111*f}" text-anchor="end">${fmt(max+pad-(max-min+2*pad)*f,Math.abs(max)>100?0:1)}</text>`).join('');
    const path=pts.map(({x,y},i)=>y==null?'':(pts[i-1]?.y!=null?'L':'M')+x+' '+y).join(' ');
    const dots=pts.map(({x,y},i)=>(finite(y)?`<circle cx="${x}" cy="${y}" r="${i===pts.length-1?4:2.1}" fill="currentColor"/>`:'')+
      (i===0||i===pts.length-1||w>350&&i===Math.floor(pts.length/2)?`<text x="${x}" y="146" text-anchor="${i===0?'start':i===pts.length-1?'end':'middle'}">${e(labels(rows[i][0]))}</text>`:'')).join('');
    const host=$('pulse-chart');
    host.innerHTML=`<svg class="site-paired-chart" role="img" aria-label="${e(c.name)}历史趋势" viewBox="0 0 ${w} ${h}">${ticks}<path d="${path}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>${dots}</svg>`;
    SiteCharts.attach(host,pts,{source:c.source,series:{name:c.name,unit:c.unit,rows}});
  }
  function industry(){
    opt($('industry'),Object.keys(data.groups));
    if(Object.hasOwn(data.groups,params.get('group')))$('industry').value=params.get('group');
    if(params.get('window')==='24')$('window').value='24';
    $('industry').onchange=()=>choose();
    $('window').onchange=()=>{SiteUI.save({window:$('window').value});plot();};
    $('pulse-list').onclick=event=>{
      const b=event.target.closest('button');
      if(b){choose(+b.dataset.i);$('pulse-list').querySelector('[aria-pressed=true]').focus({preventScroll:true});}
    };
    const n=Number(params.get('series'));
    choose(data.groups[$('industry').value][n]?.values?.length?n:0);
    let width;
    new ResizeObserver(([r])=>{if(width!==r.contentRect.width){width=r.contentRect.width;plot();}}).observe($('pulse-chart'));
  }
  const marketOf=c=>QuotesModel.markets[QuotesModel.market(c.code)].label;
  const cash=c=>QuotesModel.markets[QuotesModel.market(c.code)].currency;
  const benchmarks=['000001.SH','399006.SZ','000688.SH','HSI.HI'];
  function market(){
    $('benchmarks').innerHTML=benchmarks.map(code=>{
      const q=quotes[code];
      return `<a href="quotes.html?symbol=${code}"><span>${e(q?.name||({'000688.SH':'科创50'})[code]||code)}</span><b>${fmt(q?.price)}</b>${percent(q?.percent)}<time>${e(q?.asOf||'暂无报价')}</time></a>`;
    }).join('');
    const rows=companies.filter(c=>marketOf(c)==='A股'&&finite(c.move)),date=rows.map(c=>c.day).sort().at(-1);
    const ordered=rows.filter(c=>c.day===date).sort((a,b)=>b.move-a.move);
    const moves=new Map();
    for(const r of ordered){
      if(!moves.has(r.sector))moves.set(r.sector,[]);
      moves.get(r.sector).push(r.move);
    }
    $('sector-changes').innerHTML=Array.from(moves).filter(([,values])=>values.length>=2).map(([name,values])=>
      '<a href="company-history.html?mode=market&sector='+encodeURIComponent(name)+'">'+e(name)+' <small>'+values.length+'家</small> '+percent(values.reduce((sum,v)=>sum+v,0)/values.length)+'</a>').join('');
    $('movers').innerHTML=`<span>A 股样本 · ${e(date)} 收盘</span>`+[ordered.find(c=>c.move>0),ordered.reverse().find(c=>c.move<0)].filter(Boolean).map(c=>`<a href="company-history.html?mode=market&code=${c.code}">${e(c.name)} ${percent(c.move)}</a>`).join('');
    $('sector-pe').innerHTML=data.sectors.map(x=>`<a href="company-history.html?mode=market&sector=${encodeURIComponent(x.name)}"><b>${e(x.name)}</b>${spark(x.trend)}<span>${fmt(x.pe)} 倍 · ${fmt(x.rank,1)}% 分位</span><small>${x.day} · ${x.count} 家 · ${x.n} 日</small></a>`).join('')+
      '<p>东方财富 · A 股样本正 PE TTM 每日中位数，至少 2 家，按各股近 756 个交易日内有效样本计算历史分位，样本随日变化。</p>';
  }
  const quotes={};
  async function update(){
    const btn=$('update-quotes');
    btn.disabled=true;
    $('quote-note').textContent='读取腾讯行情…';
    try{
      const list=await QuotesModel.request(benchmarks.concat(companies.filter(c=>marketOf(c)!=='A股'&&c.name!=='SHEIN').map(c=>c.code)));
      for(const [code,q] of Object.entries(list)){
        if(!quotes[code]||!quotes[code].asOf||quotes[code].asOf<q.asOf)quotes[code]=q;
        const c=companies.find(x=>x.code===code);
        if(c&&(!c.day||c.day<q.asOf))Object.assign(c,{day:q.asOf,price:q.price,move:q.percent});
      }
      if(!benchmarks.every(k=>list[k]))throw Error();
      $('quote-note').textContent='腾讯财经 · 来源时点';
    }catch{$('quote-note').textContent='报价连接不完整 · 保留可用快照';}
    finally{btn.disabled=false;market();watch();}
  }


  const selected=new Set(),key='gj:focus',stars=new Set();
  let sort='pe',desc=false,filtered=[];
  const pressed=id=>$(id).getAttribute('aria-pressed')==='true';
  const fields=[
    ['name','公司'],['price','股价'],['move','涨跌幅'],['pe','PE TTM'],['profit26','26E 归母净利'],['profit27','27E 归母净利'],
    ['growth27','27E 增速'],['pe26','26E PE'],['pe27','27E PE'],['pe28','28E PE'],['payout26','26E 分红率'],['yield26','26E 股息率'],['day','行情时点'],['sector','行业']
  ];
  const basisName=c=>({YTD:'累计',FY:'全年',Q:'单季'})[c.basis]||c.basis;
  const priceUnit=c=>c.profitCurrency||cash(c);
  function watch(){
    const text=$('find-company').value.trim().toLowerCase();
    const match=c=>(!pressed('favorites')||stars.has(c.code))&&(!$('market').value||marketOf(c)===$('market').value)&&
      (!$('sector').value||c.sector===$('sector').value)&&(c.name+c.code).toLowerCase().includes(text);
    filtered=companies.filter(c=>pressed('compare')?selected.has(c.code):match(c)).sort((a,b)=>{
      const x=a[sort],y=b[sort];
      if(x==null||y==null)return Number(x==null)-Number(y==null);
      return (desc?-1:1)*(typeof x==='number'?x-y:x.localeCompare(y,'zh-CN'));
    });
    $('watch-count').textContent=filtered.length+' 家';
    $('export').disabled=!filtered.length;
    $('compare').disabled=selected.size<2&&!pressed('compare');
    $('compare').textContent=pressed('compare')?'退出对比':`对比 (${selected.size})`;
    const rows=filtered.map(c=>{
      const id=c.code,link='company-history.html?code='+id;
      const value=(k)=>{
        if(k==='move')return percent(c.move);
        if(k==='price'){
          const display=fmt(c.price)+(finite(c.price)?' '+cash(c):'');
          return c.covered&&finite(c.price)&&c.name!=='SHEIN'?'<a href="quotes.html?symbol='+id+'">'+display+'</a>':display;
        }
        if(k==='name')return `<button data-star="${id}" aria-label="关注${e(c.name)}" aria-pressed="${stars.has(id)}">${stars.has(id)?'★':'☆'}</button><input type="checkbox" aria-label="对比${e(c.name)}" data-pick="${id}" ${selected.has(id)?'checked':''}> <a href="${link}">${e(c.name)}<small>${id}</small></a>`;
        if(k==='sector'||k==='day')return e(c[k]||'—');
        if(k.startsWith('profit'))return finite(c[k])?fmt(c[k])+' 亿'+priceUnit(c):'—';
        if(k==='growth27')return percent(c[k]);
        return fmt(c[k])+(finite(c[k])&&['yield26','payout26'].includes(k)?'%':'');
      };
      const news=items.find(r=>r.company?.includes(c.name)&&r.kind==='观点');
      return '<tr>'+fields.map(([k])=>`<td title="${e(k==='yield26'||k==='payout26'?c.assumption||'':c.name)}">${value(k)}</td>`).join('')+
        `<td>${c.trend?`<a aria-label="${e(c.name)}近20日" href="${link}&mode=market">${spark(c.trend)}</a>`:'—'}</td><td>${finite(c.revenue)?e(c.period)+' '+e(basisName(c))+' · '+fmt(c.revenue)+' 亿'+c.currency:'—'}</td><td>${news?`<a href="${e(news.href)}">${e(news.date+' '+news.title)}</a>`:`<a href="research.html?q=${encodeURIComponent(c.name)}&kind=views">检索观点 ›</a>`}</td></tr>`;
    });
    $('watch-table').innerHTML=rows.length?'<table><thead><tr>'+fields.map(([k,l])=>`<th scope="col" aria-sort="${sort===k?desc?'descending':'ascending':'none'}"><button data-sort="${k}">${l}${sort===k?desc?' ↓':' ↑':''}</button></th>`).join('')+'<th>20 日收盘价</th><th>集团营业收入 · 原报告口径</th><th>相关研究</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>':'<p>未匹配公司，请更换筛选条件。</p>';
  }
  function initWatch(){
    try{for(const x of JSON.parse(localStorage.getItem(key)||'[]'))stars.add(x);}catch{}
    opt($('sector'),companies.map(c=>c.sector),'全部行业');opt($('market'),companies.map(marketOf),'全部市场');
    for(const id of ['sector','market','find-company','favorites','compare']){
      $(id)[id==='find-company'?'oninput':id==='market'||id==='sector'?'onchange':'onclick']=()=>{
        if(id!=='compare')$('compare').setAttribute('aria-pressed','false');
        if(['favorites','compare'].includes(id))$(id).setAttribute('aria-pressed',String(!pressed(id)));
        watch();$('watch-table').scrollTop=0;
      };
    }
    $('watch-table').onclick=event=>{
      const b=event.target.closest('button,input');
      if(!b)return;
      const {star,pick,sort:field}=b.dataset;
      if(field){desc=field===sort?!desc:true;sort=field;}
      if(star||pick){
        const s=star?stars:selected,id=star||pick;
        if(s.has(id))s.delete(id);else s.add(id);
        if(star)try{localStorage.setItem(key,JSON.stringify([...stars]));}catch{$('basis').textContent='此浏览器无法保存关注，当前页面仍有效。';}
        if(selected.size<2)$('compare').setAttribute('aria-pressed','false');
      }
      watch();
      $('watch-table').querySelector(field?`[data-sort="${field}"]`:star?`[data-star="${star}"]`:`[data-pick="${pick}"]`)?.focus({preventScroll:true});
    };
    $('export').onclick=()=>downloadCsv(filtered.map(c=>({
      证券代码:c.code,股价币种:cash(c),...Object.fromEntries(fields.map(([k,l])=>[l,c[k]])),
      归母净利单位:c.profitCurrency?'亿'+c.profitCurrency:'',预测来源:edition?.source,预测期日:edition?.date,分红假设:c.assumption,
      集团营收亿:c.revenue,营收币种:c.currency,财报期:c.period,口径:c.basis,估值日:c.trend?.at(-1)?.[0]
    })),'重点公司.csv');
    watch();
  }
  async function forecasts(){
    const dates=await get('data/products/dividend/index.json');
    edition=await get('data/products/dividend/'+dates[0]+'.json');
    if(!Array.isArray(edition.rows))throw Error('预测记录无效');
    for(const r of edition.rows){
      const c=companies.find(x=>x.code===r.code);
      if(!c)continue;
      for(const k of ['profitCurrency','profit26','profit27','growth27','payout26','yield26'])c[k]=r[k];
      c.assumption=r.basis;
      [c.pe26,c.pe27,c.pe28]=r.pe||[];
    }
    $('basis').textContent=`A 股收盘及 PE TTM · 东方财富　港美股 · 腾讯来源当地时间　预测 · ${edition.source} ${edition.date}　分红率与股息率为研究假设　— 无有效值`;
    watch();
  }
  const sectors={travel:'旅游酒店',dutyfree:'免税',gold:'黄金珠宝',dining:'餐饮茶饮',other:'其他',retail:'零售美护',overseas:'出海'};
  function research(){
    const opinion=items.filter(r=>r.signed).slice(0,4);
    $('opinions').innerHTML=opinion.map((r,i)=>`<a href="${e(r.href)}"><time>${e(r.time)}</time><strong>${e(r.title)}</strong>${!i?'<p>'+e(r.summary.split('。')[0])+'。</p>':''}</a>`).join('')||'暂无署名观点';
    for(const r of items)r.sector=sectors[r.sector]||r.sector;
    opt($('topic'),items.map(r=>r.sector),'全部行业');
    opt($('type'),items.map(r=>r.kind),'全部类型');
    let page=0;
    function render(){
      const word=$('query').value.trim().toLowerCase(),a=$('since').value,b=$('until').value;
      const list=items.filter(r=>(!a||r.date>=a)&&(!b||r.date<=b)&&(!$('type').value||r.kind===$('type').value)&&
        (!$('topic').value||r.sector===$('topic').value)&&[r.company,r.author,r.title].join(' ').toLowerCase().includes(word));
      $('hits').textContent=`${list.length} 条 · ${list.length?page+1:0} / ${Math.ceil(list.length/6)}`;
      $('prev').disabled=!page;$('next').disabled=(page+1)*6>=list.length;
      $('papers').innerHTML=list.slice(page*6,page*6+6).map(r=>`<a href="${e(r.href)}"><time>${e(r.date)}</time><small>${e(r.kind)}</small><strong>${e(r.title)}</strong><span>${e(r.company||r.author||r.sector)}</span></a>`).join('')||(a>b&&b?'开始日期晚于结束日期':'该范围内没有研究资料。');
    }
    const inputs=['type','query','topic','since','until'];
    for(const id of inputs)$(id).oninput=()=>{page=0;render();};
    $('prev').onclick=()=>{page--;render();};$('next').onclick=()=>{page++;render();};
    $('reset-news').onclick=()=>{for(const id of inputs)$(id).value='';page=0;render();};
    $('studies').innerHTML=[['酒店周度跟踪','hotel-weekly-product'],['红利资产跟踪','dividend-product'],['社零月报','retail-monthly-product'],['居民消费价格','cpi-monthly-product']].map(([n,h])=>`<a href="${h}.html">${n} ›</a>`).join('');
    render();
  }


  async function calendar(){
    const [a,b]=await Promise.all([get('data/important-calendar.json'),get('data/earnings-calendar.json')]);
    const events=a.events.map(r=>{
      const meta=a.series.find(s=>s.id===r.series);
      return {date:RefreshModel.local(Date.parse(r.scheduledAt)),label:meta.name+' · '+r.period+' 计划发布',href:meta.href||meta.sourceUrl};
    });
    for(const r of b.records){
      const date=r.actual||r.expected;
      if(date)events.push({date,label:r.title+(r.actual?' 已披露':' 预计'),href:'earnings.html?date='+date});
    }
    events.sort((a,b)=>a.date.localeCompare(b.date));
    const dates=[...new Set([...events.map(x=>x.date.slice(0,7)),day.slice(0,7)])].sort();
    let m=dates.indexOf(day.slice(0,7)),grid=false;
    function draw(){
      const month=dates[m],list=events.filter(r=>r.date.startsWith(month));
      $('earlier').disabled=m===0;$('later').disabled=m===dates.length-1;
      $('month').textContent=month;$('calendar-mode').textContent=grid?'列表':'月历';
      const event=x=>`<a href="${e(x.href)}"><time>${x.date.slice(5)}</time>${e(x.label)}</a>`;
      if(!grid){$('events').innerHTML=list.map(event).join('')||'本月暂无已登记日程';return;}
      const first=new Date(month+'-01T00:00:00Z'),offset=(first.getUTCDay()+6)%7;
      first.setUTCMonth(first.getUTCMonth()+1,0);
      $('events').innerHTML='<div class="month-grid">'+[...'一二三四五六日'].map(t=>'<span>'+t+'</span>').join('')+'<span></span>'.repeat(offset)+Array.from({length:first.getUTCDate()},(_,i)=>{
        const date=month+'-'+String(i+1).padStart(2,'0');
        return list.some(r=>r.date===date)?`<button data-day="${date}">${i+1}</button>`:`<span>${i+1}</span>`;
      }).join('')+'</div><div id="on-date"></div>';
      const select=d=>{$('on-date').innerHTML=list.filter(r=>r.date===d).map(event).join('');document.querySelectorAll('[data-day]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.day===d)));};
      for(const el of $('events').querySelectorAll('button'))el.onclick=()=>select(el.dataset.day);
      select((list.find(r=>r.date>=day)||list[0])?.date);
    }
    $('calendar-mode').onclick=()=>{grid=!grid;draw();};$('earlier').onclick=()=>{m--;draw();};$('later').onclick=()=>{m++;draw();};draw();
  }
  async function status(){
    const index=await get('data/refresh/status.json'),rows=RefreshModel.rows(index);
    const {counts,total,done}=RefreshModel.progress(rows);
    const nameById=new Map(index.rows.map(r=>[r.id,r.name]));
    const recent=index.changes.filter(x=>nameById.has(x.id));
    const date=recent.reduce((prev,r)=>r.date>prev?r.date:prev,'');
    const latest=recent.filter(r=>r.date===date),box=$('desk-changes');
    if(latest.length){
      box.hidden=false;
      box.innerHTML='<strong>'+e(date===day?'今日更新':date+' 更新')+'</strong>'+latest.slice(0,3).map(r=>
        '<a href="refresh.html?tab=log&amp;q='+encodeURIComponent(nameById.get(r.id))+'">'+e(nameById.get(r.id))+' · '+e(r.before===r.after?'同期间更新':r.after||'记录变动')+'</a>'
      ).join('')+'<a href="refresh.html?tab=log">'+latest.length+' 条变更 ›</a>';
    }
    $('health').textContent=`清单 ${index.asOf} · ${counts.late} 项待更新 ›`;
    $('monitor').innerHTML=`<h2>数据状态</h2><a href="refresh.html">到期覆盖 ${done} / ${total}</a><a href="refresh.html?state=error">需核查 ${counts.error} 项</a><a href="refresh.html?tab=runs">自动任务记录 ›</a>`;
  }
  async function init(){
    data=await get('scripts/desk-index.json');
    companies=data.companies;items=data.items;
    $('desk-state').hidden=true;$('desk-body').hidden=false;
    industry();initWatch();research();window.SectorPulse?.workspace(data);
    $('update-quotes').onclick=update;
    load('monitor',status);load('basis',forecasts);
    load('quote-note',async()=>{
      const snapshot=await get('data/wind-market-snapshot.json');
      for(const r of snapshot.benchmarks)quotes[r.code]={...r,percent:r.change,asOf:snapshot.asOf};
      market();update();
    });
    const observer=new IntersectionObserver(entries=>{if(entries.some(x=>x.isIntersecting)){observer.disconnect();load('events',calendar);}},
      {rootMargin:'500px'});
    observer.observe($('events'));
  }
  load('desk-state',init);
})();
