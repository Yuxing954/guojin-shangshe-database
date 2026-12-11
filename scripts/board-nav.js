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
  const dialog = document.createElement('dialog');
  const picker = document.createElement('div');
  picker.className = 'board-picker';
  const input = document.createElement('input');
  input.type = 'search';
  input.placeholder = scope === 'all' ? '搜索行业、公司或业务' : '搜索' + scopes[scope] + '或业务关键词';
  input.setAttribute('aria-label', input.placeholder);
  const search = document.createElement('label');
  search.className = 'board-search';
  search.append(input);
  const results = document.createElement('div');
  results.className = 'board-apps';
  const empty = document.createElement('p');
  empty.textContent = '没有匹配结果，请更换关键词';
  empty.setAttribute('role', 'status');
  picker.append(search, results, empty);
  function directoryURL(key){return 'boards.html?scope='+key;}
  function appIcon(id) {
    const icon = document.createElement('span');
    icon.className = 'board-icon';
    icon.setAttribute('aria-hidden', 'true');
    const brand = window.CompanyLogos?.[id];
    if (brand) {
      icon.classList.add('board-brand');
      icon.innerHTML = brand;
    } else {
      const symbol = id.endsWith('-comparison') ? 'comparison' : id;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const use = document.createElementNS(svg.namespaceURI, 'use');
      use.setAttribute('href', 'scripts/assets/board-apps.svg?v=20261211apps2#' + symbol);
      svg.setAttribute('viewBox', '0 0 88 88');
      svg.append(use);
      icon.append(svg);
    }
    icon.dataset.app = id;
    return icon;
  }
  function render() {
    results.replaceChildren();
    const query = input.value.trim().toLowerCase().split(/\s+/);
    for (const [type, title, path, items] of groups) {
      if (scope !== 'all' && type !== scope) continue;
      const section = document.createElement('section');
      const heading = document.createElement('h2');
      const grid = document.createElement('div');
      heading.textContent = title;
      grid.className = 'board-grid board-grid-' + type;
      for (const [name, id, aliases = '', href] of items) {
        const terms = [name, id, aliases, title, scopes[type]].join(' ').toLowerCase();
        if (!query.every(word => terms.includes(word))) continue;
        const link = document.createElement('a');
        const caption = document.createElement('span');
        link.href = href ?? (type === 'industry' ? path + '?panelSector=' + id + '#' + id : path + '?company=' + id);
        caption.textContent = name;
        link.append(appIcon(id), caption);
        grid.append(link);
      }
      if (grid.childElementCount) {
        section.append(heading, grid);
        results.append(section);
      }
    }
    empty.hidden = results.childElementCount > 0;
  }
  if (directory) {
    const title = scope === 'all' ? '看板导航' : scopes[scope] + '目录';
    const heading = host.closest('.board-index').querySelector('h1');
    document.title = title + ' · 国金商社数据库';
    heading.textContent = title;
    heading.after(search);
    if (scope !== 'industry') {
      const nav = document.createElement('nav');
      nav.setAttribute('aria-label', '看板分类');
      for (const [key, label] of Object.entries(scopes)) {
        const link = document.createElement('a');
        link.textContent = label;
        link.href = directoryURL(key);
        if (key === scope) link.setAttribute('aria-current', 'page');
        nav.append(link);
      }
      host.append(nav);
    }
    host.append(picker);
    input.value = params.get('q') || '';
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
    dialog.append(search,close,picker);document.body.append(dialog);
    close.onclick=()=>dialog.close();
    dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();dialog.close();}});
    trigger.onclick=()=>{input.value='';render();dialog.showModal();input.focus();};
    dialog.addEventListener('close',()=>trigger.focus());
  }
  input.addEventListener('keydown', event => {
    if (event.isComposing || event.key !== 'Enter') return;
    const matches = results.querySelectorAll('a');
    if (matches.length === 1) matches[0].click();
    else matches[0]?.focus();
  });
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
