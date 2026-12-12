(function(root){
  'use strict';
  const navigation=[['industry','boards.html?scope=industry','行业数据','chart'],['online','online.html','线上数据','store'],['macro','macro.html?view=indicators','宏观数据','globe'],['companies','boards.html?scope=companies','重点公司','building'],['research','research.html','市场观点','document'],['quotes','quotes.html','实时行情','trend']];
  const boardGroups = [
    ['industry','酒店与出行','industry.html',[['酒店','hotel','RevPAR ADR OCC 饭店协会'],['旅游','travel','出入境'],['三峡游轮','tourism','游轮客运']]],
    ['industry','消费与服务','industry.html',[['免税','dutyfree','海南 韩国'],['餐饮','dining','餐饮消费'],['美团','meituan','外卖 闪购 小象超市'],['企业招聘','recruitment','人力资源']]],
    ['companies','国内酒店','company-database.html',[['锦江酒店','jinjiang'],['首旅酒店','btg','如家'],['华住集团','hworld','华住 H World'],['亚朵集团','atour'],['国内酒店同业对比','domestic-comparison','国内酒店同行比较 锦江 首旅 华住 亚朵','company-database.html?peers=jinjiang,btg,hworld,atour']]],
    ['companies','海外酒店','overseas-hotels.html',[['万豪国际','marriott'],['希尔顿','hilton'],['凯悦酒店','hyatt'],['洲际酒店集团','ihg'],['海外酒店同业对比','overseas-comparison','海外酒店同行比较 万豪 希尔顿 凯悦 洲际','overseas-hotels.html?peers=marriott,hilton,hyatt,ihg']]]
  ];
  function boardHref(type,path,id,href){return href ?? (type==='industry'?path+'?panelSector='+id+'#'+id:path+'?company='+id);}
  const pages={
    'index.html':['home','研究工作台'],
    'meituan.html':['industry','美团'],'recruitment.html':['industry','企业招聘'],
    'online.html':['online','抖音品牌销售'],
    'boards.html':['tools','看板导航'],
    'refresh.html':['tools','更新看板'],
    'company-history.html':['companies','公司历史库'],
    'tools.html':['tools','投研工具'],
    'database-qr.html':['tools','数据库二维码'],
    'dividend-product.html':['tools','红利资产股息率跟踪'],
    'retail-monthly-product.html':['tools','社零月度产品'],
    'cpi-monthly-product.html':['tools','CPI月度产品'],
    'daily.html':['daily','国金商社日报'],
    'overseas-hotels.html':['companies','海外酒店'],
    'overseas-hotel-comparison.html':['companies','海外酒店公司对比'],
    'domestic-hotel-comparison.html':['companies','国内酒店公司对比'],
    'data-notes.html':['tools','数据来源与说明'],
    'travel-dashboard.html':['industry','旅游'],'cruise-dashboard.html':['industry','三峡游轮'],'industry.html':['industry','行业数据'],'dining.html':['industry','餐饮'],'hotel-groups.html':['industry','酒店集团'],'hotel-dashboard.html':['industry','酒店'],'hotel-holiday-dashboard.html':['industry','酒店假期数据'],'dutyfree-dashboard.html':['industry','免税'],'gold-jewelry.html':['industry','黄金'],
    'national-retail.html':['macro','全国社零'],'regional-retail.html':['macro','地方社零'],'macro.html':['macro','核心指标'],'company-database.html':['companies','重点公司数据库'],'companies.html':['quotes','覆盖池'],'earnings.html':['tools','财报日历'],'research.html':['research','市场观点'],'search.html':['research','站内搜索'],'quotes.html':['quotes','实时行情'],'dashboard.html':['tools','数据浏览器'],'hotel-weekly-product.html':['tools','酒店周度产品']};
  const legacy={'watch-assistant':'hotel-weekly-product.html','coverage-live':'quotes.html','sec-hotel':'industry.html#hotel','sec-taxfree':'industry.html#dutyfree','sec-gold':'industry.html#gold','sec-overseas':'company-history.html?sector=消费出海','sec-dining':'industry.html#dining','sec-f':'quotes.html','consumer-focus':'quotes.html','sec-u':'quotes.html','sec-m':'research.html','sec-r':'research.html','sec-mkt':'research.html'};
  function route(key,search='',fallback=false){const target=legacy[key]||(fallback?'hotel-weekly-product.html':'');if(!target)return '';const url=new URL(target,'https://site.invalid/');for(const [k,v] of new URLSearchParams(search))url.searchParams.set(k,v);return url.pathname.slice(1)+url.search+url.hash;}
  async function request(path,format='json',timeout=15000){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);try{const response=await fetch(path,{cache:'no-cache',signal:controller.signal});if(!response.ok)throw Error('HTTP '+response.status);return format==='text'?await response.text():await response.json();}finally{clearTimeout(timer);}}
  function date(value){if(!value)return '日期未提供';if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value;const d=new Date(value);return Number.isNaN(d.getTime())?'日期未提供':new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(d);}
  function save(values){const u=new URL(location.href);for(const [k,v] of Object.entries(values)){if(v===''||v==null)u.searchParams.delete(k);else u.searchParams.set(k,String(v));}history.replaceState(null,'',u.pathname+u.search+u.hash);}
  function debounce(fn,delay=150){let timer;return (...args)=>{clearTimeout(timer);timer=setTimeout(()=>fn(...args),delay);};}

  // Metadata uses full years; compact chart labels remain independent.
  function periodLabel(value){
    const text=String(value??'').trim();let m;
    if(/^\d{4}$/.test(text))return text+'年';
    if((m=text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(\s.*)?$/)))return m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0')+(m[4]||'');
    if((m=text.match(/^(\d{4})-?W(\d{1,2})$/i)))return m[1]+'年第'+Number(m[2])+'周';
    if((m=text.match(/^(\d{4})-?Q([1-4])$/i)))return m[1]+'年第'+m[2]+'季度';
    if((m=text.match(/^(\d{4})-?H([12])$/i)))return m[1]+'年'+(m[2]==='1'?'上':'下')+'半年';
    if((m=text.match(/^(\d{4})[-/M](\d{1,2})$/i)))return m[1]+'年'+Number(m[2])+'月';
    return text;
  }
  function asOf(element,value,details=[],label='数据截至'){
    if(!element)return;
    const doc=element.ownerDocument,span=(className,text)=>{const e=doc.createElement('span');e.className=className;e.textContent=text;return e;};
    element.classList.add('dashboard-asof');
    const primary=span('dashboard-asof-primary','');
    primary.append(span('dashboard-asof-label',label),span('dashboard-asof-value',periodLabel(value)||'暂无数据'));
    const nodes=[primary],notes=details.filter(v=>v!==null&&v!==undefined&&v!=='');
    if(notes.length){
      const group=span('dashboard-asof-details','');
      // Narrow views keep the same first line even for long source notes.
      if(element.id&&(element.id==='asof'||notes.length>1)){
        const toggle=element.querySelector('.dashboard-asof-toggle')||doc.createElement('button');
        toggle.type='button';toggle.className='dashboard-asof-toggle';toggle.textContent=element.id==='asof'?'口径':'详情';
        group.id=element.id+'-notes';
        toggle.setAttribute('aria-controls',group.id);
        toggle.setAttribute('aria-expanded',toggle.getAttribute('aria-expanded')||'false');
        toggle.onclick=()=>toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
        nodes.push(toggle);
      }
      for(const detail of notes)group.append(span('dashboard-asof-detail',periodLabel(detail)));
      nodes.push(group);
    }
    element.replaceChildren(...nodes);
  }
  // Miniature history is decorative; exact values and units remain in the linked chart.
  function historyMark(card,values){
    card.querySelector('.site-history-mark')?.remove();
    const series=values.slice(-24),valid=series.filter(Number.isFinite);
    if(valid.length<2)return;
    const lo=Math.min(...valid),span=Math.max(...valid)-lo;
    let path='',pen='M',last;
    series.forEach((n,i)=>{
      if(!Number.isFinite(n)){pen='M';return;}
      const x=3+98*i/(series.length-1),y=span?34-29*(n-lo)/span:20;
      path+=pen+x.toFixed(1)+' '+y.toFixed(1);pen='L';last=[x,y];
    });
    card.insertAdjacentHTML('beforeend','<svg class="site-history-mark" viewBox="0 0 104 40" aria-hidden="true" focusable="false"><path d="'+path+'" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"/><circle cx="'+last[0]+'" cy="'+last[1]+'" r="3" fill="currentColor"/></svg>');
  }
  const api={historyMark,navigation,pages,boardGroups,boardHref,route,request,date,save,debounce,periodLabel,asOf};if(typeof module==='object'&&module.exports)module.exports=api;else root.SiteUI=api;
})(typeof window==='object'?window:globalThis);

