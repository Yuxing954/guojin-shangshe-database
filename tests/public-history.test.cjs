'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const M=require('../scripts/macro-model.js'),D=require('../scripts/macro-dashboard-model.js');
const index=require('../data/history/public-index.json'),latest=require('../data/history/public-latest.json');
const load=id=>require('../data/history/public-'+id+'.json');
function current(){
 const catalog=structuredClone(require('../data/macro/catalog.json'));
 const snapshot=structuredClone(require('../data/macro/snapshot.json'));
 M.mergeConsumption(catalog,snapshot,require('../data/consumption-macro/observations.json'));
 M.mergeAutomatic(catalog,snapshot,require('../data/macro/automatic-series.json'));
 return {catalog,snapshot};
}
test('history shards have unique typed periods, checked source identities and no implicit releases',()=>{
 const ids=new Set();
 for(const e of index.series){
  assert.ok(!ids.has(e.id));ids.add(e.id);
  const shard=load(e.id),rows=shard.observations;
  for(const key of Object.keys(e))assert.deepEqual(shard[key],e[key],e.id+' '+key);
  assert.match(e.receiptSha256,/^[a-f0-9]{64}$/);assert.match(e.sourceUrl,/^https:\/\//);
  assert.equal(e.releaseDate,null);assert.equal(e.count,rows.length);
  assert.equal(rows[0][0],e.start);assert.equal(rows.at(-1)[0],e.end);
  assert.equal(shard.overlapRevisions.length,e.revisionCount);
  if(e.mode==='extend'){assert.ok(e.end<e.currentStart);assert.ok(e.overlapCount>0);}
  if(e.provider.includes('Choice')){assert.equal(e.publicRedistributionApproved,true);assert.ok(e.originalName&&!e.originalName.includes('预测'));}
  for(let i=0;i<rows.length;i++){
   const [period,value,raw,basis]=rows[i];
   assert.ok(Number.isFinite(+M.dateOf(period))&&Number.isFinite(value)&&(!i||period>rows[i-1][0]));
   if(e.provider.includes('Choice'))assert.ok(raw!==undefined);
   if(basis){assert.equal(basis,'jan_feb');assert.match(period,/-02$/);}
  }
 }
 assert.equal(ids.size,index.seriesCount);assert.equal(index.count,index.series.reduce((n,e)=>n+e.count,0));
 assert.equal(load('consumer-retail-amount').observations[0][0],'1978-01');
 assert.equal(load('cn-retail').observations[0][0],'1995-01');
 const food=load('consumer-category-0').observations;
 assert.equal(food.find(r=>r[0]==='2011-02')[3],undefined);
 assert.equal(food.find(r=>r[0]==='2012-02')[3],'jan_feb');
});
test('latest vintage is idempotent, respects subsequently published data and uses the revised payroll base',()=>{
 const {catalog,snapshot}=current();
 M.mergeLatest(catalog,snapshot,latest);
 for(const [key,s] of Object.entries(latest.series)){
  const rows=M.rows(snapshot.series[key]);assert.ok(rows.at(-1).period>=s.end,key);
  assert.equal(s.count,s.observations.filter(r=>!Object.hasOwn(r,'previousValue')).length);
  assert.equal(new Set(rows.map(r=>r.period)).size,rows.length);
 }
 const retail=snapshot.series['cn-retail'].observations.find(r=>r.period==='2026-10');
 assert.equal(retail.value,.4);assert.equal(retail.releaseDate,'2026-11-16');assert.match(retail.sourceUrl,/stats\.gov\.cn/);
 const payroll=catalog.series.find(s=>s.id==='us-payroll'),pay=snapshot.series[payroll.id];
 if(pay.observations.at(-1).period==='2026-11'&&pay.latestProvider)assert.equal(M.headline(payroll,pay).value,-6);
 const previous=structuredClone(snapshot);M.mergeLatest(catalog,snapshot,latest);assert.deepEqual(snapshot,previous);
});
test('selected macro series and CSV include early data, separate vintages never replace the live feed',()=>{
 const {catalog,snapshot}=current();M.mergeLatest(catalog,snapshot,latest);
 for(const entry of index.series.filter(e=>e.mode==='extend'&&M.groupOf(e.id))){
  const s=catalog.series.find(x=>x.id===entry.id),data=snapshot.series[entry.id],old=M.rows(data);
  const history=M.mergeHistory(s,data,entry,load(entry.id)),list=M.rows(history);
  assert.equal(list[0].period,entry.start,entry.id);assert.deepEqual(list.slice(-old.length),old);
  assert.equal(list[0].releaseDate,null);assert.equal(list[0].sourceUrl,entry.sourceUrl);
  assert.ok(D.detailRows(s,history,0).length>=list.length);
  assert.equal(M.rows(data).length,old.length);
 }
 const s=catalog.series.find(x=>x.id==='cn-cpi'),entry=load('cn-cpi'),base=snapshot.series[s.id];
 const csv=M.csv(s,M.mergeHistory(s,base,entry,entry),catalog.sources[s.source]);
 assert.ok(csv.includes('1987-01')&&csv.includes(entry.sourceUrl)&&csv.includes(entry.checkedAt));
 assert.throws(()=>M.mergeHistory({...s,unit:'亿元'},base,entry,entry));
 assert.throws(()=>M.mergeHistory(s,base,entry,{...entry,observations:[]}));
 assert.throws(()=>M.mergeHistory(s,base,entry,load('fred-us-fed-rate')));
});
