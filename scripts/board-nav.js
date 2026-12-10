(() => {
  const groups = [
    ['industry','酒店与出行','industry.html',[['酒店','hotel','RevPAR ADR OCC 饭店协会'],['旅游','travel','出入境'],['三峡游轮','tourism','游轮客运']]],
    ['industry','消费与服务','industry.html',[['免税','dutyfree','海南 韩国'],['餐饮','dining','餐饮消费'],['美团','meituan','外卖 闪购 小象超市'],['企业招聘','recruitment','人力资源']]],
    ['companies','国内酒店','company-database.html',[['锦江酒店','jinjiang'],['首旅酒店','btg','如家'],['华住集团','hworld','华住 H World'],['亚朵集团','atour'],['国内酒店同业对比','domestic-comparison','国内酒店同行比较 锦江 首旅 华住 亚朵','company-database.html?peers=jinjiang,btg,hworld,atour']]],
    ['companies','海外酒店','overseas-hotels.html',[['万豪国际','marriott'],['希尔顿','hilton'],['凯悦酒店','hyatt'],['洲际酒店集团','ihg'],['海外酒店同业对比','overseas-comparison','海外酒店同行比较 万豪 希尔顿 凯悦 洲际','overseas-hotels.html?peers=marriott,hilton,hyatt,ihg']]]
  ];
  const page = location.pathname.split('/').pop();
  const directory = page === 'boards.html';
  const params = new URLSearchParams(location.search);
  const scopes = {all:'全部',industry:'行业',companies:'公司'};
  const scope = directory ? (Object.hasOwn(scopes,params.get('scope')) ? params.get('scope') : 'all') : page==='industry.html' ? 'industry' : 'companies';
  const host = document.querySelector('[data-board-nav]');
  if(host?.querySelector('[data-board-placeholder]'))host.replaceChildren();
  const industryDirectory = directory && scope === 'industry';
  const dialog = document.createElement('dialog');
  const picker = document.createElement('div');
  picker.className = 'board-picker';
  const input = document.createElement('input');
  input.type='search'; input.placeholder='搜索行业、公司或业务'; input.setAttribute('aria-label',input.placeholder);
  const results = document.createElement('div'); results.className='board-groups';
  const empty = document.createElement('p'); empty.textContent='没有匹配的看板，请更换关键词。'; empty.setAttribute('role','status');
  picker.append(input,results,empty);
  function directoryURL(key){return 'boards.html?scope='+key;}
  function render(){
    results.replaceChildren();
    const q=input.value.trim().toLowerCase();
    for(const [type,title,path,items] of groups){
      if(scope!=='all' && type!==scope)continue;
      const section=document.createElement('section'), heading=document.createElement('h2');
      heading.textContent=title; section.append(heading);
      for(const [name,id,aliases='',href] of items){
        if(![name,id,aliases,title,scopes[type]].join(' ').toLowerCase().includes(q))continue;
        const link=document.createElement('a'); link.textContent=name;
        link.href=href ?? (type==='industry' ? path+'?panelSector='+id+'#'+id : path+'?company='+id);
        if(industryDirectory)results.append(link);
        else section.append(link);
      }
      if(section.childElementCount>1)results.append(section);
    }
    empty.hidden=results.childElementCount>0;
  }
  if(industryDirectory){
    document.title='行业目录 · 国金商社数据库';
    host.closest('.board-index').querySelector('h1').textContent='行业目录';
    results.className='industry-directory-list';
    const search=document.createElement('details');
    search.className='industry-directory-search';
    const summary=document.createElement('summary');
    summary.textContent='搜索行业';
    input.placeholder='行业名称或业务关键词';
    input.setAttribute('aria-label',input.placeholder);
    input.value=params.get('q')||'';
    search.open=Boolean(input.value);
    search.append(summary,input);
    picker.prepend(search);
    host.append(picker);
  }else if(directory){
    const nav=document.createElement('nav'); nav.setAttribute('aria-label','看板分类');
    for(const [key,label] of Object.entries(scopes)){
      const link=document.createElement('a'); link.textContent=label;link.href=directoryURL(key);
      if(key===scope)link.setAttribute('aria-current','page');
      nav.append(link);
    }
    host.append(nav,picker);
    input.value=params.get('q')||'';
  }else{
    const back=document.createElement('a');back.href=directoryURL(scope);back.textContent=scopes[scope]+'目录';
    const trigger=document.createElement('button');trigger.type='button';trigger.textContent='切换'+scopes[scope]+' ▾';
    const name=document.createElement('strong');
    function updateName(){
      const group=groups.find(g=>g[2]===page);
      const key=scope==='industry'?location.hash.slice(1):new URLSearchParams(location.search).get('company');
      name.textContent=groups.filter(g=>g[2]===page).flatMap(g=>g[3]).find(item=>item[1]===key)?.[0] || group[3][0][0];
    }
    updateName();addEventListener('hashchange',updateName);
    host.append(back,name,trigger);
    const close=document.createElement('button');close.textContent='关闭';close.type='button';
    dialog.className='board-dialog';dialog.setAttribute('aria-label','切换'+scopes[scope]);
    dialog.append(close,picker);document.body.append(dialog);
    close.onclick=()=>dialog.close();
    dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();dialog.close();}});
    trigger.onclick=()=>{input.value='';render();dialog.showModal();input.focus();};
    dialog.addEventListener('close',()=>trigger.focus());
  }
  input.oninput=()=>{
    if(directory){
      const url=new URL(location.href);
      if(input.value)url.searchParams.set('q',input.value);else url.searchParams.delete('q');
      history.replaceState(null,'',url);
    }
    render();
  };
  render();
})();
