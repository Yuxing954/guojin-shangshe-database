(function(){
  'use strict';
  const pages={hotel:'hotel-dashboard.html',dutyfree:'dutyfree-dashboard.html',tourism:'cruise-dashboard.html',dining:'dining.html',travel:'travel-dashboard.html',recruitment:'recruitment.html',meituan:'meituan.html'},labels={hotel:'酒店',dutyfree:'免税',gold:'黄金',tourism:'三峡游轮',dining:'餐饮',travel:'旅游',recruitment:'企业招聘',meituan:'美团'},panels=new Map();
  const host=document.getElementById('industry-panels'),stage=document.getElementById('industry-stage'),status=document.getElementById('status'),text=document.getElementById('industry-load-text'),retry=document.getElementById('industry-load-retry'),gold=document.getElementById('gold-content');
  let active='hotel',goldState='loading',goldPending=false;const hotelViews=new Map();let hotelWarmed=false;
  const queryKeys={meituan:['mtMonth','mtSeries','mtScope','mtVersion'],recruitment:['year','range','mode','digits','month','weekly','frequency']};
  const defaults={travel:'view=domestic',tourism:'view=overview',dutyfree:'monthly'};
  const views={
    hotel:['overview','cities','structure','annual','holiday','groups','monthly'],
    dutyfree:['monthly','korea','holidays'],travel:['domestic','inbound','outbound'],tourism:['overview','audience','operators']
  };
  function normalize(id,view){
    const params=new URLSearchParams(view);
    if(queryKeys[id]){
      const clean=new URLSearchParams();
      for(const name of queryKeys[id])if(params.has(name))clean.set(name,params.get(name));
      return clean.toString();
    }
    if(id==='dining')return view;
    const key=params.get('view')||view;
    if(!views[id]?.includes(key))return defaults[id]||'';
    if(id==='dutyfree'){
      if(key!=='monthly'||!params.has('view'))return key;
      const clean=new URLSearchParams({view:key});
      for(const k of ['range','metric'])if(params.has(k))clean.set(k,params.get(k));
      return clean.toString();
    }
    return params.has('view')?view:'view='+key;
  }
  function requested(id){
    const params=new URLSearchParams(location.search);
    return normalize(id,params.get('panelSector')===id?params.get('panelView')||'':'');
  }
  function read(id,panel){
    if(panel?.state!=='ready')return panel?.initialView??requested(id);
    const url=new URL(panel.frame.contentWindow.location.href);
    return normalize(id,queryKeys[id]?url.search:url.hash.slice(1));
  }
  function route(id,view){
    const url=new URL(location.href);
    url.hash=id;
    url.searchParams.set('panelSector',id);
    if(view)url.searchParams.set('panelView',view);else url.searchParams.delete('panelView');
    return url.href;
  }
  const storageKey=id=>'industry:'+location.pathname+':'+id;
  function href(){return route(active,read(active,panels.get(active)));}
  function remember(){
    const panel=panels.get(active);
    if(panel?.state!=='ready')return;
    const view=read(active,panel),url=route(active,view);
    if(url!==location.href)history.replaceState(history.state,'',url);
    try{sessionStorage.setItem(storageKey(active),view);}catch{}
  }
  function navigate(id){
    if(!Object.hasOwn(pages,id)||id===active)return;
    // Save the outgoing entry before creating the next one, including unchanged-height filters.
    remember();
    let view='';
    if(panels.has(id))view=read(id,panels.get(id));
    else try{view=sessionStorage.getItem(storageKey(id))||'';}catch{}
    history.pushState(history.state,'',route(id,normalize(id,view)));
  }
  function paint(){
    const state=active==='gold'?goldState:panels.get(active)?.state||'loading',ready=state==='ready';
    stage.dataset.state=state;stage.setAttribute('aria-busy',String(!ready));status.hidden=ready;
    text.textContent=state==='error'?'数据暂时无法读取，请重试。':'正在读取数据…';retry.hidden=state!=='error';
    status.querySelector('.industry-loading-mark').hidden=state==='error';
  }
  retry.onclick=()=>{if(active==='gold'){location.reload();return;}panels.get(active)?.load(true);};
  function show(id){
    const view=requested(id),cached=panels.get(id);
    if(cached&&read(id,cached)!==view){
      // The monthly dashboard restores its own history in the parent's popstate handler.
      const monthly=value=>id==='hotel'&&new URLSearchParams(value).get('view')==='monthly';
      if(active===id&&monthly(view)&&monthly(read(id,cached)))return;
      // Back/forward may target an older snapshot than the most recently cached iframe.
      clearTimeout(cached.timer);cached.wrap.remove();panels.delete(id);
      if(id==='hotel'){
        hotelViews.forEach(panel=>clearTimeout(panel.timer));hotelViews.clear();hotelWarmed=false;
      }
    }
    active=id;gold.hidden=id!=='gold';host.hidden=!pages[id];panels.forEach((p,key)=>p.wrap.hidden=key!==id);
    if(id==='gold'){
      if(location.hash!=='#gold')history.replaceState(history.state,'',route(id,''));
      paint();GoldDashboard.load().then(checkGold);return;
    }
    if(panels.has(id)){
      paint();remember();
      panels.get(id).frame.contentWindow.dispatchEvent(new Event('resize'));
      return;
    }
    const wrap=document.createElement('section'),frame=document.createElement('iframe');
    wrap.className='industry-panel';frame.id='panel-'+id;frame.className='industry-panel-frame';frame.setAttribute('scrolling','no');frame.dataset.state='loading';frame.title=labels[id];frame.setAttribute('aria-label',labels[id]+'数据');
    const url=new URL(pages[id],location.href);url.searchParams.set('embed','1');url.searchParams.set('v','20261213pulse');
    if(id==='hotel'&&view&&new URLSearchParams(view).get('view')==='holiday')url.pathname=url.pathname.replace('hotel-dashboard.html','hotel-holiday-dashboard.html');
    if(id==='hotel'&&view&&new URLSearchParams(view).get('view')==='groups')url.pathname=url.pathname.replace('hotel-dashboard.html','hotel-groups.html');
    if(queryKeys[id])new URLSearchParams(view).forEach((value,key)=>url.searchParams.set(key,value));
    else if(view)url.hash=view;
    const panel={wrap,frame,state:'loading',timer:null,initialView:view};
    panel.begin=()=>{clearTimeout(panel.timer);panel.state='loading';frame.dataset.state='loading';if(active===id)paint();panel.timer=setTimeout(()=>{panel.state='error';frame.dataset.state='error';if(active===id)paint();},30000);};
    panel.load=(reload=false)=>{
      panel.begin();
      if(reload&&frame.contentWindow.location.pathname===url.pathname)frame.contentWindow.location.reload();
      else frame.src=url.href;
    };
    wrap.append(frame);host.append(wrap);panels.set(id,panel);if(id==='hotel'){panel.viewKey=hotelKey(url.pathname);hotelViews.set(panel.viewKey,panel);}panel.load();
  }

  function hotelKey(path){return path.endsWith('hotel-groups.html')?'groups':path.endsWith('hotel-holiday-dashboard.html')?'holiday':'weekly';}
  function hotelFrame(key,view){
    if(hotelViews.has(key))return hotelViews.get(key);
    const current=panels.get('hotel'),frame=document.createElement('iframe'),url=new URL(key==='groups'?'hotel-groups.html':key==='holiday'?'hotel-holiday-dashboard.html':'hotel-dashboard.html',location.href);
    url.searchParams.set('embed','1');url.searchParams.set('v','20261213pulse');url.hash='view='+view;
    frame.className='industry-panel-frame';frame.setAttribute('scrolling','no');frame.title=key==='groups'?'酒店集团':key==='holiday'?'酒店假期数据':'酒店经营数据';frame.id='panel-hotel-'+key;
    frame.style.cssText='position:absolute;top:0;left:0;width:100%;visibility:hidden;pointer-events:none';frame.setAttribute('aria-hidden','true');frame.inert=true;
    const panel={wrap:current.wrap,frame,state:'loading',timer:null,viewKey:key,initialView:'view='+view};
    panel.begin=()=>{clearTimeout(panel.timer);panel.state='loading';frame.dataset.state='loading';if(panels.get('hotel')===panel&&active==='hotel')paint();panel.timer=setTimeout(()=>{panel.state='error';frame.dataset.state='error';if(panels.get('hotel')===panel&&active==='hotel')paint();},30000);};
    panel.load=(reload=false)=>{panel.begin();if(reload)frame.contentWindow.location.reload();else frame.src=url.href;};
    current.wrap.style.position='relative';current.wrap.append(frame);hotelViews.set(key,panel);panel.load();return panel;
  }
  function warmHotel(){
    if(hotelWarmed)return;hotelWarmed=true;
    for(const [key,view] of [['weekly','overview'],['groups','groups'],['holiday','holiday']])hotelFrame(key,view);
  }
  function selectHotel(view){
    const key=['groups','holiday'].includes(view)?view:'weekly',next=hotelFrame(key,view);
    hotelViews.forEach(panel=>{const selected=panel===next;panel.frame.id=selected?'panel-hotel':'panel-hotel-'+panel.viewKey;
      Object.assign(panel.frame.style,{position:selected?'relative':'absolute',top:'0',left:'0',width:'100%',visibility:selected?'visible':'hidden',pointerEvents:selected?'auto':'none'});
      panel.frame.inert=!selected;panel.frame.setAttribute('aria-hidden',String(!selected));
    });
    panels.set('hotel',next);
    if(key==='weekly'){try{const win=next.frame.contentWindow,params=new URLSearchParams(win.location.hash.slice(1));params.set('view',view);win.history.replaceState(null,'','#'+params);win.dispatchEvent(new CustomEvent('hotel:switch-view',{detail:view}));}catch{}}
    try{next.frame.contentWindow.dispatchEvent(new Event('resize'));}catch{}
    if(active==='hotel')paint();
    if(active==='hotel')remember();
  }

  addEventListener('message',event=>{
    if(event.origin!==location.origin||!event.data)return;
    const entry=[...panels.entries(),...[...hotelViews.values()].map(p=>['hotel',p])].find(([,p])=>p.frame.contentWindow===event.source);if(!entry)return;
    const current=active===entry[0]&&panels.get(active)===entry[1];
    if(event.data.type==='industry-view'){if(current)remember();return;}
    if(event.data.type==='hotel-view'){if(current&&active==='hotel'&&views.hotel.includes(event.data.view))selectHotel(event.data.view);return;}
    if(event.data.type!=='industry-panel')return;
    const [id,panel]=entry,data=event.data;
    if(data.state==='loading'&&data.navigation){panel.begin();return;}
    const height=Number(data.height);if(Number.isFinite(height)&&height>0&&height<100000)panel.frame.style.height=Math.ceil(height)+'px';
    if(['ready','error'].includes(data.state)){clearTimeout(panel.timer);if(data.state==='ready'&&!data.layoutReady){if(panel.state!=='ready'){panel.state='loading';panel.frame.dataset.state='loading';}}else{panel.state=data.state;panel.frame.dataset.state=data.state;}if(active===id&&panels.get(id)===panel)paint();if(id==='hotel'&&data.state==='ready'&&data.layoutReady)setTimeout(warmHotel,0);}
    // Layout messages alone never dismiss the loader or overwrite a saved view.
    if(current&&data.state==='ready'&&data.layoutReady&&typeof data.view==='string')remember();
  });
  function checkGold(){
    goldPending=false;
    const error=gold.querySelector('#load-error'),dashboard=gold.querySelector('#dashboard'),next=error&&!error.hidden?'error':dashboard&&!dashboard.hidden?'ready':'loading';
    if(next===goldState)return;
    requestAnimationFrame(()=>{requestAnimationFrame(()=>{goldState=next;if(active==='gold')paint();});});
  }
  new MutationObserver(()=>{if(!goldPending){goldPending=true;requestAnimationFrame(checkGold);}}).observe(gold,{subtree:true,childList:true,attributes:true,characterData:true});
  window.IndustryPanels={show,navigate,href};
})();



