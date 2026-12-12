(function(){
  'use strict';
  const $=id=>document.getElementById(id),esc=SiteData.esc,M=DiningModel;let data;
  const params=new URLSearchParams(location.hash.slice(1));
  const region=$('matrix-scroll'),table=$('matrix'),locator=$('brand-focus');
  const viewport=window.frameElement?window.parent:window;
  let selected=params.get('brand')||'';
  function state(){return {category:$('category').value,year:$('year').value,holidays:$('holidays').checked};}
  function tone(r){return !r?'missing':r.value!==null?r.value===100?'flat':r.value>100?'positive':'negative':/预计/.test(r.raw)?'estimate':'qualitative';}
  function detail(r,b){if(!r)return '';const labels=[r.periodTag,r.metric&&r.metric!==b.metric?r.metric:null,r.sourcePeriodLabel?'原图合并期间':null].filter(Boolean);return labels.length?'<small>'+esc(labels.join(' · '))+'</small>':'';}
  function cellContent(record, brand){
    const value = esc(record.raw);
    const context = detail(record,brand);
    if (record.period !== data.latestPeriod || !record.commentary) return '<span>'+value+'</span>'+context;
    return '<details class="dining-cell-detail"><summary>'+value+'</summary>'+
      '<p class="dining-cell-note">'+esc(record.commentary)+'</p></details>'+context;
  }
  function renderMonthlySummary(filters, rows){
    const latest = rows.find(period=>period.id===data.latestPeriod);
    const summary = $('monthly-summary');
    summary.hidden = filters.category !== 'all' || !latest?.summary;
    summary.textContent = summary.hidden ? '' : latest.label+' · '+latest.summary;
  }
  function save(){
    const p=new URLSearchParams(state());
    if(selected)p.set('brand',selected);
    if(window.DiningResearch?.tab&&DiningResearch.tab!=='brand')p.set('tab',DiningResearch.tab);
    history.replaceState(null,'','#'+p);
    if(viewport!==window)viewport.postMessage({type:'industry-view'},location.origin);
  }
  function locate(){
    const header=table.tHead.rows[0],target=header.cells[locator.selectedIndex];
    if(!target||!locator.value){region.scrollLeft=0;return;}
    const frozen=header.cells[0].offsetWidth;
    const visible=Math.max(1,Math.floor((region.clientWidth-frozen)/target.offsetWidth));
    const first=header.cells[Math.max(1,locator.selectedIndex-Math.floor((visible-1)/2))];
    region.scrollLeft+=first.getBoundingClientRect().left-region.getBoundingClientRect().left-region.clientLeft-frozen;
  }
  function selectBrand(id){
    locator.value=id;
    if(locator.selectedIndex<0)locator.selectedIndex=0;
    selected=locator.value;
    locator.options[0].textContent=selected?'取消定位':'定位品牌';
    for(const cell of table.querySelectorAll('[data-brand]')){
      const active=cell.dataset.brand===selected;
      cell.classList.toggle('brand-highlight',active);
      if(cell.tagName==='TH')cell.querySelector('button').setAttribute('aria-pressed',String(active));
    }
    $('brand-prev').disabled=locator.selectedIndex===1;
    $('brand-next').disabled=locator.selectedIndex===locator.options.length-1;
    locate();save();trend();
  }
  locator.onchange=()=>selectBrand(locator.value);
  $('brand-prev').onclick=()=>selectBrand(locator.options[locator.selectedIndex?locator.selectedIndex-1:locator.options.length-1].value);
  $('brand-next').onclick=()=>selectBrand(locator.options[locator.selectedIndex+1].value);
  table.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.id==='matrix-latest'){region.scrollTop=0;return;}
    const id=button.closest('th[data-brand]')?.dataset.brand;
    if(id)selectBrand(id===selected?'':id);
  });
  function scrollState(){
    const button=$('matrix-latest');
    if(!button)return;
    const scrolled=region.scrollTop>table.tHead.offsetHeight;
    if(button.hidden===!scrolled)return;
    button.hidden=!scrolled;
    button.previousElementSibling.hidden=scrolled;
  }
  region.addEventListener('scroll',scrollState,{passive:true});
  // An embedded document expands to its content. Size the scrolling area against the outer viewport.
  function fitTable(){
    region.style.maxHeight=Math.max(280,Math.min(760,Math.round(viewport.innerHeight*.64)))+'px';
  }
  viewport.addEventListener('resize',fitTable);
  window.addEventListener('pagehide',event=>{if(!event.persisted)viewport.removeEventListener('resize',fitTable);});
  fitTable();
  new ResizeObserver(()=>{if(region.clientWidth&&selected)locate();}).observe(region);
  const brandChart=$('trend-brand');
  function trend(){
    const f=M.filtered(data,state()),groups=new Map();
    for(const r of f.records){
      if(r.scope!=='month'||r.period!==r.periodEnd||!Number.isFinite(r.value)||r.unit!=='%')continue;
      const b=f.brands.find(x=>x.id===r.brandId),label=b.name+' · '+M.metric(data,r,b);
      if(!groups.has(label))groups.set(label,{brand:b.id,months:new Map()});
      groups.get(label).months.set(r.period,r);
    }
    const choices=[...groups].sort((a,b)=>b[1].months.size-a[1].months.size);
    const prev=brandChart.value;
    brandChart.replaceChildren(...choices.map(([label])=>new Option(label,label)));
    brandChart.hidden=!choices.length;
    if(!choices.length){$('brand-curve').textContent='当前业态和年份没有可绘制的单月数值。';return;}
    const selectedLabel=choices.find(([,group])=>group.brand===selected)?.[0];
    if(selectedLabel)brandChart.value=selectedLabel;
    else if(groups.has(prev))brandChart.value=prev;
    function draw(){
      const records=groups.get(brandChart.value).months;
      const points=f.rows.filter(p=>p.kind==='month').reverse().map(p=>({period:p.id,value:records.get(p.id)?.value??null}));
      SiteCharts.drawPaired($('brand-curve'),points,{name:brandChart.value,unit:'%',mode:'value',precision:1,valueStyle:'bar',source:'餐饮经营跟踪 · '+brandChart.value});
    }
    brandChart.onchange=draw;draw();
  }
  function render(){const s=state(),f=M.filtered(data,s);
    renderMonthlySummary(s,f.rows);
    locator.replaceChildren(new Option('定位品牌',''),...f.brands.map(b=>new Option(b.name,b.id)));
    const headings=f.brands.map(b=>'<th scope="col" data-brand="'+esc(b.id)+'"><button type="button" title="定位'+esc(b.name)+'">'+esc(b.name)+'<small>'+esc(b.metric.replace('原表同店口径','同店'))+'</small></button></th>');
    const rows=f.rows.map(p=>{
      const cells=f.brands.map(b=>{
        const r=M.cell(data,b.id,p.index),brand=' data-brand="'+esc(b.id)+'"';
        if(!r)return '<td'+brand+' class="missing">—</td>';
        const covered=f.rows.filter(x=>x.index>=r.startRow&&x.index<=r.endRow);
        if(covered[0].index!==p.index)return '';
        const heat=r.scope==='month'&&Number.isFinite(r.value)&&r.period===r.periodEnd?' style="--heat:'+Math.min(.28,.06+Math.abs(r.value-100)*.011)+'"':'';
        return '<td'+brand+heat+' rowspan="'+covered.length+'" class="'+tone(r)+'" title="'+esc((r.sourcePeriodLabel||r.periodLabel).replace('（原图合并）',''))+'">'+cellContent(r,b)+'</td>';
      });
      return '<tr class="'+(p.kind==='holiday'?'holiday':'')+'"><th scope="row">'+esc(p.label)+'</th>'+cells.join('')+'</tr>';
    });
    table.innerHTML='<thead><tr><th scope="col" aria-label="期间"><span>期间</span><button id="matrix-latest" type="button" hidden>回到最新</button></th>'+headings.join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody>';
    region.scrollTop=0;selectBrand(selected);
  }
  async function load(){ $('load-error').hidden=true;$('retry').hidden=true;$('dashboard').hidden=true;$('export').disabled=true;$('asof').textContent='正在读取餐饮数据…';try {data=await SiteData.json('data/dining/observations.json?v=20261116oct');SiteUI.asOf($('asof'),data.latestPeriod,[data.brands.length+'个品牌']);for(const id of ['category','year']){if([...$(id).options].some(o=>o.value===params.get(id)))$(id).value=params.get(id);}if(params.get('holidays')==='false')$('holidays').checked=false;$('dashboard').hidden=false;render();$('export').disabled=false;DiningResearch.start();}catch(e){$('load-error').textContent='餐饮数据读取失败，请重试。';$('load-error').hidden=false;$('retry').hidden=false;$('asof').textContent='读取失败';}}
  for(const id of ['category','year','holidays'])$(id).onchange=render;$('export').onclick=()=>SiteData.downloadCsv(M.csvRows(data,state()),'餐饮经营跟踪.csv');$('retry').onclick=load;load();
})();

