(async function(){
  'use strict';
  const D=SiteData,M=ResearchModel,$=id=>document.getElementById(id),size=12;
  const archive=new Set(),batches=new Map(),loadedRecent=new Set(),params=new URLSearchParams(location.search);
  if(params.get('kind')==='minutes'||params.has('asset')) {
    for(const key of ['kind','asset','record','topic','file','q','sector','range','from','to','sort'])params.delete(key);
  }
  let entries=[],filtered=[],kind=params.get('kind')==='all_views'?'all_views':'views',page=1,manifest,sync={},range='',articleRequest=0,recentMeta={dbs:[]},recentFull=null;
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  function displaySource(value){return String(value||'').replace(/水[木母]调研纪要(?:\s*[-－·]?\s*2\.0)?/g,'').replace(/^[\s·|｜,，;；-]+|[\s·|｜,，;；-]+$/g,'').trim();}
  function entry(r,k,sourceKind=k){
    const published=r['原始发布时间']||r['时间']||r['日期']||'';
    const originalTitle=M.plainContent(r['标题']||'');
    const content=M.plainContent(r['内容']||'');
    const title=r['内容']?M.recoverTitle(originalTitle,content):originalTitle;
    return {kind:k,sourceKind,title,legacyTitles:title===originalTitle?[]:[originalTitle],published,date:published.slice(0,10),content,author:r['作者']||'',sector:r['覆盖板块']||'',company:r['相关标的']||'',url:D.link(r['原文链接']),file:r['文件名']||'',batch:r['更新批次']||'',truncated:!!r['正文已截断']};
  }
  function recentEntries(snapshot,requested){
    return (snapshot.dbs||[]).filter(db=>db.id==='views'||(requested==='all_views'&&db.id==='all_views'))
      .flatMap(db=>db.rows.map(r=>entry(r,requested,db.id)));
  }
  function unique(records){
    const seen=new Set(),seenStampTitle=new Set(),seenBody=new Set();
    return records.filter(r=>{
      const topic=String(r.url||'').match(/\/topic\/(\d+)/)?.[1]||'';
      const key=topic?'topic:'+topic:(r.url||((r.published||'')+'|'+(r.title||'')))+'|'+(r.file||'');
      if(seen.has(key))return false;
      const stampTitle=(r.published||'')+'|'+(r.title||'');
      const body=String(r.content||'').replace(/\r\n?/g,'\n').trim();
      if(seenStampTitle.has(stampTitle)||(body&&seenBody.has(body)))return false;
      seenStampTitle.add(stampTitle);
      if(body)seenBody.add(body);
      seen.add(key);
      return true;
    });
  }

  async function batchRows(path){if(!batches.has(path))batches.set(path,D.table(path).catch(e=>{batches.delete(path);throw e;}));return batches.get(path);}
  function filters(){return {kind,q:$('search').value,sector:$('sector').value,from:$('from').value,to:$('to').value};}
  function saveUrl(record){const f=filters(),p=new URLSearchParams();p.set('kind',kind);for(const key of ['q','sector','from','to'])if(f[key])p.set(key,f[key]);if(range)p.set('range',range);if($('sort').value==='asc')p.set('sort','asc');if(record){const id=M.topic(record);if(id)p.set('topic',id);else p.set('record',record.title);if(record.file)p.set('file',record.file);}history.replaceState(null,'',location.pathname+(p.size?'?'+p:'')+location.hash);}
  function render(){
    const f=filters(),invalid=f.from&&f.to&&f.from>f.to;
    $('recent-more').hidden=loadedRecent.has(kind)||!((recentMeta.dbs||[]).some(db=>(kind==='all_views'?db.id==='all_views':db.id===kind)&&(db.availableRows||db.keptRows||db.rows?.length||0)>(db.rows||[]).length));
    $('ranges').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.range===range)));
    $('clear').disabled=!f.q&&!f.sector&&!f.from&&!f.to&&$('sort').value==='desc';
    filtered=invalid?[]:entries.filter(r=>M.matches(r,f)).sort((a,b)=>$('sort').value==='asc'?(a.published).localeCompare(b.published):(b.published).localeCompare(a.published));
    const pages=Math.max(1,Math.ceil(filtered.length/size));page=Math.min(page,pages);
    const resultRows=filtered.slice((page-1)*size,page*size).map((r,i)=>{
      const tag=M.sectorIds(r).map(id=>M.sectors.find(s=>s[0]===id)?.[1]||id).slice(0,2).join(' / ');
      const index=(page-1)*size+i;
      return '<article class="portal-research-item"><div class="research-item-main"><div class="portal-research-meta"><time datetime="'+D.esc(r.published)+'">发布 '+D.esc(M.publicationTime(r.published))+'</time>'+
        (displaySource(r.author)?'<span>'+D.esc(displaySource(r.author))+'</span>':'')+
        (tag?'<span class="portal-tag">'+D.esc(tag)+'</span>':'')+'</div>'+
        '<button class="portal-research-title" data-entry="'+index+'">'+D.esc(r.title||'未命名内容')+'</button><p class="portal-research-summary">'+D.esc(M.preview(r))+'</p></div>'+
        '<button class="research-read" data-entry="'+index+'" aria-label="阅读 '+D.esc(r.title)+'">阅读 →</button></article>';
    }).join('')||'<div class="portal-empty"><p>'+(invalid?'开始日期不能晚于结束日期':'没有找到匹配内容')+'</p><button class="portal-button" data-reset>重置筛选</button></div>';
    $('results').innerHTML=resultRows;
    $('count').textContent=filtered.length+' 条段子'+(f.q?' · “'+f.q.trim()+'”':'');
    $('page-label').textContent=page+' / '+pages;$('prev').disabled=page<=1;$('next').disabled=page>=pages;
    $('archive').hidden=archive.has(kind)||!$('recent-more').hidden;
    $('source-note').textContent=archive.has(kind)?'全部历史':loadedRecent.has(kind)?'近期完整列表':'近期列表';$('source-note').hidden=!$('source-note').textContent;
    const latest=entries.filter(r=>r.kind===kind).map(r=>M.publicationTime(r.published)).sort().at(-1);
    $('freshness').textContent=latest?'最新发布 '+latest+'（北京时间）':'暂无已收录内容';
    $('freshness').title='最近同步 '+(sync.syncedAt||'尚无同步记录').slice(0,19).replace('T',' ');
    saveUrl();
  }
  function showBody(r,full){
    $('article-body').textContent=M.plainContent(r.content||'此条记录尚无正文，请查看原始来源。');
    $('article-note').textContent=full?'完整正文':r.truncated?'内容预览':'原文';
  }
  function sourceBatches(r){
    const paths=['views','all_views'].flatMap(id=>sync.files?.[id]||[]);
    if(paths.includes(r.batch))return [r.batch];
    return r.batch?paths.filter(path=>path.split('/').pop().startsWith(r.batch+'-')):[];
  }
  async function openRecord(r){
    if(!r)return;const request=++articleRequest;
    $('article-title').textContent=r.title;
    $('article-kind').textContent=r.sourceKind==='views'?'商社段子':'市场段子';
    $('article-meta').textContent=['发布 '+M.publicationTime(r.published)+'（北京时间）',displaySource(r.author),r.company].filter(Boolean).join(' · ');
    showBody(r,false);$('article-source').hidden=!r.url;$('article-source').href=r.url||'#';
    $('article-dialog').showModal();$('article-dialog').scrollTop=0;saveUrl(r);
    const paths=sourceBatches(r);
    if(r.truncated&&paths.length){
      try{
        for(const path of paths){
          const rows=await batchRows(path);
          if(request!==articleRequest)return;
          const full=rows.find(row=>r.url&&D.link(row['原文链接'])===r.url);
          if(full){
            const article=entry(full,r.kind,r.sourceKind);
            $('article-title').textContent=article.title;
            showBody(article,true);
            return;
          }
        }
        throw Error('record missing');
      }
      catch(e){if(request===articleRequest)$('article-note').textContent='完整正文暂时无法读取，当前显示内容预览，可查看原始来源。';}
    }
  }
  function reset(){['search','sector','from','to'].forEach(id=>$(id).value='');$('sort').value='desc';range='';page=1;render();}
  function select(k){kind=k;page=1;$('research-tabs').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===kind)));render();}
  $('sector').innerHTML='<option value="">全部板块</option>'+M.sectors.map(s=>'<option value="'+s[0]+'">'+s[1]+'</option>').join('');
  for(const id of ['search','sector','from','to'])$(id).value=params.get(id==='search'?'q':id)||'';
  $('sort').value=params.get('sort')==='asc'?'asc':'desc';
  range=['7','30'].includes(params.get('range'))?params.get('range'):params.get('from')||params.get('to')?'custom':'';
  $('more-filters').open=!!(params.get('from')||params.get('to')||params.get('range'));
  $('research-tabs').onclick=e=>{const b=e.target.closest('[data-kind]');if(b)select(b.dataset.kind);};
  $('search').oninput=()=>{page=1;render();};
  ['sector','sort'].forEach(id=>$(id).onchange=()=>{page=1;render();});
  ['from','to'].forEach(id=>$(id).onchange=()=>{range=$('from').value||$('to').value?'custom':'';page=1;render();});
  $('ranges').onclick=e=>{const b=e.target.closest('[data-range]');if(!b)return;range=b.dataset.range;$('from').value=range?M.lowerDate(today,range):'';$('to').value=range?today:'';page=1;render();};
  $('clear').onclick=reset;
  $('results').onclick=e=>{if(e.target.closest('[data-reset]'))return reset();const b=e.target.closest('[data-entry]');if(b)openRecord(filtered[Number(b.dataset.entry)]);};
  $('close-article').onclick=()=>{$('article-dialog').close();};
  $('article-dialog').addEventListener('close',()=>{articleRequest++;saveUrl();});
  function move(delta){page+=delta;render();$('results').scrollIntoView({block:'start',behavior:'smooth'});}
  $('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);
  $('recent-more').onclick=async()=>{const requested=kind,button=$('recent-more');button.disabled=true;button.textContent='正在查看更多观点…';$('status').textContent='';try{if(!recentFull)recentFull=await D.json('data/research/recent.json');entries=entries.filter(r=>r.kind!==requested).concat(unique(recentEntries(recentFull,requested)));loadedRecent.add(requested);render();}catch(e){$('status').textContent='更多近期内容暂时无法读取，可重试；当前列表仍可浏览。';}finally{button.disabled=false;button.textContent='查看更多观点';}};
  async function loadArchive(requested){
    const sourceIds=requested==='all_views'?['views','all_views']:[requested];
    const loaded=await Promise.all(sourceIds.map(async id=>{
      const source=manifest.datasets.find(d=>d.id===id);
      const [all,...updates]=await Promise.all([D.table(source.file),...(sync.files?.[id]||[]).map(batchRows)]);
      const reassigned=new Set(sync.assignedTopics?.[id==='views'?'all_views':'views']||[]);
      return updates.flat().concat(all.filter(r=>!reassigned.has((D.link(r['原文链接']).match(/\/topic\/(\d+)/)||[])[1]))).map(r=>entry(r,requested,id));
    }));
    entries=entries.filter(r=>r.kind!==requested).concat(unique(loaded.flat()));archive.add(requested);loadedRecent.add(requested);
  }
  $('archive').onclick=async()=>{const requested=kind,button=$('archive');button.disabled=true;button.textContent='正在加载历史观点…';$('status').textContent='';try{await loadArchive(requested);render();}catch(e){$('status').textContent='历史观点暂时无法加载，可重试；近期内容仍可浏览。';}finally{button.disabled=false;button.textContent='查看历史观点';}};
  try{
    [manifest,recentMeta,sync]=await Promise.all([D.json('data-manifest.json'),D.json('data/research/recent-preview.json'),D.json('data/research/updates/manifest.json')]);
    entries=['views','all_views'].flatMap(id=>unique(recentEntries(recentMeta,id)));
    $('status').textContent='';$('content').hidden=false;select(kind);
    if(params.get('topic')||params.get('record')){
      const find=()=>entries.find(r=>r.kind===kind&&(params.get('topic')?M.topic(r)===params.get('topic'):[r.title,...r.legacyTitles].includes(params.get('record'))));
      let record=find();
      if(!record){try{$('status').textContent='正在查找历史观点…';await loadArchive(kind);record=find();render();$('status').textContent='';}catch(e){$('status').textContent='历史观点暂时无法加载，请稍后重试。';}}
      if(record)await openRecord(record);else $('status').textContent='未找到这条内容，可通过公司或关键词查找。';
    }
  }catch(e){$('status').innerHTML='市场观点暂时无法读取。<button class="portal-button" onclick="location.reload()">重试</button>';}
})();
