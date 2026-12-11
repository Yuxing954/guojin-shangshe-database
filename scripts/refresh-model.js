(function(root){
  'use strict';
  const day=86400000,offset=8*3600000;
  const local=(ms=Date.now())=>new Date(ms+offset).toISOString().slice(0,10);
  const key=v=>String(v||'').replace('-Q','Q');
  const states={ok:'已达预期',late:'待更新',error:'需核查',manual:'按披露',archive:'历史归档'};
  function estimate(rule,now){
    const today=new Date(local(now)+'T00:00:00Z'),y=today.getUTCFullYear(),m=today.getUTCMonth();
    if(rule==='hotel'){
      const sun=+today-today.getUTCDay()*day;
      return [-7,0,7].map(i=>[local(sun+(i+1)*day)+'T23:59:00+08:00',local(sun+i*day)]);
    }
    if(rule==='monthEnd')return [-1,0,1].map(i=>[local(Date.UTC(y,m+i,7))+'T23:59:00+08:00',local(Date.UTC(y,m+i,0)).slice(0,7)]);
    return [];
  }
  function rows(index,now=Date.now()){
    return index.rows.map(row=>{
      const events=index.calendar[row.rule]||estimate(row.rule,now);
      const [due,target]=events.filter(e=>Date.parse(e[0])<=now).at(-1)||[];
      const next=events.find(e=>Date.parse(e[0])>now)?.[0];
      const archive=row.mode==='历史归档';
      const current=Boolean(target&&key(row.latest)>=key(target));
      const state=row.error?'error':archive?'archive':target?(current?'ok':'late'):'manual';
      return {...row,state,current,next,target,due,estimated:['hotel','monthEnd'].includes(row.rule),
        entered:index.files[row.file]?.commits?.[0]?.[0],gap:row.missing.length};
    });
  }
  function progress(items){
    const live=items.filter(r=>r.state!=='archive'),goals=live.filter(r=>r.target);
    const done=goals.filter(r=>r.state==='ok').length;
    const counts=Object.fromEntries(Object.keys(states).map(k=>[k,items.filter(r=>r.state===k).length]));
    const times=new Map();
    for(const r of live)if(r.next)times.set(r.next,(times.get(r.next)||[]).concat(r));
    const next=[...times].sort(([a],[b])=>a.localeCompare(b)).slice(0,3);
    return {done,total:goals.length,counts,next,rate:goals.length?Math.round(1000*done/goals.length)/10:null};
  }
  function filter(items,s){
    const parts=(s.q||'').toLowerCase().trim().split(/\s+/);
    return items.filter(r=>(s.tab==='history'||s.state==='archive'||r.state!=='archive')&&
      (!s.group||r.group===s.group)&&(!s.freq||s.freq===r.freq)&&(!s.next||s.next===r.next)&&
      (!s.state||(s.state==='gap'?r.gap>0:r.state===s.state))&&
      parts.every(word=>[r.name,r.source,r.group,r.id,r.note,r.unit].join(' ').toLowerCase().includes(word)));
  }
  const api={local,states,rows,progress,filter};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.RefreshModel=api;
})(globalThis);
