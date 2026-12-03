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
  const metricColors={revpar:'#1865a1',adr:'#a75516',occ:'#17826a',rooms:'#7750a2',demand:'#a53e64',investment:'#526779'};
  const axisNames={revpar:'RevPAR',adr:'ADR',occ:'OCC',rooms:'客房供给',demand:'需求间夜',investment:'投资累计同比'};
  const tierDashes=['none','9 4','3 3','9 3 2 3','2 3 6 3'];
  const day=86400000, dates=new Set(), stock=new Map(), investment=new Map();
  let calendar=[], weeksEnd='', operating, initialized=false, supplyLoaded=false, investmentLoaded=false;
  let exportRows=[], picker, rangeType='12', requestedFrom='', requestedTo='';
  const fields=Object.keys(metricColors);
  const initial=new URLSearchParams(location.hash.slice(1));
  const validKeys=fields.flatMap(field=>(field==='investment'?[0]:tiers.map((_,i)=>i)).map(i=>field+':'+i));
  const defaultKeys=fields.map(field=>field+':0');
  let keys=initial.has('hmKeys')?validKeys.filter(k=>initial.get('hmKeys').split(',').includes(k)):defaultKeys.slice();
  const investmentAmounts=new Map();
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
  function change(m,tier,field,band,occInPoints=true){
    const now=value(m,tier,field,band),prior=value(offset(m,-12),tier,field,band);
    if(now==null||prior==null)return null;
    return field==='occ'&&occInPoints?now-prior:prior!==0?(now/prior-1)*100:null;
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
  function scale(axis){
    const mode=$('hm-scale-'+axis).value;
    const min=$('hm-min-'+axis).valueAsNumber,max=$('hm-max-'+axis).valueAsNumber;
    return {mode,min,max};
  }
  function axes(columns){
    const dual=$('hm-axis-mode').value==='dual';
    const options={dual,left:scale('left'),right:scale('right'),aspect:$('hm-aspect').value,ticks:$('hm-ticks').value,rightIndices:[]};
    const warnings=[];
    for(const [i,c] of columns.entries()){
      c.axis=dual?($('hm-right-'+c.field).checked?'right':'left'):null;
      if(c.axis==='right')options.rightIndices.push(i);
    }
    for(const side of ['left','right']){
      const axis=options[side],visible=side==='left'||dual;
      const assigned=new Set(columns.filter(c=>(c.axis||'left')===side).map(c=>c.field));
      const label=side==='left'?'左轴':'右轴';
      if(dual&&!assigned.size&&columns.length)warnings.push(label+'未分配指标。');
      axis.label=assigned.size===1?axisNames[[...assigned][0]]:'同比增速';
      $('hm-settings-'+side).hidden=!visible;
      $('hm-bounds-'+side).hidden=axis.mode!=='manual';
      if(!visible||axis.mode!=='manual')continue;
      if(!Number.isFinite(axis.min)||!Number.isFinite(axis.max)||axis.min>=axis.max||!Number.isFinite(axis.max-axis.min)){
        axis.mode='fit';warnings.push(label+'上下限需为有效数值且下限小于上限，当前按数据范围绘制。');
      }else if(columns.some(c=>(c.axis||'left')===side&&c.values.some(v=>v!=null&&(v<axis.min||v>axis.max)))){
        warnings.push(label+'有数值超出显示范围，完整值可在按月读数和导出中查看。');
      }
    }
    $('hm-right-fields').hidden=!dual;
    $('hm-axis-warning').textContent=warnings.join(' ');
    return options;
  }
  function sourceFor(field,tier){
    if(field==='investment')return '全国住宿和餐饮业 · 年初至当月累计';
    if(field==='rooms')return tier==='全部'?'月末客房存量':'月内最后一份周报的同档客房数';
    if(field==='demand')return '估算已售间夜 · 平均房量 × 天数 × OCC';
    return '全国同档周报 · 按自然月折算';
  }
  function comparison(){
    const from=$('hm-from').value,to=$('hm-to').value;
    const months=calendar.filter(m=>m>=from&&m<=to);
    const columns=keys.map(key=>{
      const [field,n]=key.split(':'),isInvestment=field==='investment';
      const tier=isInvestment?'全国':tiers[Number(n)];
      const name=tier+' · '+(isInvestment?'住宿餐饮投资（累计同比）':measure[field][0]);
      const current=months.map(m=>isInvestment?investmentAmounts.get(m)??null:value(m,tier,field));
      const prior=months.map(m=>isInvestment?investmentAmounts.get(offset(m,-12))??null:value(offset(m,-12),tier,field));
      const values=months.map(m=>isInvestment?value(m,tier,field):change(m,tier,field,'全部',false));
      const reason=months.map((m,i)=>{
        if(isInvestment)return values[i]==null?'该报告期缺少累计同比':current[i]==null?'累计金额未披露':'';
        if(current[i]==null)return ['occ','adr','revpar','demand'].includes(field)&&m>=weeksEnd.slice(0,7)&&weeksEnd<m+'-'+days(m)?'当月经营周报未覆盖整月':'当期数据不全';
        if(prior[i]==null)return '上年同月缺失';
        return prior[i]===0?'上年基数为零':'';
      });
      return {key,field,name,values,current,prior,reason,source:sourceFor(field,tier),unit:isInvestment?'亿元':measure[field][1],
        color:metricColors[field],dash:tierDashes[Number(n)],label:name+(isInvestment?'':'同比增速')+' · %'};
    });
    const trendAxes=axes(columns);
    const points=months.map((m,i)=>({period:monthLabel(m),x:Date.parse(m+'-01'),
      values:columns.map(c=>({name:c.name+(c.axis==='left'?'（左轴）':c.axis==='right'?'（右轴）':''),change:c.values[i]}))}));
    SiteCharts.drawPaired($('hm-charts'),points,{mode:'change',name:'月度同比增速对比',changeLabel:'同比增速',
      trendAxes,changeUnit:'%',changePrecision:1,colors:columns.map(c=>c.color),legend:'series'});
    $('hm-line-styles').textContent=columns.map((c,i)=>
      '#hm-charts .site-change-line:nth-child('+(i+1)+' of .site-change-line){stroke-dasharray:'+c.dash+'}').join('\n');
    HotelMonthReadout.render({chart:$('hm-charts'),legend:$('hm-legend'),host:$('hm-readout'),columns,months});
    const notes=[];
    if(columns.some(c=>c.field==='occ'))notes.push('OCC 同比增速＝本月 OCC ÷ 上年同月 OCC − 1。');
    if(keys.includes('investment:0'))notes.push(investmentLoaded?'投资为全国住宿和餐饮业累计同比。':'投资数据尚未读取。');
    notes.push('缺月或缺基期时保留断点。');
    $('hm-note').textContent=columns.length?notes.join(' '):'请选择指标及对应档次。';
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

    calendar=[];
    for(let m=sorted[0];m&&m<=sorted.at(-1);m=offset(m,1))calendar.push(m);
    const options=calendar.map(m=>'<option>'+m+'</option>').join('');
    from.innerHTML=options;to.innerHTML=options;
    const end=calendar.at(-1);
    const bound=(m,fallback)=>/^\d{4}-(0[1-9]|1[012])$/.test(m)?(m<calendar[0]?calendar[0]:m>end?end:m):fallback;
    to.value=bound(requestedTo,end);
    const preferred=rangeType==='custom'?requestedFrom:offset(to.value,1-Number(rangeType));
    const start=bound(preferred,calendar.at(-12)||calendar[0]);
    from.value=start>to.value?to.value:start;
    $('hm-range').value=rangeType;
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
        if(row.amount_cny_100m!=null)investmentAmounts.set(row.period_id,row.amount_cny_100m);
        if(row.yoy_pct!=null){investment.set(row.period_id,row.yoy_pct);dates.add(row.period_id);}
      }
      investmentLoaded=true;ranges();redraw();
    }catch{$('hm-invest-retry').hidden=false;}
  }
  function writeState(params){
    if(!initialized)return;
    params.set('hmKeys',keys.join(','));
    params.set('hmRange',rangeType);
    params.set('hmFrom',$('hm-from').value);
    params.set('hmTo',$('hm-to').value);
    for(const [param,id] of Object.entries(controlIds))params.set(param,$(id).value);
    params.set('hmRight',fields.filter(f=>$('hm-right-'+f).checked).join(','));
  }
  function remember(){
    const params=new URLSearchParams(location.hash.slice(1));params.set('view','monthly');writeState(params);
    const embedded=industryParent();
    if(embedded){
      const url=new URL(embedded.location.href);
      url.searchParams.set('panelSector','hotel');url.searchParams.set('panelView',params.toString());
      if(url.href!==embedded.location.href)embedded.history.pushState(embedded.history.state,'',url);
      history.replaceState(history.state,'','#'+params);
    }else if(location.hash.slice(1)!==params.toString())history.pushState(history.state,'','#'+params);
    dispatchEvent(new Event('hashchange'));
    $('hm-share-status').textContent='';
  }
  const controlIds={hmAxis:'hm-axis-mode',hmAspect:'hm-aspect',hmTicks:'hm-ticks',hmLeftScale:'hm-scale-left',hmRightScale:'hm-scale-right',
    hmLeftMin:'hm-min-left',hmLeftMax:'hm-max-left',hmRightMin:'hm-min-right',hmRightMax:'hm-max-right'};
  function industryParent(){
    try{return parent!==window && parent.location.origin===location.origin && parent.location.pathname.endsWith('/industry.html') ? parent : null;}
    catch{return null;}
  }
  function readState(params){
    keys=params.has('hmKeys')?validKeys.filter(k=>params.get('hmKeys').split(',').includes(k)):defaultKeys.slice();
    rangeType=['12','36','custom'].includes(params.get('hmRange'))?params.get('hmRange'):'12';
    requestedFrom=params.get('hmFrom')||'';requestedTo=params.get('hmTo')||'';
    for(const [param,id] of Object.entries(controlIds)){
      const el=$(id),v=params.get(param);
      if(el.options)el.value=[...el.options].some(o=>o.value===v)?v:el.options[0].value;
      else el.value=v??'';
    }
    const right=(params.get('hmRight')??'investment').split(',');
    for(const f of fields)$('hm-right-'+f).checked=right.includes(f);
  }
  async function share(){
    const url=new URL('industry.html',location.href),params=new URLSearchParams({view:'monthly'});
    writeState(params);url.searchParams.set('panelSector','hotel');url.searchParams.set('panelView',params.toString());url.hash='hotel';
    try{
      await navigator.clipboard.writeText(url.href);
      $('hm-share-status').textContent='链接已复制';
    }catch{
      const input=document.createElement('input');input.type='url';input.readOnly=true;input.value=url.href;input.setAttribute('aria-label','复制此链接');
      $('hm-share-status').replaceChildren(input);input.select();
      if(document.execCommand('copy'))$('hm-share-status').textContent='链接已复制';
    }
  }
  function show(rows){
    if(initialized){redraw();return;}
    operating=aggregate(rows);initialized=true;
    readState(initial);
    ranges();
    picker=HotelCurvePicker.mount($('hm-picker'),{tiers,fields,labels:measure,initialKeys:keys,onChange:next=>{
      keys=next;comparison();remember();
    }});
    const embedded=industryParent();
    (embedded||window).addEventListener('popstate',()=>{
      const params=embedded?new URLSearchParams(new URL(embedded.location.href).searchParams.get('panelView')||''):new URLSearchParams(location.hash.slice(1));
      if(params.get('view')!=='monthly'||$('view-monthly').hidden)return;
      if(embedded)history.replaceState(history.state,'','#'+params);
      readState(params);picker.setKeys(keys);ranges();comparison();
    });
    $('hm-range').onchange=()=>{
      rangeType=$('hm-range').value;
      if(rangeType==='custom'){requestedFrom=$('hm-from').value;requestedTo=$('hm-to').value;}
      else{requestedFrom='';requestedTo='';}
      ranges();comparison();remember();
    };
    for(const id of ['hm-from','hm-to'])$(id).onchange=()=>{
      if($('hm-from').value>$('hm-to').value){
        if(id==='hm-from')$('hm-to').value=$('hm-from').value;else $('hm-from').value=$('hm-to').value;
      }
      rangeType='custom';$('hm-range').value=rangeType;
      requestedFrom=$('hm-from').value;requestedTo=$('hm-to').value;
      comparison();remember();
    };
    for(const id of [...Object.values(controlIds),...fields.map(f=>'hm-right-'+f)])$(id).onchange=()=>{comparison();remember();};
    $('hm-supply-investment').onclick=()=>{
      keys=['rooms:0','investment:0'];picker.setKeys(keys);$('hm-axis-mode').value='dual';
      for(const f of fields)$('hm-right-'+f).checked=f==='investment';
      for(const side of ['left','right'])$('hm-scale-'+side).value='fit';
      $('hm-aspect').value='standard';comparison();remember();
    };
    $('hm-share').onclick=share;
    for(const type of ['operating','stock'])for(const what of ['metric','range'])$('monthly-'+type+'-'+what).onchange=()=>baseSection(type);
    $('monthly-band').onchange=()=>baseSection('stock');
    $('hm-export').onclick=()=>{
      const csv=exportRows.map(row=>row.join(',')).join('\r\n');
      const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
      const link=document.createElement('a');link.href=url;link.download='酒店月度趋势_'+$('hm-from').value+'_'+$('hm-to').value+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    $('monthly-retry').onclick=loadSupply;
    $('hm-invest-retry').onclick=()=>{$('hm-invest-retry').hidden=true;loadInvestment();};
    redraw();loadSupply();loadInvestment();
  }
  window.HotelMonthly={show,writeState};
})();
