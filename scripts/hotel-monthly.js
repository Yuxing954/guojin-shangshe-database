/* Monthly hotel panel. Calendar math uses UTC so the reporting day is timezone independent. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const tiers = ['全部','经济型','中档型','高档型','豪华型'];
  const measure = {
    revpar:['RevPAR','元'], adr:['ADR','元'], occ:['OCC','%'],
    rooms:['客房数','间'], hotels:['酒店数','家'], chain_rooms:['连锁客房数','间'],
    chain_hotels:['连锁酒店数','家'], independent_rooms:['非连锁客房数','间'],
    independent_hotels:['非连锁酒店数','家'], demand:['需求间夜（估算）','万间夜'],
    investment:['住宿和餐饮业固定资产投资累计同比','%']
  };
  const overrides=new Map();
  const colors=['#225f98','#388878','#bc823e','#b85b66','#786eac'];
  const day=86400000, dates=new Set(), stock=new Map(), investment=new Map();
  let calendar=[], weeksEnd='', operating, initialized=false, supplyLoaded=false, investmentLoaded=false;
  let exportRows=[];
  const offset=(month,n)=>new Date(Date.UTC(+month.slice(0,4),+month.slice(5)-1+n,1)).toISOString().slice(0,7);
  const days=month=>new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate();
  const monthLabel=m=>m.slice(2,4)+'M'+Number(m.slice(5));
  const number=(v,d=1)=>Number.isFinite(v)?v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
  function aggregate(rows){
    const result=new Map(tiers.map(t=>[t,new Map()]));
    const buckets=new Map(tiers.map(t=>[t,new Map()]));
    for(const row of rows){
      if(row.region!=='全国'||!buckets.has(row.segment))continue;
      const byMonth=buckets.get(row.segment);
      const start=Date.parse(row.start_date),end=Date.parse(row.end_date);
      if(end-start!==6*day)continue;
      if(row.segment==='全部' && row.end_date>weeksEnd)weeksEnd=row.end_date;
      const occ=HotelMetrics.metric(row,'occupancy_rate'),adr=HotelMetrics.metric(row,'adr'),rev=HotelMetrics.metric(row,'revpar');
      for(let t=start;t<=end;t+=day){
        const m=new Date(t).toISOString().slice(0,7); dates.add(m);
        if(!byMonth.has(m))byMonth.set(m,{seen:new Set(),no:0,nr:0,na:0,occupancy:0,revenue:0,adrSum:0,sold:0});
        const b=byMonth.get(m);
        if(b.seen.has(t)){b.overlap=true;continue;}
        b.seen.add(t);
        if(occ!==null){b.occupancy+=occ;b.no++;}
        if(rev!==null){b.revenue+=rev;b.nr++;}
        if(adr!==null && occ!==null){b.adrSum+=adr*occ;b.sold+=occ;b.na++;}
        // Last weekly snapshot ending in this calendar month.
        if(t===end && (!b.end || end>b.end)){b.end=end;b.rooms=HotelMetrics.metric(row,'room_count');}
      }
    }
    for(const [tier,byMonth] of buckets){
      for(const [m,b] of byMonth){
        const n=days(m),lastSunday=Date.UTC(+m.slice(0,4),+m.slice(5),0);
        const expectedEnd=lastSunday-new Date(lastSunday).getUTCDay()*day;
        result.get(tier).set(m,{
          occ:!b.overlap&&b.no===n?100*b.occupancy/n:null,
          adr:!b.overlap&&b.na===n&&b.sold>0?b.adrSum/b.sold:null,
          revpar:!b.overlap&&b.nr===n?b.revenue/n:null,
          rooms:b.end===expectedEnd?b.rooms:null
        });
      }
    }
    return result;
  }
  function value(m,tier,field,band='全部'){
    if(field==='investment')return investment.get(m)??null;
    const row=operating.get(tier)?.get(m);
    if(field==='demand'){
      const a=value(offset(m,-1),tier,'rooms'),b=value(m,tier,'rooms');
      return a!=null&&b!=null&&row?.occ!=null?(a+b)/2*days(m)*row.occ/100/10000:null;
    }
    if(['revpar','adr','occ'].includes(field)||tier!=='全部')return row?.[field]??null;
    return stock.get(m+'|'+band)?.[field]??null;
  }
  function change(m,tier,field,band){
    const now=value(m,tier,field,band),prior=value(offset(m,-12),tier,field,band);
    if(now==null||prior==null)return null;
    return field==='occ'?now-prior:prior!==0?(now/prior-1)*100:null;
  }
  const deltaUnit=field=>field==='occ'?'pct':'%';
  const deltaText=(v,field)=>v==null?'—':(v>0?'+':'')+number(v)+deltaUnit(field);
  const digits=field=>['元','间','家'].includes(measure[field][1])?0:1;
  function cards(host,fields,month,band){
    host.innerHTML=fields.map(field=>{
      const v=value(month,'全部',field,band),d=change(month,'全部',field,band);
      return '<article class="board-stat hd-stat"><div class="hd-stat-label">'+measure[field][0]+'</div><div class="hd-stat-value">'+number(v,digits(field))+'<small>'+measure[field][1]+'</small></div><div class="hd-stat-change">同比 '+deltaText(d,field)+'</div></article>';
    }).join('');
  }
  function baseSection(type){
    const prefix='monthly-'+type+'-',isStock=type==='stock',field=$(prefix+'metric').value,band=isStock?$('monthly-band').value:'全部';
    const latest=calendar.filter(m=>value(m,'全部',field,band)!=null).at(-1);
    if(!latest){$(prefix+'date').textContent=isStock&&!supplyLoaded?'等待供给数据':'暂无完整月份';return;}
    $(prefix+'date').textContent=(isStock?'月末存量 · ':'完整月 · ')+latest+(isStock?' · '+band:' · 周报截至 '+weeksEnd);
    cards($(prefix+'kpis'),isStock?['rooms','hotels','chain_rooms']:['revpar','adr','occ'],latest,band);
    const range=$(prefix+'range').value;
    const start=calendar.find(m=>value(m,'全部',field,band)!=null);
    const months=calendar.filter(m=>m>=start&&m<=latest&&(range==='all'||m>=offset(latest,1-Number(range))));
    const points=months.map(m=>({period:monthLabel(m),x:Date.parse(m+'-01'),value:value(m,'全部',field,band),change:change(m,'全部',field,band)}));
    SiteCharts.drawPaired($(prefix+'chart'),points,{name:measure[field][0],mode:'combo',unit:measure[field][1],changeUnit:deltaUnit(field),changeLabel:'同比',precision:digits(field),changePrecision:1});
    $(prefix+'field').textContent=measure[field].join(' · ');
    $(prefix+'body').innerHTML=points.reverse().map(p=>'<tr><td>'+p.period+'</td><td>'+number(p.value,digits(field))+'</td><td>'+deltaText(p.change,field)+'</td></tr>').join('');
  }
  function selected(name){return Array.from(document.querySelectorAll('input[name="'+name+'"]:checked'),c=>c.value);}
  function comparison(){
    const from=$('hm-from').value,to=$('hm-to').value,mode=$('hm-mode').value;
    const months=calendar.filter(m=>m>=from&&m<=to),fields=selected('hm-metric'),chosen=selected('hm-tier');
    const columns=[],active=new Set();
    for(const field of fields){
      const series=field==='investment'?['全国']:chosen;
      if(!series.length)continue;
      active.add(field);
      const level=(overrides.get(field)||mode)==='value'||field==='investment',unit=level?measure[field][1]:deltaUnit(field);
      const title=measure[field][0]+(!level?'同比':'')+' · '+unit;
      const article=$('hm-'+field);
      article.hidden=false;article.querySelector('h3').textContent=title;
      const points=months.map(m=>({period:monthLabel(m),x:Date.parse(m+'-01'),values:series.map(tier=>({
        name:tier,color:colors[Math.max(tiers.indexOf(tier),0)],value:level?value(m,tier,field):change(m,tier,field)
      }))}));
      const chart=article.lastElementChild;
      if(points.some(p=>p.values.some(s=>s.value!=null))){
        SiteCharts.drawPaired(chart,points,{mode:'value',name:measure[field][0],unit,precision:level?digits(field):1,trimEmpty:false});
      }else chart.textContent='所选期间暂无数据';
      series.forEach((t,i)=>columns.push({label:t+' · '+title,values:points.map(p=>p.values[i].value)}));
    }
    for(const article of $('hm-charts').children)article.hidden=!active.has(article.id.slice(3));
    $('hm-note').textContent=!columns.length?'请选择指标及对应档次。':'供给为客房存量，需求为估算已售间夜；投资为全国住宿和餐饮业累计同比。空白表示当期数据不全或缺少同比基期。'+(!investmentLoaded&&fields.includes('investment')?' 投资数据尚未读取。':'');
    exportRows=[['月份',...columns.map(c=>c.label)],...months.map((m,i)=>[m,...columns.map(c=>c.values[i]??'')])];
    $('hm-export').disabled=!columns.length;
    $('hm-table').innerHTML='<thead><tr>'+exportRows[0].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+exportRows.slice(1).reverse().map(r=>'<tr>'+r.map(x=>'<td>'+(typeof x==='number'?number(x,2):x||'—')+'</td>').join('')+'</tr>').join('')+'</tbody>';
  }
  function redraw(){
    if(!initialized||$('view-monthly').hidden)return;
    comparison();baseSection('operating');baseSection('stock');
  }
  function ranges(){
    const sorted=[...dates].sort(),from=$('hm-from'),to=$('hm-to');
    const priorFrom=from.value,priorTo=to.value,followEnd=!priorTo||priorTo===calendar.at(-1);
    calendar=[];
    for(let m=sorted[0];m&&m<=sorted.at(-1);m=offset(m,1))calendar.push(m);
    const options=calendar.map(m=>'<option>'+m+'</option>').join('');
    from.innerHTML=options;to.innerHTML=options;
    to.value=followEnd?calendar.at(-1):priorTo;
    from.value=priorFrom||calendar.at(-12)||calendar[0];
  }
  async function loadSupply(){
    $('monthly-stock-error').hidden=true;
    try{
      const response=await fetch('data/hotel-supply-monthly.csv',{cache:'no-cache'});
      if(!response.ok)throw Error();
      for(const row of HotelMetrics.csv(await response.text())){
        const record={};
        for(const key of ['rooms','hotels','chain_hotels','chain_rooms','independent_rooms','independent_hotels'])record[key]=HotelMetrics.num(row[key]);
        stock.set(row.month+'|'+row.band,record);dates.add(row.month);
      }
      supplyLoaded=true;ranges();redraw();
    }catch{$('monthly-stock-error').hidden=false;}
  }
  async function loadInvestment(){
    try{
      const response=await fetch('data/hotel-investment-monthly.json',{cache:'no-cache'});
      if(!response.ok)throw Error();
      for(const row of (await response.json()).observations){
        if(row.yoy_pct!=null){investment.set(row.period_id,row.yoy_pct);dates.add(row.period_id);}
      }
      investmentLoaded=true;ranges();redraw();
    }catch{$('hm-invest-retry').hidden=false;}
  }
  function show(rows){
    if(initialized){redraw();return;}
    operating=aggregate(rows);initialized=true;ranges();
    for(const field of Array.from(document.querySelectorAll('input[name="hm-metric"]'),c=>c.value)){
      const article=document.createElement('article');article.id='hm-'+field;
      const header=document.createElement('div');
      header.className='hd-card-head board-panel-head';
      header.append(document.createElement('h3'));
      if(field!=='investment'){
        const select=document.createElement('select');
        select.setAttribute('aria-label',measure[field][0]+'显示方式');
        select.innerHTML='<option value="">跟随统一设置</option><option value="value">指标水平</option><option value="change">同比变化</option>';
        select.onchange=()=>overrides.set(field,select.value);
        header.append(select);
      }
      const chart=document.createElement('div');chart.className='hd-chart board-chart';
      article.append(header,chart);$('hm-charts').append(article);
    }
    $('view-monthly').addEventListener('change',event=>{
      if($('hm-from').value>$('hm-to').value){
        if(event.target===$('hm-from'))$('hm-to').value=$('hm-from').value;
        else $('hm-from').value=$('hm-to').value;
      }
      redraw();
    });
    $('hm-export').onclick=()=>{
      const csv=exportRows.map(row=>row.join(',')).join('\r\n');
      const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
      const link=document.createElement('a');link.href=url;link.download='酒店月度趋势_'+$('hm-from').value+'_'+$('hm-to').value+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    $('monthly-retry').onclick=loadSupply;
    $('hm-invest-retry').onclick=()=>{$('hm-invest-retry').hidden=true;loadInvestment();};
    redraw();loadSupply();loadInvestment();
  }
  window.HotelMonthly={show};
})();