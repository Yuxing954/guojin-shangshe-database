(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  let brands=new Map(), months=new Set(), frequency="month";
  let monthly, dailyPromise;
  const quarterMonths=new Map();
  const metrics=['销量','销售额','品牌号销售额','商家号销售额','达人号销售额','商品卡销售额'];
  const channels=metrics.slice(2);
  const moneyUnit=()=>$('money-unit').value;
  const moneyScale=()=>({'亿元':1e8,'万元':1e4,'元':1})[moneyUnit()];
  const money=v=>Number.isFinite(v)?fmt(v/moneyScale(),2):'—';
  const params=new URLSearchParams(location.search);
  const fmt=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
  const pct=v=>Number.isFinite(v)?(v>0?'+':'')+fmt(v,1)+'%':'—';
  const quarter=m=>m.slice(0,4)+'Q'+Math.ceil(Number(m.slice(5,7))/3);
  function short(m){
    if(frequency==='day')return m.slice(2).replaceAll('-','/');
    if(frequency==='quarter')return m.slice(2);
    return m.slice(2,4)+'M'+Number(m.slice(5));
  }
  function label(m){
    if(frequency!=='quarter')return m;
    const parts=quarterMonths.get(m);
    if(parts.length===3)return m;
    return m+'（'+parts.map(t=>Number(t.slice(5))+'月').join('、')+'）';
  }
  function priorRow(map,m){
    if(frequency==='quarter')return map.get(m)?.prior;
    return map.get(previous(m));
  }
  const previous=m=>(Number(m.slice(0,4))-1)+m.slice(4);
  const option=(name,value=name)=>new Option(name,value);
  function cell(parent,tag,value){
    const node=document.createElement(tag);node.textContent=value;parent.append(node);return node;
  }
  function metricValue(row,field){
    if(field!=='均价')return row?.[field]??null;
    return row?.['销量']>0 && Number.isFinite(row['销售额']) ? row['销售额']/row['销量'] : null;
  }
  function growth(map,m,field){
    const a=metricValue(map.get(m),field),b=metricValue(priorRow(map,m),field);
    return Number.isFinite(a)&&b>0?(a/b-1)*100:null;
  }
  function read(csv){
    const lines=csv.trim().split(/\r?\n/);lines.shift();
    for(const line of lines){
      const fields=Array.from((line+',').matchAll(/(?:"((?:[^"]|"")*)"|([^,]*)),/g),m=>m[1]===undefined?m[2]:m[1].replace(/""/g,'"'));
      const [category,name,month,...values]=fields;
      if(values.length!==metrics.length)throw Error('销售记录格式异常');
      if(!brands.has(name))brands.set(name,{category,records:new Map()});
      const row=Object.fromEntries(metrics.map((k,i)=>[k,values[i]===''?null:Number(values[i])]));
      brands.get(name).records.set(month,row);months.add(month);
    }
  }
  function filteredMonths(map){
    const end=$('month').value;
    const first=[...map.keys()].sort()[0];
    const periods=[...months].filter(m=>m<=end&&m>=first).sort();
    return $('range').value==='all'?periods:periods.slice(-Number($('range').value));
  }
  let brandIcons={};
  const aliases={'亚朵星球':'atour planet', '名创优品':'miniso','布鲁可':'blokees','老凤祥':'laofengxiang','SK-II':'神仙水 sk2','Olay玉兰油':'olay','老庙(laomiao)':'老庙黄金','彩棠':'timage','可复美':'comfy','润百颜':'biohyalux','奇梦岛':'heyone','明月镜片':'mingyue','冷酸灵':'dencare'};
  function searchKey(value){
    return value.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
  }
  function brandIcon(name){
    const icon=document.createElement('span');
    icon.dataset.brand=name;icon.className='brand-icon';icon.setAttribute('aria-hidden','true');
    const han=name.match(/[\u3400-\u9fff]+/u);
    icon.textContent=(han?han[0]:name).slice(0,2).toUpperCase();
    if(brandIcons[name]){
      const image=new Image();image.alt='';image.src=brandIcons[name].icon;
      image.onerror=()=>image.remove();
      icon.append(image);
    }
    return icon;
  }
  function filterRanking(){
    const query=searchKey($('brand-search').value);
    let count=0;
    for(const tr of $('ranking').rows){
      tr.hidden=!tr.dataset.search.includes(query);
      if(!tr.hidden)count++;
    }
    const status=$('search-status');
    status.hidden=!query&&count>0;
    status.textContent=count?'匹配 '+count+' 个品牌':(query?'当前筛选范围没有匹配的品牌':'当前期间暂无可排名的品牌');

  }
  const companyByBrand=new Map();
  const companyOf=name=>companyByBrand.get(name)||'待核实';
  function updateCompanies(preferred){
    const category=$('category').value;
    const companies=new Set([...monthly].filter(([,b])=>!category||b.category===category).map(([name])=>companyOf(name)));
    const sorted=[...companies].sort((a,b)=>a.localeCompare(b,'zh-CN'));
    $('company').replaceChildren(option('全部公司',''),...sorted.map(c=>option(c)));
    if(companies.has(preferred))$('company').value=preferred;
  }
  function companyLabel(node,name){
    const caption=cell(node,'small',companyOf(name));
    caption.className='brand-company';
    if(name==='dodie')caption.title='品牌持有人为健合集团；中国纸尿裤业务由可靠股份获许可运营。';
  }
  function selectBrand(preferred){
    const category=$('category').value,month=$('month').value;
    const company=$('company').value;
    const available=[...brands].filter(([name,b])=>(!category||category===b.category)&&(!company||company===companyOf(name))&&b.records.has(month));
    available.sort((a,b)=>(b[1].records.get(month)['销售额']??-1)-(a[1].records.get(month)['销售额']??-1));
    $('brand').replaceChildren(...available.map(([name])=>option(name)));
    if(available.some(([name])=>name===preferred))$('brand').value=preferred;
    const field=$('rank-by').value;
    const ranked=available.map(([name,b])=>({
      name,value:field==='销售额同比'?growth(b.records,month,'销售额'):metricValue(b.records.get(month),field)
    })).filter(item=>Number.isFinite(item.value)).sort((a,b)=>b.value-a.value);
    const units={'销售额':moneyUnit(),'销售额同比':'%','销量':'万件','均价':'元/件'};
    $('rank-unit').textContent=field+'（'+units[field]+'）';
    const rank=document.createDocumentFragment();
    let place=0;
    for(const [index,{name,value}] of ranked.entries()){
      if(!index||value!==ranked[index-1].value)place=index+1;
      const tr=document.createElement('tr');tr.classList.toggle('selected',name===$('brand').value);
      cell(tr,'td',String(place)).className='rank-number';
      const displayName=name.match(/[\u3400-\u9fff]+(?:[+＋])?/)?.[0]||name;
      const button=cell(cell(tr,'td',''),'button','');
      const caption=cell(button,'span',displayName);companyLabel(caption,name);
      button.title=name+' · '+companyOf(name);button.setAttribute('aria-label',name);
      tr.dataset.search=searchKey(name+' '+(aliases[name]||'')+' '+companyOf(name));
      button.prepend(brandIcon(name));button.setAttribute('aria-pressed',String(name===$('brand').value));
      button.onclick=()=>{
        selectBrand(name);render();
        if(matchMedia('(max-width:850px)').matches)$('brand-title').scrollIntoView({block:'start'});
        else [...$('ranking').querySelectorAll('button')].find(b=>b.getAttribute('aria-pressed')==='true')?.focus({preventScroll:true});
      };
      const formatted=field==='销售额同比'?pct(value):field==='销售额'?money(value):fmt(field==='销量'?value/10000:value);
      cell(tr,'td',formatted);rank.append(tr);
    }
    $('ranking').replaceChildren(rank);filterRanking();
  }
  function render(){
    const name=$('brand').value,m=$('month').value,b=brands.get(name);
    const detail=document.querySelector('.online .detail');detail.hidden=!b;
    $('message').hidden=!!b;
    if(!b)$('message').textContent='当前筛选范围在该期间暂无记录。';
    SiteUI.save({frequency,company:$('company').value,'rank-by':$('rank-by').value,unit:moneyUnit(),category:$('category').value,brand:name,month:m,range:$('range').value,metric:$('metric').value});
    document.querySelectorAll('[data-money-heading]').forEach(th=>th.textContent='销售额（'+moneyUnit()+'）');
    if(!b)return;
    const map=b.records,row=map.get(m),amount=row['销售额'],volume=row['销量'];
    $('brand-title').replaceChildren(brandIcon(name),document.createTextNode(name));companyLabel($('brand-title'),name);$('period').textContent=b.category+' · '+label(m);
    $('kpis').replaceChildren();
    for(const [title,v,d,g] of [['销售额（'+moneyUnit()+'）',amount==null?null:amount/moneyScale(),2,growth(map,m,'销售额')],['销量（万件）',volume==null?null:volume/10000,2,growth(map,m,'销量')],['均价（元/件）',metricValue(row,'均价'),2,growth(map,m,'均价')]]){
      const k=document.createElement('div');cell(k,'small',title);cell(k,'strong',fmt(v,d));cell(k,'span','同比 '+pct(g));
      const field=title.split('（')[0];
      const showTrend=()=>{$('metric').value=field;render();$('kpis').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});};
      k.setAttribute('role','button');k.tabIndex=0;k.setAttribute('aria-pressed',String($('metric').value===field));
      k.onclick=showTrend;k.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();showTrend();}};$('kpis').append(k);
    }
    const metric=$('metric').value,dates=filteredMonths(map);
    const [unit,scale]=metric==='均价'?['元/件',1]:metric==='销量'?['万件',10000]:[moneyUnit(),moneyScale()];
    const points=dates.map(t=>{
      const value=metricValue(map.get(t),metric);
      const date=frequency==='day'?t:(frequency==='quarter'?quarterMonths.get(t)[0]:t)+'-01';
      return {period:short(t),x:Date.parse(date),value:value==null?null:value/scale,change:growth(map,t,metric)};
    });
    SiteCharts.drawPaired($('trend'),points,{name,source:'抖音品牌销售记录 · '+({day:'日度',month:'月度',quarter:'季度'})[frequency]+' · '+$('brand').value,mode:'combo',unit,changeLabel:'同比',changeUnit:'%',precision:2,minimumFractionDigits:2,changePrecision:1});
    $('channels').replaceChildren();
    for(const field of channels){
      const val=row[field],share=val!=null&&amount>0?100*val/amount:null;
      const line=document.createElement('div');cell(line,'span',field.replace('销售额',''));
      cell(cell(line,'i',''),'b','').style.width=(share||0)+'%';
      cell(line,'span',val==null?'—':money(val)+moneyUnit());cell(line,'span',share==null?'—':fmt(share,1)+'%');$('channels').append(line);
    }
    $('history').replaceChildren(...dates.slice().reverse().map(t=>{
      const tr=document.createElement('tr'),r=map.get(t);
      for(const value of [label(t),money(r?.['销售额']),fmt(r?.['销量'],0),pct(growth(map,t,'销售额'))])cell(tr,'td',value);
      return tr;
    }));
    $('download').onclick=()=>{
      const data=[['品类','品牌','期间','销量（件）','销售额（元）',...channels.map(k=>k+'（元）'),'销售额同比（%）','销量同比（%）','均价（元/件）','均价同比（%）'],...dates.map(t=>[b.category,name,label(t),...metrics.map(k=>map.get(t)?.[k]),growth(map,t,'销售额'),growth(map,t,'销量'),metricValue(map.get(t),'均价'),growth(map,t,'均价')])];
      const csv=data.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));a.download=name+'_'+dates[0]+'_'+m+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    };
  }
  function quarters(){
    const result=new Map();
    for(const [name,brand] of monthly){
      const records=new Map();
      function total(keys){
        if(!keys.every(k=>brand.records.has(k)))return null;
        return Object.fromEntries(metrics.map(field=>{
          const values=keys.map(k=>brand.records.get(k)[field]);
          return [field,values.every(Number.isFinite)?values.reduce((a,b)=>a+Math.round(b*100),0)/100:null];
        }));
      }
      for(const [key,keys] of quarterMonths){
        const row=total(keys);
        if(row)records.set(key,{...row,prior:total(keys.map(previous))});
      }
      result.set(name,{category:brand.category,records});
    }
    return result;
  }
  async function days(){
    const result=new Map();
    await Promise.all([...quarterMonths.keys()].map(async key=>{
      const res=await fetch('data/douyin-daily/'+key+'.json.gz');
      if(!res.ok)throw Error('读取日度记录失败');
      const bytes=await res.arrayBuffer();
      const stream=new Blob([bytes]).stream();
      const raw=new Uint8Array(bytes)[0]===31?stream.pipeThrough(new DecompressionStream('gzip')):stream;
      const rows=await new Response(raw).json();
      for(const [name,dates] of Object.entries(rows)){
        if(!result.has(name))result.set(name,{category:monthly.get(name).category,records:new Map()});
        for(const [day,values] of Object.entries(dates)){
          result.get(name).records.set(day,Object.fromEntries(metrics.map((field,i)=>[field,values[i]==null?null:Number(values[i])])));
        }
      }
    }));
    return result;
  }
  async function configure(next,preferred,anchor,range){
    const board=$('board');
    board.inert=true;board.setAttribute('aria-busy','true');
    $('message').hidden=false;$('message').textContent='正在读取销售记录…';
    try{
      const dataset=next==='day'?await (dailyPromise??=days()):next==='quarter'?quarters():monthly;
      frequency=next;brands=dataset;
      months=new Set([...brands.values()].flatMap(b=>[...b.records.keys()]).sort());
      const periods=[...months].reverse();
      const parts=next==='quarter'?quarterMonths.get(periods[0]):null;
      const partial=parts&&parts.length<3;
      const categories=new Set([...brands.values()].map(b=>b.category));
      SiteUI.asOf($('coverage'),partial?parts.at(-1):periods[0],[
        partial?label(periods[0])+' · 非完整季度':'',brands.size+' 个样本品牌',categories.size+' 个品类'
      ]);
      $('month').replaceChildren(...periods.map(t=>option(label(t),t)));
      if(anchor){
        const target=next==='quarter'?quarter(anchor):next==='month'?anchor.slice(0,7):anchor;
        $('month').value=periods.find(t=>t<=target)||periods.at(-1);
      }
      const name={day:'日度',month:'月度',quarter:'季度'}[next];
      $('frequency').value=next;$('trend-title').textContent=name+'走势';$('detail-title').textContent=name+'明细与导出';
      const unit={day:'天',month:'个月',quarter:'个季度'}[next];
      const sizes={day:[30,90],month:[12,18,24],quarter:[4,8]}[next];
      $('range').replaceChildren(...sizes.map(n=>option('近'+n+unit,n)),option('全部','all'));
      $('range').value=[...$('range').options].some(o=>o.value===range)?range:String(next==='month'?18:sizes[0]);
      selectBrand(preferred);board.hidden=false;render();
    }catch(error){
      dailyPromise=null;$('frequency').value=frequency;$('message').textContent='数据读取失败。';
      cell($('message'),'button','重试').onclick=()=>configure(next,preferred,anchor,range);
    }finally{board.inert=false;board.removeAttribute('aria-busy');}
  }
  async function start(){
    try{
      $('brand-search').oninput=()=>{filterRanking();$('ranking').closest('.scroll').scrollTop=0;};
      $('brand-search').onkeydown=event=>{
        if(event.isComposing)return;
        if(event.key==='Escape'){$('brand-search').value='';filterRanking();}
        if(event.key==='Enter')$('ranking').querySelector('tr:not([hidden]) button')?.click();
      };
      fetch('scripts/online-brand-icons.json').then(r=>r.ok?r.json():{}).then(icons=>{
        brandIcons=icons;
        document.querySelectorAll('.brand-icon').forEach(icon=>icon.replaceWith(brandIcon(icon.dataset.brand)));
      }).catch(()=>{});
      const [sales,groups]=await Promise.all([
        SiteUI.request('data/douyin-brand-monthly.csv','text'),
        SiteUI.request('data/douyin-brand-companies.json','json')
      ]);
      for(const [company,names] of Object.entries(groups)){
        for(const name of names)companyByBrand.set(name,company);
      }
      read(sales);
      monthly=brands;
      for(const m of [...months].sort()){
        const q=quarter(m);
        if(!quarterMonths.has(q))quarterMonths.set(q,[]);
        quarterMonths.get(q).push(m);
      }
      const categories=[...new Set([...brands.values()].map(b=>b.category))].sort();

      $('category').replaceChildren(option('全部品类',''),...categories.map(x=>option(x)));
      if([...$('money-unit').options].some(o=>o.value===params.get('unit')))$('money-unit').value=params.get('unit');
      $('money-unit').onchange=()=>{selectBrand($('brand').value);render();};
      for(const id of ['category','metric','frequency','rank-by']){
        if([...$(id).options].some(o=>o.value===params.get(id)))$(id).value=params.get(id);
      }
      updateCompanies(params.get('company'));
      function endDate(t){
        if(!t)return null;
        const month=quarterMonths.get(t)?.at(-1)||t;
        if(month.length===10)return month;
        if(!/^\d{4}-\d{2}$/.test(month))return null;
        return new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10);
      }
      await configure($('frequency').value,params.get('brand'),endDate(params.get('month')),params.get('range'));
      $('frequency').onchange=()=>configure($('frequency').value,$('brand').value,endDate($('month').value),$('range').value);
      $('category').onchange=()=>{updateCompanies($('company').value);selectBrand($('brand').value);render();};
      for(const id of ['company','brand','month','rank-by'])$(id).onchange=()=>{selectBrand($('brand').value);render();};
      for(const id of ['metric','range'])$(id).onchange=render;
    }catch(error){console.error(error);$('message').hidden=false;$('message').textContent='数据读取失败。';cell($('message'),'button','重试').onclick=()=>location.reload();}
  }
  start();
})();
