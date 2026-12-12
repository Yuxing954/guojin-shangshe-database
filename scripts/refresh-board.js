(function(){
  'use strict';
  const M=RefreshModel,D=SiteData,e=D.esc,$=id=>document.getElementById(id),panel=$('watch-detail');
  const fmt=x=>x==null?'—':D.fmt(x,6),stamp=x=>x?x.slice(0,16).replace('T',' '):'—';
  const brief=x=>x?stamp(x).slice(5):'—',period=v=>/^20\d\d-?Q/.test(v)?v.replace('-Q','Q').slice(2):v||'—';
  const state=r=>'<span class="watch-state '+r.state+'">'+M.states[r.state]+'</span>';
  const repo='https://github.com/Yuxing954/guojin-shangshe-database';
  const recovery='校验失败时保留上版清单及工作台索引。核对原表、缺期及修订记录，修复后重新运行清单构建。';
  const parameters=['tab','q','group','freq','method','state','next','sort','dir','detail'];
  const filters=['q','group','freq','method','state'],tabs=['board','history','log','runs'];
  let index,items,visible,detailSeq=0,serial=0,s={};
  function read(){
    const p=new URLSearchParams(location.search);
    s=Object.fromEntries(parameters.map(k=>[k,p.get(k)||'']));
    if(!tabs.includes(s.tab))s.tab='board';
    for(const k of filters)$(k).value=s[k];
  }
  function remember(){
    const url=new URL(location.href);
    for(const k of parameters)if(s[k]&&!(k==='tab'&&s[k]==='board'))url.searchParams.set(k,s[k]);else url.searchParams.delete(k);
    history.replaceState(null,'',url);
  }
  const order={late:1,error:2,ok:3,manual:4,archive:5};
  const selected=()=>s.method?items.filter(r=>r.plan.method===s.method):items;
  function pulse(){
    const base=M.filter(selected(),{tab:'history',q:s.q,group:s.group,freq:s.freq});
    const {done,total,counts,next,rate}=M.progress(base);
    const stats=['ok','late','error','manual'].map(k=>'<button class="'+k+'" data-status="'+k+'" aria-pressed="'+(s.state===k)+'"><span>'+M.states[k]+'</span><strong>'+counts[k]+'</strong></button>').join('');
    const agenda=next.map(([t,rs])=>'<button data-next="'+e(t)+'" aria-pressed="'+(s.next===t)+'"><time>'+brief(t)+'</time><span>'+e([...new Set(rs.map(r=>r.group))].join('、'))+(rs[0].estimated?' · 预计':'')+'</span><b>'+rs.length+' 项</b></button>').join('');
    $('pulse').hidden=false;
    $('pulse').innerHTML='<div class="watch-progress"><div class="watch-title"><h2>到期进度</h2><span>'+done+' / '+total+' 项已达预期</span><strong>'+(rate==null?'—':rate+'%')+'</strong></div><div class="watch-bar"><i style="width:'+(rate||0)+'%"></i></div><div class="watch-stats">'+stats+'</div></div><div class="watch-next"><div class="watch-title"><h2>接下来更新</h2><span>北京时间</span></div>'+(agenda||'<p>暂无排期</p>')+'</div>';
  }
  function logRows(list){
    const changes=[];
    for(const r of list){
      const add=(date,kind,info,rev)=>changes.push({...r,date,kind,info,rev});
      if(r.updated)add(r.updated,r.mode,r.change?'新增 '+fmt(r.change.added)+' · 修订 '+fmt(r.change.revised):'数据截至 '+period(r.latest));
      if(r.history?.prefixAt)add(r.history.prefixAt,'历史回溯','起点 '+period(r.first));
      for(const v of index.changes.filter(v=>v.id===r.id))add(v.date,'覆盖变更',(v.before||'—')+' → '+(v.after||'—')+'  ('+(v.delta>0?'+':'')+v.delta+')');
    }
    const files=new Map(list.map(r=>[r.file,r]));
    for(const [file,r] of files)for(const [date,rev] of index.files[file]?.commits||[])changes.push({...r,name:file.split('/').pop(),date,kind:'文件提交',info:rev,rev});
    return changes;
  }
  const headings={
    board:[['name','数据集'],['state','状态'],['latest','数据截至'],['target','预期数据期'],['updated','最近刷新'],['next','下次计划']],
    history:[['name','数据集'],['first','历史起点'],['latest','数据截至'],['periods','有效期数'],['count','记录数'],['gap','已知缺期']],
    log:[['name','数据集或文件'],['date','时间'],['kind','记录类型'],['info','变更内容']]
  };
  function table(){
    const tab=s.tab,head=headings[tab],key=head.some(([k])=>k===s.sort)?s.sort:{board:'state',history:'first',log:'date'}[tab];
    const direction=(s.dir||(!s.sort&&tab==='log'?'desc':'asc'))==='desc'?-1:1;
    const value=r=>key==='state'?order[r.state]:r[key];
    visible=M.filter(selected(),s);
    if(tab==='log')visible=logRows(visible);
    visible.sort((a,b)=>{
      const x=value(a),y=value(b);
      if(x==null||y==null)return Number(x==null)-Number(y==null);
      return direction*(typeof x==='number'?x-y:String(x).localeCompare(String(y),'zh-CN'));
    });
    $('result').textContent=fmt(visible.length)+(tab==='log'?' 条':' 项');
    $('empty').hidden=Boolean(visible.length);$('download').disabled=!visible.length;
    const grid=$('watch-table');grid.className='watch-'+tab;
    grid.tHead.innerHTML='<tr>'+head.map(([k,label])=>'<th scope="col"'+(k===key?' aria-sort="'+(direction===1?'ascending':'descending')+'"':'')+'><button data-sort="'+k+'">'+label+(k===key?(direction===1?' ↑':' ↓'):'')+'</button></th>').join('')+'<th aria-label="详情"></th></tr>';
    const cell=(r,k)=>{
      if(k==='name')return '<button class="watch-open" data-open="'+e(r.id)+'" title="'+e(r.name)+'">'+e(r.name)+'</button><small>'+e(r.group)+' · '+e(r.freq)+' · '+e(r.plan.method)+'</small>';
      if(k==='state')return state(r);
      if(k==='updated')return r.updated?stamp(r.updated):'<span class="watch-muted">—</span>';
      if(k==='next')return r.next?brief(r.next)+(r.estimated?' 估':''):r.rule?'待排期':r.mode==='定时采集'?'每 5 分钟':'—';
      if(k==='date')return stamp(r.date);
      if(['count','periods','gap'].includes(k))return k==='gap'&&!r.gap?'—':fmt(r[k]);
      return e(period(r[k]));
    };
    grid.tBodies[0].innerHTML=visible.map(r=>'<tr data-row="'+e(r.id)+'">'+head.map(([k,label])=>'<td data-label="'+label+'" class="w-'+k+'">'+cell(r,k)+'</td>').join('')+'<td class="watch-arrow" aria-hidden="true">›</td></tr>').join('');
    document.querySelector('.watch-scroll').scrollTop=0;
  }
  function render(){
    if(!index)return;
    for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===s.tab));
    for(const k of filters)if($(k).value!==(s[k]||''))$(k).value=s[k]||'';
    $('reset').hidden=![...filters,'next','sort'].some(k=>s[k]);
    $('reset').textContent=s.next?'取消 '+brief(s.next):'重置';
    remember();pulse();
    const runView=s.tab==='runs';
    document.querySelector('.watch-grid').hidden=runView;
    $('watch-runs').hidden=!runView;
    $('download').hidden=runView;
    if(runView){RefreshRuns.show($('watch-runs'));return;}
    table();
  }
  function exportList(){
    const ls=visible.map(r=>s.tab==='log'?{数据集:r.name,时间:stamp(r.date),类型:r.kind,内容:r.info,文件:r.file}:
      {数据集:r.name,板块:r.group,频率:r.freq,状态:M.states[r.state],历史起点:r.first,数据截至:r.latest,预期数据期:r.target,
        本次计划:stamp(r.due),最近刷新:stamp(r.updated),下次计划:stamp(r.next),计划类型:r.estimated?'估算':r.mode,有效期数:r.periods,记录数:r.count,
        已知缺期:r.missing.join(' / '),来源:r.source,文件:r.file,更新方式:r.plan.method,核验安排:r.plan.when,处理脚本:r.plan.script||'人工核录原表',校验:r.plan.check,恢复:recovery,历史补充:r.history?.prefix,近期补充:r.history?.tail,口径:r.note,异常:r.error});
    D.downloadCsv(ls,'更新看板-'+index.asOf+'-'+s.tab+'.csv');
  }
  async function historyOf(r){
    const h=r.history;
    if(Array.isArray(h))return h;
    const d=await D.json(r.file);
    if(h.market)return d.rows.map(v=>[v[0],v[2]]);
    if(h.public)return d.observations.map(([p,v,raw,basis])=>[p,v,null,d.provider,d.sourceUrl,null,null,basis,raw]);
    if(h.company)return d.rows.map(v=>[v.period,v.revenue,v.currency+' · '+v.basis]);
    const active=d.series[h.series],key=p=>p.replace('-Q','Q'),m=new Map();
    for(const v of active.observations||[]){
      if(!Number.isFinite(v.value))continue;
      const p=key(v.period);
      m.set(p,[p,v.value,null,h.baseSource||active.provider||active.sourceOrganization,v.originalSourceUrl||v.sourceUrl||active.sourceUrl,
        v.releaseDate,null,v.basis||active.basis,v.rawValue]);
    }
    const originalEnd=[...m.keys()].sort().at(-1);
    const [prefix,tail,official]=await Promise.all([h.prefix?D.json(h.prefix):null,h.tail?D.json(h.tail):null,h.official?D.json(h.official.file):null]);
    for(const [period,value,raw,basis] of prefix?.observations||[]){
      const p=key(period);
      if(Number.isFinite(value)&&p<h.before&&!m.has(p))m.set(p,[p,value,null,prefix.provider,prefix.sourceUrl,null,null,basis||prefix.basis,raw]);
    }
    // Match MacroModel.mergeLatest. Revisions can only replace their exact previous vintage.
    const recent=tail?.series[h.series];
    if(recent&&originalEnd<key(recent.end))for(const v of recent.observations){
      const p=key(v.period),previous=m.get(p);
      if(!Number.isFinite(v.value))continue;
      if(p<=originalEnd&&(!Object.hasOwn(v,'previousValue')||originalEnd!==key(recent.currentEnd)||previous?.[1]!==v.previousValue))continue;
      m.set(p,[p,v.value,null,recent.provider,v.sourceUrl||recent.sourceUrl,v.releaseDate,v.previousValue,v.basis,v.rawValue]);
    }
    if(official){
      const scope=h.official,sources=new Map(official.sources.map(s=>[s.id,s]));
      for(const v of official.observations){
        const source=sources.get(v.sourceId);
        if(v.indicatorId!==scope.indicator||v.frequency!==scope.frequency||!scope.basis.includes(v.basis)||v.quality==='estimate'||
           source?.quality!=='official'||!Number.isFinite(v[scope.field]))continue;
        const p=key(v.period),earlier=m.get(p),value=v[scope.field];
        m.set(p,[p,value,null,source.publisher,source.url,source.publishedAt,earlier&&earlier[1]!==value?earlier[1]:null,v.basis,value]);
      }
    }
    return [...m.values()];
  }
  async function open(id){
    const r=items.find(x=>x.id===id);
    if(!r){s.detail='';remember();return;}
    s.detail=id;remember();
    const seq=++detailSeq,link=D.link(r.link);
    const details=[['数据截至',period(r.latest)],['预期数据期',period(r.target)],['最近刷新',stamp(r.updated)],['下次计划',stamp(r.next)+(r.estimated?' 估':'')],['历史起点',period(r.first)],['有效期数',fmt(r.periods)],['更新方式',r.plan.method],['核验安排',r.plan.when],['数据来源',r.source]];
    if(r.due)details.push(['本次计划',stamp(r.due)+(r.estimated?' 估':'')]);
    if(r.entered)details.push(['已记录提交',stamp(r.entered)]);
    if(r.history?.prefixAt)details.push(['历史补录',stamp(r.history.prefixAt)],['历史来源',r.history.prefixSource]);
    if(r.change)details.push(['新增记录',fmt(r.change.added)],['修订记录',fmt(r.change.revised)]);
    const entry=r.plan.script||r.file;
    const sourcePath='<a target="_blank" rel="noopener noreferrer" href="'+repo+'/blob/main/'+e(entry)+'">'+(r.plan.script?'更新脚本':'原表维护')+' · '+e(entry.split('/').pop())+' ↗</a>';
    const pipeline='<details id="watch-process"><summary>更新流程与异常恢复</summary><p>'+sourcePath+'</p><p>'+e(r.plan.check)+'。</p>'+
      '<p>每日 11:45 及数据推送后核验库内快照。对比有效期和记录数，登记文件摘要，检查通过后同步更新清单和工作台索引。</p>'+
      '<p>'+recovery+'</p><p><a target="_blank" rel="noopener noreferrer" href="'+repo+'/actions/workflows/refresh-board.yml">构建记录及重跑 ↗</a></p></details>';
    const url=!r.url||r.url.startsWith('refresh.html')?'':'<a href="'+e(r.url)+'">'+(r.history?.company||r.history?.market?'公司历史库':'打开数据页')+' ↗</a>';
    $('detail').innerHTML='<header><button id="close-detail" aria-label="关闭详情">×</button><small>'+e(r.group)+' · '+e(r.freq)+'</small><h2 id="detail-name">'+e(r.name)+'</h2>'+state(r)+'</header><div class="watch-contents"><dl>'+details.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+e(v)+'</dd></div>').join('')+'</dl>'+
      (r.error?'<p class="watch-fail">'+e(r.error)+'</p>':'')+(r.note?'<p>'+e(r.note)+'</p>':'')+
      (r.gap?'<details><summary>已知缺期 '+r.gap+'</summary><p>'+e(r.missing.join('、'))+'</p></details>':'')+
      pipeline+'<div class="watch-links">'+url+'<a href="'+e(r.file)+'" download>下载原表</a>'+(link?'<a href="'+e(link)+'" target="_blank" rel="noopener noreferrer">查看来源 ↗</a>':'')+
      (r.history?.prefix?'<a href="'+e(r.history.prefix)+'" download>历史补充</a>':'')+(r.history?.tail?'<a href="'+e(r.history.tail)+'" download>近期补充</a>':'')+'</div><section id="watch-series" aria-live="polite"></section></div>';
    $('close-detail').onclick=()=>panel.close();
    if(!panel.open)panel.showModal();
    panel.scrollTop=0;
    if(!r.history)return;
    const el=$('watch-series');el.textContent='正在读取历史记录…';
    try{
      const pts=(await historyOf(r)).slice().sort((a,b)=>b[0].localeCompare(a[0]));
      if(seq!==detailSeq)return;
      const label=r.history.company?'营业收入 · 原币元':r.unit||'原值';
      el.innerHTML='<div class="watch-series-heading"><h3>历史明细</h3><button id="series-export">导出全历史</button></div><div class="series-wrap"><table><thead><tr><th>期间</th><th>'+e(label)+'</th>'+(r.history.company?'<th>币种 · 口径</th>':'')+'</tr></thead><tbody>'+pts.map(([p,v,b])=>'<tr><td>'+e(p)+'</td><td>'+fmt(v)+'</td>'+(r.history.company?'<td>'+e(b)+'</td>':'')+'</tr>').join('')+'</tbody></table></div>';
      $('series-export').onclick=()=>D.downloadCsv(pts.map(([p,v,b,provider,url,released,previous,basis,raw])=>({
        数据集:r.name,期间:p,指标或单位:label,数值:v,币种口径:r.history.company?b:r.note,来源:provider||r.source,
        ...(r.history.series||r.history.public?{原始链接:url||r.link,发布日期:released||'',原表对照值:previous??'',
          期间口径:({month:'当月',jan_feb:'1—2月合并',ytd:'年初累计'})[basis]||basis||'',来源原值:raw??v}:{})
      })),r.name+'-历史.csv');
    }catch{if(seq===detailSeq)el.textContent='历史明细读取失败，可下载原表核对。';}
  }
  panel.addEventListener('close',()=>{s.detail='';detailSeq++;$('detail').replaceChildren();remember();});
  panel.addEventListener('click',ev=>{if(ev.target===panel&&ev.clientX<panel.getBoundingClientRect().left)panel.close();});
  for(const k of filters)$(k).addEventListener(k==='q'?'input':'change',()=>{s[k]=$(k).value;s.next='';if(s.state==='archive'||s.state==='gap')s.tab='history';render();});
  $('reset').onclick=()=>{if(s.next)s.next='';else s={tab:s.tab};render();};
  $('download').onclick=exportList;
  document.querySelector('.watch').addEventListener('click',ev=>{
    const b=ev.target.closest('button,tr[data-row]');
    if(!b||!items)return;
    const d=b.dataset;
    if(d.open||d.row){open(d.open||d.row);return;}
    if(d.tab){s.tab=d.tab;if(d.tab==='runs')s={tab:d.tab};s.dir=s.sort='';if(s.state==='archive'&&s.tab==='board')s.state='';}
    else if(d.sort){const desc=b.parentElement.getAttribute('aria-sort')==='ascending';s.sort=d.sort;s.dir=desc?'desc':'asc';}
    else if(d.status){s.state=d.status===s.state?'':d.status;s.next='';s.tab='board';}
    else if(d.next){s.next=d.next===s.next?'':d.next;s.state='';s.tab='board';}
    else return;
    render();
  });
  async function load(){
    const id=++serial;
    $('reload').disabled=true;
    try{
      const res=await fetch('data/refresh/status.json',{cache:'no-store'});
      if(!res.ok)throw Error(res.status);
      const data=await res.json();
      if(id!==serial)return;
      const parsed=M.rows(data);if(!parsed.length)throw Error('empty');
      index=data;items=parsed.map(r=>({...r,plan:data.plans?.[r.process]||{method:r.mode,when:'详见来源披露',check:'请核对数据期间与原始文件'}}));
      const stale=M.local()>M.local(Date.parse(data.asOf+'T00:00:00+08:00')+2*86400000);
      $('problem').hidden=!stale;
      if(stale)$('problem').textContent='当前清单日期为 '+data.asOf+'，超过两天未重建。到期进度仅按已载入的计划核对。';
      const opts=(id,all,options)=>{$(id).innerHTML='<option value="">'+all+'</option>'+options.map(([v,k])=>'<option value="'+e(v)+'">'+e(k)+'</option>').join('');};
      for(const k of ['group','freq'])opts(k,k==='group'?'全部板块':'全部频率',[...new Set(items.map(r=>r[k]))].map(x=>[x,x]));
      opts('method','全部方式',[...new Set(items.map(r=>r.plan.method))].map(x=>[x,x]));
      opts('state','全部状态',Object.entries({...M.states,gap:'有已知缺期'}));
      $('snapshot').textContent='清单日期 '+index.asOf+'　·　'+items.length+' 项　·　读取于 '+new Date().toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
      read();render();if(s.detail)open(s.detail);
    }catch(error){
      $('problem').hidden=false;$('problem').textContent=index?'刷新失败，保留上次读取结果。':'清单读取失败，请重新刷新。';
      if(!index)$('snapshot').textContent='清单不可用';
    }finally{if(id===serial)$('reload').disabled=false;}
  }
  $('reload').onclick=load;
  window.addEventListener('popstate',()=>{read();render();if(s.detail)open(s.detail);else panel.close();});
  setInterval(()=>{if(!document.hidden&&!panel.open&&!document.querySelector('.watch-scroll').scrollTop&&document.activeElement===document.body)load();},300000);
  load();
})();
