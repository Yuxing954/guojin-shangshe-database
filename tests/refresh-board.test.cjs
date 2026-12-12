'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../scripts/refresh-model.js'),index=require('../data/refresh/status.json');
const now=Date.parse(index.asOf+'T23:59:30+08:00'),rows=M.rows(index,now);
test('manifest identities, source paths and counts',()=>{
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  assert.ok(rows.length>=400);
  for(const r of rows){
    assert.match(index.files[r.file].sha256,/^[a-f0-9]{64}$/);
    assert.ok(!r.url||/^[a-z-]+\.html(?:[?#].*)?$/.test(r.url),r.id);
    assert.ok(!r.updated||/^\d{4}-\d\d-\d\d(?:T.+\+08:00)?$/.test(r.updated));
    assert.ok(!r.periods||r.first&&r.latest,r.id);
    assert.ok(r.missing.every(x=>x!==r.latest));
  }
});
test('progress denominators exclude unscheduled and unrelated archives',()=>{
  const p=M.progress(rows);
  assert.equal(p.total,rows.filter(r=>r.target&&r.mode!=='历史归档').length);
  assert.equal(p.done,rows.filter(r=>r.state==='ok').length);
  assert.equal(M.progress(rows.filter(r=>r.state==='archive')).rate,null);
  assert.equal(p.next.length>0,true);
  for(const [t,list] of p.next){
    assert.ok(Date.parse(t)>now);
    assert.equal(M.filter(rows,{tab:'board',next:t}).length,list.length);
  }
  assert.equal(M.filter(rows,{tab:'history',group:'公司历史',q:'锦江 600754'}).length,1);
  assert.ok(!M.filter(rows,{tab:'board'}).some(r=>r.state==='archive'));
});
test('weekly Sunday close, Monday estimate, month-end boundary in Beijing',()=>{
  const week=rows.find(r=>r.id==='jobs'),month=rows.find(r=>r.id==='jobmonth');
  function evaluate(row,at){return M.rows({...index,rows:[row]},Date.parse(at+'+08:00'))[0];}
  assert.equal(evaluate(week,'2026-12-14T23:58:59').target,'2026-12-06');
  assert.equal(evaluate(week,'2026-12-14T23:59:00').target,'2026-12-13');
  assert.equal(evaluate(month,'2027-01-07T23:59:00').target,'2026-12');
  assert.equal(evaluate(month,'2027-01-01T00:00:00').target,'2026-11');
  assert.equal(evaluate({...week,error:'unavailable'},'2026-12-14T00:00:00').state,'error');
});
test('macro timestamps do not substitute for source observations',()=>{
  const r=rows.find(x=>x.id==='cn-disposable-income');
  const calendar={[r.rule]:[['2026-10-20T08:20:00+08:00','2026Q3']]};
  for(const [latest,expected] of [['2026-Q3','ok'],['2026Q2','late']]){
    const result=M.rows({calendar,files:index.files,rows:[{...r,latest,updated:'2026-12-10'}]},Date.parse('2026-12-11T15:00:00Z'));
    assert.equal(result[0].state,expected);
  }
  assert.equal(rows.find(x=>x.id==='us-cpi').first,'1913-01');
  assert.ok(rows.find(x=>x.id==='industry').periods>=518);
});
