(function(){
  'use strict';
  const nav=document.getElementById('sector-tabs');
  const items=new Map([...nav.querySelectorAll('button[data-key]')].map(button=>[button.dataset.key,button]));
  function reveal(button){
    if(!button)return;
    const box=nav.getBoundingClientRect(),item=button.getBoundingClientRect();
    if(item.left<box.left)nav.scrollLeft+=item.left-box.left;
    if(item.right>box.right)nav.scrollLeft+=item.right-box.right;
  }
  function select(){
    const requested=location.hash.slice(1)||new URLSearchParams(location.search).get('panelSector');
    const key=requested==='gold'||items.has(requested)?requested:'hotel',selected=items.get(key);
    document.title=(selected?.textContent.trim()||'黄金珠宝')+'行业数据 · 零售&社服数据库';
    items.forEach((button,id)=>button.setAttribute('aria-pressed',String(id===key)));
    reveal(selected);
    IndustryPanels.show(key);
  }
  nav.addEventListener('click',event=>{
    const button=event.target.closest('button[data-key]');
    if(!button||button.getAttribute('aria-pressed')==='true')return;
    IndustryPanels.navigate(button.dataset.key);
    select();
  });
  new ResizeObserver(()=>reveal(nav.querySelector('[aria-pressed=true]'))).observe(nav);
  addEventListener('popstate',select);
  addEventListener('hashchange',select);
  select();
})();

