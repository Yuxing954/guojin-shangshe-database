(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  let brands=new Map(), months=new Set(), frequency="month";
  let monthly, dailyPromise;
  const quarterMonths=new Map();
  const metrics=['销量','销售额','品牌号销售额','商家号销售额','达人号销售额','商品卡销售额'];
  const channels=metrics.slice(2);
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
  function growth(map,m,field){
    const a=map.get(m)?.[field],b=priorRow(map,m)?.[field];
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
  function selectBrand(preferred){
    const category=$('category').value,month=$('month').value;
    const available=[...brands].filter(([,b])=>(!category||category===b.category)&&b.records.has(month));
    available.sort((a,b)=>(b[1].records.get(month)['销售额']??-1)-(a[1].records.get(month)['销售额']??-1));
    $('brand').replaceChildren(...available.map(([name])=>option(name)));
    if(available.some(([name])=>name===preferred))$('brand').value=preferred;
    const rank=document.createDocumentFragment();
    for(const [name,b] of available){
      const amount=b.records.get(month)['销售额'];if(amount==null)continue;
      const tr=document.createElement('tr');tr.classList.toggle('selected',name===$('brand').value);
      const button=cell(cell(tr,'td',''),'button',name);
      button.onclick=()=>{selectBrand(name);render();};
      cell(tr,'td',fmt(amount/10000));rank.append(tr);
    }
    $('ranking').replaceChildren(rank);
  }
  function render(){
    const name=$('brand').value,m=$('month').value,b=brands.get(name);
    const detail=document.querySelector('.online .detail');detail.hidden=!b;
    $('message').hidden=!!b;
    if(!b)$('message').textContent='所选品类在该期间暂无记录。';
    SiteUI.save({frequency,category:$('category').value,brand:name,month:m,range:$('range').value,metric:$('metric').value});
    if(!b)return;
    const map=b.records,row=map.get(m),amount=row['销售额'],volume=row['销量'];
    $('brand-title').textContent=name;$('period').textContent=b.category+' · '+label(m);
    const prior=priorRow(map,m);
    const price=volume>0&&amount!=null?amount/volume:null;
    const oldPrice=prior?.['销量']>0&&prior['销售额']!=null?prior['销售额']/prior['销量']:null;
    $('kpis').replaceChildren();
    for(const [title,v,d,g] of [['销售额（万元）',amount==null?null:amount/10000,2,growth(map,m,'销售额')],['销量（万件）',volume==null?null:volume/10000,2,growth(map,m,'销量')],['均价（元/件）',price,2,price!=null&&oldPrice>0?(price/oldPrice-1)*100:null]]){
      const k=document.createElement('div');cell(k,'small',title);cell(k,'strong',fmt(v,d));cell(k,'span','同比 '+pct(g));$('kpis').append(k);
    }
    const metric=$('metric').value,dates=filteredMonths(map),unit=metric==='销量'?'万件':'万元';
    const points=dates.map(t=>({period:short(t),x:Date.parse(frequency==='day'?t:(frequency==='quarter'?quarterMonths.get(t)[0]:t)+'-01'),value:map.get(t)?.[metric]==null?null:map.get(t)[metric]/10000,change:growth(map,t,metric)}));
    SiteCharts.drawPaired($('trend'),points,{name,mode:'combo',unit,changeLabel:'同比',changeUnit:'%',precision:2,changePrecision:1});
    $('channels').replaceChildren();
    for(const field of channels){
      const val=row[field],share=val!=null&&amount>0?100*val/amount:null;
      const line=document.createElement('div');cell(line,'span',field.replace('销售额',''));
      cell(cell(line,'i',''),'b','').style.width=(share||0)+'%';
      cell(line,'span',val==null?'—':fmt(val/10000)+'万元');cell(line,'span',share==null?'—':fmt(share,1)+'%');$('channels').append(line);
    }
    $('history').replaceChildren(...dates.slice().reverse().map(t=>{
      const tr=document.createElement('tr'),r=map.get(t);
      for(const value of [label(t),fmt(r?.['销售额']),fmt(r?.['销量'],0),pct(growth(map,t,'销售额'))])cell(tr,'td',value);
      return tr;
    }));
    $('download').onclick=()=>{
      const data=[['品类','品牌','期间','销量（件）','销售额（元）',...channels.map(k=>k+'（元）'),'销售额同比（%）'],...dates.map(t=>[b.category,name,label(t),...metrics.map(k=>map.get(t)?.[k]),growth(map,t,'销售额')])];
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
      $('month').replaceChildren(...periods.map(t=>option(label(t),t)));
      if(anchor){
        const target=next==='quarter'?quarter(anchor):next==='month'?anchor.slice(0,7):anchor;
        $('month').value=periods.find(t=>t<=target)||periods.at(-1);
      }
      const name={day:'日度',month:'月度',quarter:'季度'}[next];
      $('frequency').value=next;$('trend-title').textContent=name+'走势';$('detail-title').textContent=name+'明细与导出';
      const unit={day:'天',month:'个月',quarter:'个季度'}[next];
      const sizes={day:[30,90],month:[12,24],quarter:[4,8]}[next];
      $('range').replaceChildren(...sizes.map(n=>option('近'+n+unit,n)),option('全部','all'));
      if([...$('range').options].some(o=>o.value===range))$('range').value=range;
      selectBrand(preferred);board.hidden=false;render();
    }catch(error){
      dailyPromise=null;$('frequency').value=frequency;$('message').textContent='数据读取失败。';
      cell($('message'),'button','重试').onclick=()=>configure(next,preferred,anchor,range);
    }finally{board.inert=false;board.removeAttribute('aria-busy');}
  }
  async function start(){
    try{
      read(await SiteUI.request('data/douyin-brand-monthly.csv','text'));
      monthly=brands;
      for(const m of [...months].sort()){
        const q=quarter(m);
        if(!quarterMonths.has(q))quarterMonths.set(q,[]);
        quarterMonths.get(q).push(m);
      }
      const categories=[...new Set([...brands.values()].map(b=>b.category))].sort();
      $('coverage').textContent=brands.size+' 个样本品牌 · '+categories.length+' 个品类 · 截至 '+[...months].sort().at(-1);
      $('category').replaceChildren(option('全部品类',''),...categories.map(x=>option(x)));
      for(const id of ['category','metric','frequency']){
        if([...$(id).options].some(o=>o.value===params.get(id)))$(id).value=params.get(id);
      }
      function endDate(t){
        if(!t)return null;
        const month=quarterMonths.get(t)?.at(-1)||t;
        if(month.length===10)return month;
        if(!/^\d{4}-\d{2}$/.test(month))return null;
        return new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10);
      }
      await configure($('frequency').value,params.get('brand'),endDate(params.get('month')),params.get('range'));
      $('frequency').onchange=()=>configure($('frequency').value,$('brand').value,endDate($('month').value),$('range').value);
      for(const id of ['category','brand','month'])$(id).onchange=()=>{selectBrand($('brand').value);render();};
      for(const id of ['metric','range'])$(id).onchange=render;
    }catch(error){console.error(error);$('message').hidden=false;$('message').textContent='数据读取失败。';cell($('message'),'button','重试').onclick=()=>location.reload();}
  }
  start();
})();
