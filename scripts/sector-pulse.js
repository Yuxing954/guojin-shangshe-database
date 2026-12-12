(() => {
  'use strict';
  const finite=Number.isFinite;
  const storage='gj:indicator-pins:v1', note='无法持久保存，已暂存在本页';
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=x=>finite(x)?x.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
  const read=key=>{try {const a=JSON.parse(localStorage.getItem(key));return Array.isArray(a)?a:[];}catch{return [];}};
  const pins=new Set(read(storage));
  const rows=data=>Object.entries(data.groups).flatMap(([group,metrics])=>metrics.map((m,i)=>{
    const diff=finite(m.change)&&finite(m.previousChange)?m.change-m.previousChange:null;
    const value=m.values.at(-1)?.[1];
    return {...m,group,id:group+'::'+m.name,diff,value,label:m.text??(num(value)+' '+m.unit),
      trend:m.text?m.href:'index.html?group='+encodeURIComponent(group)+'&series='+i+'&window=24#pulse-list'};
  }));
  const rate=(x,pp=false)=>finite(x)?'<span class="'+(x>0?'rises':x<0?'falls':'')+'">'+(x>0?'+':'')+num(x)+(pp?' pct':'%')+'</span>':'—';
  function star(r){
    const on=pins.has(r.id);
    return '<button type="button" class="signal-pin" aria-label="'+(on?'取消关注':'关注')+esc(r.group+r.name)+'" data-pin="'+esc(r.id)+'" aria-pressed="'+on+'">'+(on?'★':'☆')+'</button>';
  }
  function toggle(id){
    if(pins.has(id))pins.delete(id);else pins.add(id);
    try{localStorage.setItem(storage,JSON.stringify([...pins]));return true;}catch{return false;}
  }
  function chart(r){
    const data=r.values,valid=data.map(x=>x[1]).filter(finite);
    if(valid.length<2)return '—';
    const lo=Math.min(...valid),hi=Math.max(...valid);
    const points=data.map(([t,n],i)=>finite(n)?[3+106*i/(data.length-1),hi===lo?17:30-(n-lo)/(hi-lo)*26,t,n]:null);
    const path=points.map((p,i)=>p?(points[i-1]?'L':'M')+p[0]+' '+p[1]:'').join(' ');
    return '<svg viewBox="0 0 112 34" role="img" aria-label="'+esc(r.name+'历史走势')+'"><path d="'+path+'" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linejoin="round"/>'+points.map((p,i)=>p?'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+(i===points.length-1?2.5:3)+'" fill="currentColor" fill-opacity="'+(i===points.length-1||(!points[i-1]&&!points[i+1])?1:0)+'"><title>'+esc(p[2]+' · '+p[3]+' '+r.unit)+'</title></circle>':'').join('')+'</svg>';
  }
  function matrix(container,data){
    container.classList.add('with-pulse');
    const host=document.createElement('section');
    host.id='sector-matrix';
    host.innerHTML='<header><h2>行业总览</h2><select aria-label="指标行业"><option value="">全部行业</option>'+
      Object.keys(data.groups).map(x=>'<option>'+esc(x)+'</option>').join('')+'</select><button data-only aria-pressed="false">我的关注</button><button data-csv>导出 CSV</button></header><div class="signal-scroll" tabindex="0" aria-label="行业指标表"><table><thead><tr><th>行业 · 指标</th><th>期间</th><th>最新值</th><th>同比</th><th>上期同比</th><th><button data-sort-change>增速变化 ↕</button></th><th>历史走势</th><th>来源 · 更新</th></tr></thead><tbody></tbody></table></div><div class="signal-status" role="status"></div>';
    container.append(host);
    const all=rows(data),select=host.querySelector('select'),only=host.querySelector('[data-only]'),csv=host.querySelector('[data-csv]'),sort=host.querySelector('[data-sort-change]'),status=host.querySelector('[role=status]'),search=container.querySelector('input[type=search]');
    let order=0,shown=[];
    function render(){
      const terms=search.value.toLowerCase().trim().split(/\s+/);
      shown=all.filter(r=>(!select.value||select.value===r.group)&&(only.ariaPressed!=='true'||pins.has(r.id))&&terms.every(t=>(r.group+' '+r.name+' '+r.source).toLowerCase().includes(t)));
      if(order)shown.sort((a,b)=>finite(a.diff)&&finite(b.diff)?order*(b.diff-a.diff):Number(!finite(a.diff))-Number(!finite(b.diff)));
      sort.textContent='增速变化 '+(order===1?'↓':order===-1?'↑':'↕');
      csv.disabled=!shown.length;
      host.querySelector('tbody').innerHTML=shown.map(r=>'<tr><td>'+star(r)+'<a href="'+esc(r.href)+'"><small>'+esc(r.group)+'</small>'+esc(r.name)+'</a></td><td>'+esc(r.asOf)+'</td><td>'+esc(r.label)+'</td><td>'+rate(r.change,r.pp)+'</td><td title="'+esc(r.previousPeriod)+'">'+rate(r.previousChange,r.pp)+'</td><td>'+rate(r.diff,true)+'</td><td>'+(r.values.length?'<a href="'+esc(r.trend)+'" aria-label="'+esc(r.name)+'趋势">'+chart(r)+'</a>':'—')+'</td><td><a href="'+esc(r.path)+'" target="_blank" rel="noopener">'+esc(r.source)+'</a><small>'+esc((r.stamp||'更新')+' · '+(r.updated?.slice(0,10)||'—'))+'</small></td></tr>').join('');
      status.textContent=shown.length?'':'没有匹配的指标';
    }
    only.onclick=()=>{only.ariaPressed=String(only.ariaPressed!=='true');render();};
    sort.onclick=()=>{order=order===1?-1:order===-1?0:1;render();};
    csv.onclick=()=>{
      const fields=['行业','指标','期间','最新值','单位','同比','同比单位','上期期间','上期同比','增速变化（百分点）','来源','时间类型','时间','原表'];
      const encode=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
      const lines=[fields,...shown.map(r=>[r.group,r.name,r.asOf,r.text??r.value,r.unit,r.change,r.pp?'百分点':'%',r.previousPeriod,r.previousChange,finite(r.diff)?Number(r.diff.toFixed(6)):'',r.source,r.stamp||'更新',r.updated,new URL(r.path,location.href).href])];
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob(['\ufeff'+lines.map(line=>line.map(encode).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
      a.download='行业总览.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    };
    host.onclick=ev=>{const b=ev.target.closest('[data-pin]');if(b){const id=b.dataset.pin,ok=toggle(id);render();(host.querySelector('[data-pin="'+CSS.escape(id)+'"]')||only).focus({preventScroll:true});if(!ok)status.textContent=note;}};
    search.addEventListener('input',render);select.onchange=render;render();
  }
  function workspace(data){
    const all=rows(data),box=document.getElementById('pinned-metrics');
    const chip=document.getElementById('pin-current');
    const active=()=>all.filter(r=>r.group===document.getElementById('industry').value)[Number(document.querySelector('#pulse-list button[aria-pressed=true]')?.dataset.i)];
    function refresh(){
      const r=active(),current=r&&pins.has(r.id);
      chip.hidden=!r;
      chip.ariaPressed=String(!!current);chip.textContent=current?'★ 已关注':'☆ 关注';
      const selected=all.filter(r=>pins.has(r.id));
      const watched=new Set(read('gj:focus'));
      const links=data.companies.filter(c=>watched.has(c.code)).map(c=>'<a href="company-history.html?code='+encodeURIComponent(c.code)+'">'+esc(c.name)+'</a>');
      const views=read('sinolink:views:'+new URL('.',location.href).pathname);
      for(const v of views)if(v&&typeof v.href==='string'&&/^[a-z-]+\.html(?:[?#]|$)/.test(v.href)&&Object.hasOwn(SiteUI.pages,v.href.split(/[?#]/)[0]))links.push('<a href="'+esc(v.href)+'">'+esc(v.name)+'</a>');
      box.hidden=!selected.length&&!links.length;
      box.innerHTML='<div class="section-head"><h2>我的关注</h2><a href="boards.html?scope=industry#sector-matrix">管理指标 ›</a></div><div class="pinned-list">'+selected.map(x=>'<div>'+star(x)+'<a href="'+esc(x.trend)+'">'+esc(x.name)+'<b>'+esc(x.label)+'</b>'+rate(x.change,x.pp)+'<time>'+esc(x.asOf)+'</time></a></div>').join('')+'</div><div class="pinned-links">'+links.join('')+'</div>';
    }
    const togglePin=id=>{const ok=toggle(id);refresh();if(!ok)chip.textContent=note;};
    chip.onclick=()=>{const r=active();if(r)togglePin(r.id);};
    box.onclick=e=>{const b=e.target.closest('[data-pin]');if(b)togglePin(b.dataset.pin);};
    new MutationObserver(refresh).observe(document.getElementById('pulse-list'),{childList:true});
    new MutationObserver(refresh).observe(document.querySelector('.site-saved'),{childList:true});
    document.getElementById('watch-table').addEventListener('click',e=>{if(e.target.closest('[data-star]'))refresh();});
    refresh();
  }
  window.SectorPulse={matrix,workspace};
})();
