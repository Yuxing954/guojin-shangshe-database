(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const brands=new Map(), months=new Set();
  const metrics=['销量','销售额','品牌号销售额','商家号销售额','达人号销售额','商品卡销售额'];
  const channels=metrics.slice(2);
  const params=new URLSearchParams(location.search);
  const fmt=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
  const pct=v=>Number.isFinite(v)?(v>0?'+':'')+fmt(v,1)+'%':'—';
  const short=m=>m.slice(2,4)+'M'+Number(m.slice(5));
  const previous=m=>(Number(m.slice(0,4))-1)+m.slice(4);
  const option=(name,value=name)=>new Option(name,value);
  function cell(parent,tag,value){
    const node=document.createElement(tag);node.textContent=value;parent.append(node);return node;
  }
  function growth(map,m,field){
    const a=map.get(m)?.[field],b=map.get(previous(m))?.[field];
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
    const periods=[...months].filter(m=>m<=end&&m>=[...map.keys()][0]).sort();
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
    if(!b)$('message').textContent='所选品类在该月暂无记录。';
    SiteUI.save({category:$('category').value,brand:name,month:m,range:$('range').value,metric:$('metric').value});
    if(!b)return;
    const map=b.records,row=map.get(m),amount=row['销售额'],volume=row['销量'];
    $('brand-title').textContent=name;$('period').textContent=b.category+' · '+m;
    const prior=map.get(previous(m));
    const price=volume>0&&amount!=null?amount/volume:null;
    const oldPrice=prior?.['销量']>0&&prior['销售额']!=null?prior['销售额']/prior['销量']:null;
    $('kpis').replaceChildren();
    for(const [title,v,d,g] of [['销售额（万元）',amount==null?null:amount/10000,2,growth(map,m,'销售额')],['销量（万件）',volume==null?null:volume/10000,2,growth(map,m,'销量')],['均价（元/件）',price,2,price!=null&&oldPrice>0?(price/oldPrice-1)*100:null]]){
      const k=document.createElement('div');cell(k,'small',title);cell(k,'strong',fmt(v,d));cell(k,'span','同比 '+pct(g));$('kpis').append(k);
    }
    const metric=$('metric').value,dates=filteredMonths(map),unit=metric==='销量'?'万件':'万元';
    const points=dates.map(t=>({period:short(t),x:Date.parse(t+'-01'),value:map.get(t)?.[metric]==null?null:map.get(t)[metric]/10000,change:growth(map,t,metric)}));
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
      for(const value of [t,fmt(r?.['销售额']),fmt(r?.['销量'],0),pct(growth(map,t,'销售额'))])cell(tr,'td',value);
      return tr;
    }));
    $('download').onclick=()=>{
      const data=[['品类','品牌','月份','销量（件）','销售额（元）',...channels.map(k=>k+'（元）'),'销售额同比（%）'],...dates.map(t=>[b.category,name,t,...metrics.map(k=>map.get(t)?.[k]),growth(map,t,'销售额')])];
      const csv=data.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));a.download=name+'_'+dates[0]+'_'+m+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    };
  }
  async function start(){
    try{
      read(await SiteUI.request('data/douyin-brand-monthly.csv','text'));
      const periods=[...months].sort().reverse(),categories=[...new Set([...brands.values()].map(b=>b.category))].sort();
      $('coverage').textContent=brands.size+' 个样本品牌 · '+categories.length+' 个品类 · 截至 '+periods[0];
      $('category').replaceChildren(option('全部品类',''),...categories.map(x=>option(x)));
      $('month').replaceChildren(...periods.map(x=>option(x)));
      for(const id of ['month','category','range','metric']){
        if([...$(id).options].some(o=>o.value===params.get(id)))$(id).value=params.get(id);
      }
      selectBrand(params.get('brand'));$('board').hidden=false;render();
      for(const id of ['category','brand','month'])$(id).onchange=()=>{selectBrand($('brand').value);render();};
      for(const id of ['metric','range'])$(id).onchange=render;
    }catch(error){console.error(error);$('message').hidden=false;$('message').textContent='数据读取失败。';cell($('message'),'button','重试').onclick=()=>location.reload();}
  }
  start();
})();
