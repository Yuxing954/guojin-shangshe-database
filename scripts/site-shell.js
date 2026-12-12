(function(){
  'use strict';
  const U=SiteUI,page=location.pathname.split('/').pop()||'index.html';
  const [defaultSection,title]=U.pages[page]||['tools','研究工具'];
  const section=page==='boards.html' ? new URLSearchParams(location.search).get('scope') || defaultSection : defaultSection;
  document.body.classList.add('site-page');document.body.dataset.siteSection=section;
  if(typeof window!=='undefined'&&window.parent!==window&&new URLSearchParams(location.search).get('embed')==='1'){const main=document.querySelector('body > main,body > .wrap');if(main)main.classList.add('site-main');return;}
  const paths={chart:'M4 3v17h17M8 16v-5m5 5V6m5 10V9',globe:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18',building:'M4 21V3h12v18M16 9h4v12M8 7h4M8 11h4M8 15h4M3 21h18',calendar:'M5 5h14v16H5zM8 3v4m8-4v4M5 10h14M9 14h1m4 0h1m-6 3h1',document:'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',trend:'M3 20h18M4 15l6-6 4 3 6-8M15 4h5v5'};
  paths.store='M3 4h3l2 11h11l2-8H7M9 19h1m7 0h1';
  Object.assign(paths,{
    search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM15.5 15.5 21 21',
    star:'M12 3 14.9 9l6.6.9-4.8 4.7 1.2 6.5L12 18l-5.9 3.1 1.2-6.5-4.8-4.7L9.1 9Z',
    link:'M10.5 13.5a4.5 4.5 0 0 0 6.35 0l3-3a4.5 4.5 0 0 0-6.35-6.35l-1.75 1.7M13.5 10.5a4.5 4.5 0 0 0-6.35 0l-3 3A4.5 4.5 0 0 0 10.5 19.85l1.75-1.7',
    close:'M6 6 18 18M18 6 6 18'
  });
  const icon=key=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[key]+'"/></svg>';
  const products=[['refresh.html',U.pages['refresh.html']],['company-history.html',U.pages['company-history.html']],['earnings.html',U.pages['earnings.html']],...Object.entries(U.pages).filter(([href])=>href.endsWith('-product.html')),['tools.html',['tools','投研工具']],['database-qr.html',['tools','数据库二维码']]];
  const isProduct=products.some(([href])=>href===page);
  const productOpen=isProduct&&!['refresh.html','company-history.html'].includes(page)&&matchMedia('(min-width:761px)').matches;
  const productLinks=products.map(([href,[,label]])=>'<a href="'+href+'"'+(page===href?' aria-current="page"':'')+'><span>'+label+'</span><span aria-hidden="true">↗</span></a>').join('');
  const nav=document.querySelector('body > .site-nav')||document.createElement('aside');nav.className='site-nav';
  nav.innerHTML='<a class="site-brand" href="index.html" aria-label="国金证券 · 零售&amp;社服数据库"><img src="scripts/assets/brand/sinolink-mark.svg" width="32" height="32" alt=""><span class="site-brand-name"><b>零售&amp;社服数据库</b></span></a><nav aria-label="主要导航">'+U.navigation.map(([key,href,label,glyph])=>'<a href="'+href+'"'+(section===key?' class="current" aria-current="page"':'')+'>'+icon(glyph)+'<span>'+label+'</span></a>').join('')+'</nav><div class="site-nav-bottom"><div class="site-resource-actions"><button type="button" class="site-resource-entry'+(isProduct?' current':'')+'" id="site-products-toggle" aria-expanded="'+productOpen+'" aria-controls="site-products-panel">'+icon('building')+'<span>产品</span><span class="site-product-chevron" aria-hidden="true">⌃</span></button><a class="site-resource-entry'+(page==='daily.html'?' current':'')+'" href="daily.html"'+(page==='daily.html'?' aria-current="page"':'')+'>'+icon('document')+'<span>日报</span></a></div><div class="site-products-panel" id="site-products-panel" role="region" aria-label="全部产品"'+(productOpen?'':' hidden')+'>'+productLinks+'</div></div>';
  document.body.prepend(nav);
  const productToggle=nav.querySelector('#site-products-toggle'),productPanel=nav.querySelector('#site-products-panel');
  const setProductsOpen=open=>{productToggle.setAttribute('aria-expanded',String(open));productPanel.hidden=!open;};
  productToggle.addEventListener('click',()=>setProductsOpen(productPanel.hidden));
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!productPanel.hidden){const restore=productPanel.contains(document.activeElement);setProductsOpen(false);if(restore)productToggle.focus();}});
  document.addEventListener('click',event=>{if(!productPanel.hidden&&!productPanel.contains(event.target)&&!productToggle.contains(event.target))setProductsOpen(false);});
  const main=document.querySelector('body > main,body > .wrap,body > .main,body > .app > .main,body > .shell > .main')||document.querySelector('main');
  if(main){main.classList.add('site-main');if(!main.id)main.id='site-main';main.tabIndex=-1;main.setAttribute('aria-label',title);if(document.querySelector('.skip-link'))document.querySelector('.skip-link').href='#'+main.id;if(!document.querySelector('.skip-link')){const skip=document.createElement('a');skip.href='#'+main.id;skip.className='skip-link';skip.textContent='跳到内容';document.body.prepend(skip);}}

  // Static navigation can be rendered without a browser. The launcher needs a live document.
  if(typeof window==='undefined')return;
  // The directory, keyboard launcher and saved views all use the same routes.
  const catalog=U.boardGroups.flatMap(([group,category,path,items])=>items.map(([name,id,keywords='',href])=>({
    name,id,category,keywords,href:U.boardHref(group,path,id,href),glyph:group==='industry'?'chart':'building'
  })));
  const codes={jinjiang:'600754',btg:'600258',hworld:'HTHT 1179',atour:'ATAT',marriott:'MAR',hilton:'HLT',hyatt:'H',ihg:'IHG'};
  const sections=U.navigation.map(([id,href,name,glyph])=>({id,href,name,glyph,category:'主要栏目'}));
  const tools=Object.entries(U.pages).filter(([key,[group]])=>
    group==='tools'&&key!=='boards.html'||['company-history.html','national-retail.html','regional-retail.html','daily.html','search.html'].includes(key)
  ).map(([href,[,name]])=>({href,name,category:href.endsWith('-product.html')?'研究产品':'数据与工具',glyph:'document'}));
  const entries=[...catalog,...sections,...tools,{name:'研究工作台',category:'首页',href:'index.html',glyph:'building'}];
  let loaded=false;
  async function addResources(){
    if(loaded)return;
    loaded=true;
    try{
      const data=await U.request('data/research/resource-index.json');
      const known=new Set(entries.map(x=>x.href));
      for(const r of data.items){
        if(r.kind==='minutes'||!viewURL(r.href)||known.has(r.href)||!r.title)continue;
        known.add(r.href);
        entries.push({name:r.title,href:r.href,category:({company:'行情',views:'观点',industry:'指标'})[r.kind]||'资料',
          glyph:r.kind==='company'?'building':'document',keywords:[r.sector,r.code,r.company,...(r.aliases||[])].join(' '),extra:true});
      }
      if(dialog.open&&input.value.trim()&&!list.matches(':active'))drawOptions();
    }catch{loaded=false;}
  }
  const root=new URL('.',location.href),storageKey='sinolink:views:'+root.pathname;
  function viewURL(value){
    try{
      const url=new URL(value,root),file=url.pathname.slice(root.pathname.length);
      if(!['http:','https:'].includes(url.protocol)||url.origin!==root.origin||!url.pathname.startsWith(root.pathname)||!Object.hasOwn(U.pages,file))return;
      url.username='';url.password='';
      for(const key of [...url.searchParams.keys()])if(!(url.pathname.endsWith('/company-history.html')&&key==='code'&&/^[A-Z0-9]{1,6}\.(SH|SZ|US|HK|BJ|N|O|L|OO)$/.test(url.searchParams.get(key)))&&/token|passw|secret|credential|authorization|^auth$|api[_-]?key|signature|^code$/i.test(key))url.searchParams.delete(key);
      if(/token=|passw|secret=|authorization=|api[_-]?key=/i.test(url.hash))url.hash='';
      return url;
    }catch{return;}
  }
  function current(){
    const url=viewURL(window.IndustryPanels?.href?.()||(location.pathname.endsWith('/')?'index.html'+location.search+location.hash:location.href));
    if(!url)return;
    const p=url.searchParams,id=page==='industry.html'?url.hash.slice(1):p.get('company');
    const match=catalog.find(x=>x.id===id);
    let name=match?.name||title;
    if(page==='boards.html')name=({industry:'行业目录',companies:'公司目录'})[section]||'看板目录';
    if(page.includes('hotel')||page==='company-database.html'){
      const active=document.querySelector('.oh-categories [aria-current=page],.oh-categories [aria-pressed=true],.oh-categories .active');
      name=document.querySelector('[data-board-nav]>strong')?.textContent.trim()||name;
      name=[name,active?.textContent.trim(),p.get('to')?.replace(/^20(\d\dQ)/,'$1')].filter(Boolean).join(' · ');
    }
    if(page==='industry.html'){
      const frame=document.querySelector('iframe#panel-'+CSS.escape(id||'hotel'));
      const tab=frame?.contentDocument?.querySelector(':is(.hd-tabs,#tabs,.travel-tabs,.cruise-tabs) :is([aria-pressed=true],.active,.on)');
      if(tab)name+=' · '+tab.textContent.trim();
      const d=frame?.contentDocument,detail=d?.querySelector('#view-monthly.on #hn-metric option:checked,#domestic-period-kpis [aria-pressed=true],#core-kpis [aria-pressed=true]');
      if(detail?.getClientRects().length)name+=' · '+(detail.getAttribute('aria-label')?.replace(/^查看|趋势$/g,'')||detail.textContent.trim());
    }
    return {name:name.slice(0,48),href:url.href.slice(root.href.length)};
  }
  function saved(){
    try{
      const data=JSON.parse(localStorage.getItem(storageKey)||'[]');
      return data.filter(x=>typeof x?.name==='string'&&typeof x.href==='string'&&viewURL(x.href)).slice(0,20);
    }catch{return [];}
  }
  const shortcut=document.createElement('button');
  shortcut.type='button';shortcut.className='site-launch';shortcut.setAttribute('aria-label','快速查找看板与公司');
  shortcut.setAttribute('aria-keyshortcuts','Control+k Meta+k');shortcut.setAttribute('aria-haspopup','dialog');
  shortcut.innerHTML=icon('search')+'<span>快速查找</span><kbd>'+(/Mac/.test(navigator.platform)?'⌘ K':'Ctrl K')+'</kbd>';
  nav.querySelector('nav').before(shortcut);
  const collapse=document.createElement('button');
  collapse.type='button';collapse.className='rail-control';
  collapse.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" aria-hidden="true"><rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M9 4v16"/></svg>';
  const rail='gj:collapsed',desktop=matchMedia('(min-width:761px)');
  let compact=false;
  try{compact=localStorage.getItem(rail)==='1';}catch{}
  function setRail(){
    const small=compact&&desktop.matches;
    document.body.classList.toggle('rail-small',small);
    collapse.ariaExpanded=String(!small);
    collapse.title=small?'展开侧边栏':'收起侧边栏';
    collapse.setAttribute('aria-label',collapse.title);
    requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
  }
  collapse.onclick=()=>{compact=!compact;try{localStorage.setItem(rail,compact?'1':'0');}catch{}setRail();};
  nav.prepend(collapse);
  desktop.addEventListener('change',setRail);
  for(const link of nav.querySelectorAll('nav a,.site-resource-entry,.site-brand')){
    const label=link.getAttribute('aria-label')||link.textContent.replace('⌃','').trim();
    link.title=label;link.setAttribute('aria-label',label);
  }
  shortcut.title='快速查找';
  if(compact)setRail();else{collapse.ariaExpanded='true';collapse.title='收起侧边栏';collapse.setAttribute('aria-label',collapse.title);}
  const home=document.createElement('a');
  home.title='研究工作台';home.setAttribute('aria-label',home.title);
  home.href='index.html';home.className='desk-link';
  home.innerHTML=icon('building')+'研究工作台';
  if(page==='index.html')home.setAttribute('aria-current','page');
  shortcut.before(home);
  const desk=document.createElement('div');
  desk.className='site-views';
  const actionBar='<div class="site-view-actions"><button type="button" data-view-save>'+icon('star')+'收藏视图</button><button type="button" data-view-copy>'+icon('link')+'复制链接</button></div>';
  desk.innerHTML='<a class="site-refresh-link" href="refresh.html"'+(page==='refresh.html'?' aria-current="page"':'')+'>'+icon('calendar')+'更新看板</a>'+actionBar+'<div class="site-saved"></div>';
  nav.querySelector('.site-nav-bottom').before(desk);
  const dialog=document.createElement('dialog');
  dialog.className='site-launcher';dialog.setAttribute('aria-label','快速查找');
  dialog.innerHTML='<div class="site-searchbox">'+icon('search')+'<input type="search" role="combobox" autocomplete="off" aria-autocomplete="list" aria-expanded="true" aria-label="查找行业、公司、代码或工具" aria-controls="site-options" placeholder="查找行业、公司、代码或工具" autofocus><button type="button" aria-label="关闭">'+icon('close')+'</button></div><div id="site-options" role="listbox" aria-label="查找结果"></div><div class="site-launch-foot">'+actionBar+'<button type="button" class="site-remove-saved" hidden>移除收藏</button><span>↑ ↓ 选择　↵ 打开</span></div>';
  const feedback=document.createElement('div');
  feedback.className='site-feedback';feedback.setAttribute('role','status');
  document.body.append(dialog,feedback);
  let delay;
  function report(message){
    (dialog.open?dialog:document.body).append(feedback);
    feedback.textContent=message;
    clearTimeout(delay);delay=setTimeout(()=>{feedback.textContent='';},2400);
  }
  function commit(items){
    try{localStorage.setItem(storageKey,JSON.stringify(items));}
    catch{report('当前浏览器无法保存收藏');return false;}
    drawSaved();return true;
  }
  function drawSaved(){
    const list=desk.querySelector('.site-saved'),items=saved();
    list.replaceChildren();
    if(!items.length)return;
    const heading=document.createElement('button');
    heading.type='button';heading.textContent='我的收藏 · '+items.length;
    heading.addEventListener('click',()=>launch(true));list.append(heading);
    for(const item of items.slice(0,4)){
      const row=document.createElement('div'),link=document.createElement('a'),remove=document.createElement('button');
      link.href=viewURL(item.href).href;link.textContent=item.name;link.title=item.name;
      remove.innerHTML=icon('close');remove.type='button';remove.setAttribute('aria-label','移除收藏 '+item.name);
      remove.addEventListener('click',()=>{if(commit(saved().filter(x=>x.href!==item.href)))report('已移除收藏');});
      row.append(link,remove);list.append(row);
    }
  }
  const input=dialog.querySelector('input'),list=dialog.querySelector('[role=listbox]');
  const removeSaved=dialog.querySelector('.site-remove-saved');
  removeSaved.addEventListener('click',()=>{
    const view=matches[selected];
    if(view?.category==='我的收藏'&&commit(saved().filter(item=>item.href!==view.href))){drawOptions();input.focus();report('已移除收藏');}
  });
  let selected=0,matches=[],onlySaved=false;
  function highlight(index){
    if(!matches.length)return;
    selected=(index+matches.length)%matches.length;
    for(const [i,node] of [...list.children].entries())node.setAttribute('aria-selected',String(selected===i));
    removeSaved.hidden=matches[selected].category!=='我的收藏';
    const active=list.children[selected];input.setAttribute('aria-activedescendant',active.id);
    active.scrollIntoView({block:'nearest'});
  }
  // Resolve the rendered view on demand, including active industry panels.
  function locations(){
    const frame=document.querySelector('.industry-panel:not([hidden]) iframe:not([aria-hidden=true])');
    const view=frame?.contentDocument||document;
    const result=[];
    for(const node of view.querySelectorAll('main h2,main h3,main summary,.site-main h2,.site-main h3,.site-main summary')){
      if(!node.getClientRects().length||node.closest('dialog'))continue;
      const name=node.innerText.trim().split('\n')[0];
      if(!name||result.some(r=>r.name===name))continue;
      result.push({name,category:'本页定位',glyph:'document',node,href:'index.html'});
    }
    return result;
  }
  let anchors=[];
  const jump=document.createElement('button');
  jump.type='button';jump.className='jump-mode';jump.textContent='本页';
  input.after(jump);
  jump.onclick=()=>{
    jump.setAttribute('aria-pressed',String(jump.getAttribute('aria-pressed')!=='true'));
    input.value='';onlySaved=false;drawOptions();input.focus();
  };
  function drawOptions(){
    const words=input.value.trim().toLowerCase().split(/\s+/);
    const savedViews=saved().map(x=>({...x,category:'我的收藏',glyph:'star'}));
    const local=jump.getAttribute('aria-pressed')==='true';
    input.placeholder=local?'检索本页图表和章节':'查找行业、公司、代码或工具';
    const all=local?anchors:onlySaved&&!input.value&&savedViews.length?savedViews:[...savedViews,...entries];
    const rank=x=>words.reduce((n,w)=>n+(x.name.toLowerCase()===w||codes[x.id]?.toLowerCase().split(' ').includes(w)?3:x.name.toLowerCase().includes(w)?2:1),0);
    matches=all.filter(x=>(!x.extra||input.value.trim())&&words.every(w=>[x.name,x.category==='酒店与出行'?'出行':x.category,x.keywords,x.id,codes[x.id]].join(' ').toLowerCase().includes(w)));
    if(input.value.trim())matches.sort((a,b)=>rank(b)-rank(a));
    const exact=matches.find(r=>!r.extra&&codes[r.id]?.split(' ').includes(input.value.trim().toUpperCase()));
    if(exact)matches=[exact];
    else if(input.value.trim()&&!local){
      matches=matches.slice(0,36);
      matches.push({name:'搜索资料标题 · '+input.value.trim(),category:'站内检索',href:'search.html?q='+encodeURIComponent(input.value.trim()),glyph:'search'});
    }
    removeSaved.hidden=true;input.removeAttribute('aria-activedescendant');list.replaceChildren();
    if(!matches.length){const empty=document.createElement('p');empty.textContent='没有匹配的入口，请更换关键词';list.append(empty);return;}
    matches.forEach((x,i)=>{
      const row=document.createElement('a'),label=document.createElement('span'),group=document.createElement('small');
      row.id='site-option-'+i;if(x.node){
        row.href='#';
        row.onclick=event=>{
          event.preventDefault();dialog.close();
          const target=x.node;
          if(target.tagName==='SUMMARY'&&!target.parentElement.open)target.parentElement.open=true;
          target.scrollIntoView({block:'center',behavior:'instant'});
          if(!target.hasAttribute('tabindex'))target.tabIndex=-1;
          target.focus({preventScroll:true});
        };
      }else row.href=viewURL(x.href).href;row.tabIndex=-1;row.setAttribute('role','option');
      row.innerHTML=icon(x.glyph);label.textContent=x.name;group.textContent=x.category;
      row.append(label,group);
      list.append(row);
    });
    list.scrollTop=0;highlight(0);
  }
  function launch(favorites=false){
    onlySaved=favorites;input.value='';
    anchors=locations();jump.hidden=!anchors.length;jump.setAttribute('aria-pressed','false');
    if(!dialog.open)dialog.showModal();
    drawOptions();input.focus();addResources();
  }
  function hotkey(e){
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!e.isComposing&&!e.altKey){
      e.preventDefault();if(dialog.open)dialog.close();else if(!document.querySelector('dialog[open]'))launch();
    }
  }
  document.addEventListener('keydown',hotkey);
  document.addEventListener('load',e=>{
    if(e.target.matches?.('iframe.industry-panel-frame'))e.target.contentDocument?.addEventListener('keydown',hotkey);
  },true);
  shortcut.addEventListener('click',()=>launch());
  dialog.querySelector('[aria-label="关闭"]').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{feedback.textContent='';});
  list.addEventListener('click',e=>{if(e.target.closest('a'))dialog.close();});
  input.addEventListener('input',drawOptions);
  input.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'){e.preventDefault();dialog.close();return;}
    if(!matches.length)return;
    if(e.key==='Delete'&&!input.value&&matches[selected].category==='我的收藏'){e.preventDefault();removeSaved.click();return;}
    if(e.key==='Enter'){e.preventDefault();list.children[selected].click();}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();highlight(selected+(e.key==='ArrowDown'?1:-1));}
  });
  for(const host of [desk,dialog]){
    host.querySelector('[data-view-save]').addEventListener('click',()=>{
      const view=current();if(!view)return report('当前页面无法收藏');
      const items=saved(),existing=items.some(x=>x.href===view.href);
      if(!existing&&items.length>=20)return report('收藏已满 20 项，请先移除一项');
      const next=[view,...items.filter(x=>x.href!==view.href)];
      if(commit(next)){if(dialog.open){onlySaved=false;drawOptions();}report(existing?'已更新当前收藏':'已收藏到此浏览器');}
    });
    host.querySelector('[data-view-copy]').addEventListener('click',async()=>{
      const view=current();if(!view)return report('当前页面无法分享');
      const href=viewURL(view.href).href;
      try{await navigator.clipboard.writeText(href);report('已复制当前视图链接');}
      catch{window.prompt('复制当前视图链接',href);}
    });
  }
  drawSaved();window.addEventListener('storage',event=>{if(event.key===storageKey||!event.key)drawSaved();});
  const strip=nav.querySelector('nav'),activeLink=strip.querySelector('.current');
  function revealCurrent(){
    if(activeLink&&strip.scrollWidth>strip.clientWidth)strip.scrollLeft=activeLink.offsetLeft-strip.offsetLeft-(strip.clientWidth-activeLink.offsetWidth)/2;
  }
  revealCurrent();if(typeof ResizeObserver==='function')new ResizeObserver(revealCurrent).observe(strip);

  document.querySelectorAll('dialog').forEach(dialog=>{
    if(!dialog.hasAttribute('aria-labelledby')&&!dialog.hasAttribute('aria-label')){const heading=dialog.querySelector('h2,h3');if(heading&&heading.id)dialog.setAttribute('aria-labelledby',heading.id);else dialog.setAttribute('aria-label',title+'详情');}
    dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();});
  });
})();



