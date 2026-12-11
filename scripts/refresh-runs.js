(function(root){
  'use strict';
  const repo='Yuxing954/guojin-shangshe-database',home='https://github.com/'+repo+'/actions',api='https://api.github.com/repos/'+repo+'/actions';
  const workflows=[['refresh-gold-live.yml','上金所金价','定时采集'],['refresh-macro.yml','宏观与海外预期','手动补采'],['build-research-recent.yml','研究与首页摘要','摘要构建'],['full-sqlite.yml','全库 SQLite','数据库构建'],['refresh-board.yml','更新看板','清单构建']];
  const labels={queued:'排队中',in_progress:'运行中',success:'已完成',failure:'失败',cancelled:'已取消',timed_out:'超时',skipped:'跳过',waiting:'等待中',action_required:'需要处理',pending:'等待中'};
  const stamp=v=>v?new Date(v).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai',hour12:false}):'—';
  let serial=0;
  async function get(path){
    const res=await fetch(api+path,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)});
    if(!res.ok)throw Error(String(res.status));
    return res.json();
  }
  async function lookup(file){
    const run=(await get('/workflows/'+file+'/runs?branch=main&per_page=1')).workflow_runs[0];
    if(!run)return ['暂无运行记录','—','—','—',home+'/workflows/'+file];
    const end=run.status==='completed',result=run.conclusion||run.status;
    let progress=end?'已结束':'—';
    if(!end&&Number.isSafeInteger(run.id)){
      try{
        const jobs=(await get('/runs/'+run.id+'/jobs?per_page=100')).jobs;
        const steps=jobs.flatMap(j=>j.steps||[]);
        if(steps.length)progress=steps.filter(x=>x.status==='completed').length+' / '+steps.length+' 步已结束';
      }catch{progress='进度未返回';}
    }
    return [labels[result]||result,stamp(run.run_started_at),end?stamp(run.updated_at):'—',progress,home+'/runs/'+Number(run.id)];
  }
  function show(el){
    const seq=++serial,e=SiteData.esc;
    el.innerHTML='<div class="watch-title"><h2>公开任务</h2><span>主分支 · 北京时间</span></div><p>任务运行结果与数据到期进度分列。本机授权查询和人工导入见更新记录。</p><div class="watch-scroll"><table><thead><tr><th>任务</th><th>状态</th><th>开始时间</th><th>结束后更新时间</th><th>执行进度</th></tr></thead><tbody></tbody></table></div>';
    const body=el.querySelector('tbody');
    for(const [file,name,kind] of workflows){
      const tr=body.insertRow();
      const render=([status,begin,end,progress,url])=>{
        if(seq!==serial)return;
        tr.innerHTML='<td><a href="'+e(url)+'" target="_blank" rel="noopener noreferrer">'+name+' ↗</a><small>'+kind+'</small></td>'+[status,begin,end,progress].map(x=>'<td>'+e(x)+'</td>').join('');
      };
      render(['读取中…','—','—','—',home+'/workflows/'+file]);
      lookup(file).then(render).catch(err=>render([err.message==='404'?'暂未启用':err.message==='403'?'访问受限':'读取失败','—','—','—',home+'/workflows/'+file]));
    }
  }
  root.RefreshRuns={show};
})(window);
