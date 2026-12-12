'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const read=p=>JSON.parse(fs.readFileSync(path.join(__dirname,'..',p),'utf8'));
const finance=read('data/history/companies-index.json'),market=read('data/history/companies-market-index.json');
test('company history preserves original dates, currencies, field lineage and accounting flags',()=>{
  assert.equal(new Set(finance.rows.map(c=>c.code)).size,finance.rows.length);
  assert.ok(finance.rows.length>=79);
  let total=0, observations=0;
  for(const c of finance.rows){
    const sh=read(c.path), seen=new Set();
    assert.equal(c.code,sh.code);
    assert.equal(sh.rows.length,c.count);
    assert.equal(c.firstPeriod,sh.rows[0].period);assert.equal(c.lastPeriod,sh.rows.at(-1).period);
    const keys=new Set();
    for(const s of Object.values(sh.sources)){
      assert.equal(new URL(s.url).hostname,'datacenter.eastmoney.com');
      assert.match(s.sha256,/^[a-f0-9]{64}$/);
      assert.equal(s.sourceCode,c.sourceCode);
      for(const k of Object.keys(s.fields)){assert.ok(finance.metrics[k]);keys.add(k);}
    }
    let previous='', cells=0;
    for(const r of sh.rows){
      const key=[r.period,r.report,r.currency].join(':');
      assert.ok(!seen.has(key));seen.add(key);
      assert.ok(r.period>=previous&&r.period<=c.updatedAt.slice(0,10));
      assert.ok(!r.disclosedAt||r.disclosedAt>=r.period);previous=r.period;
      assert.ok(c.currencies.includes(r.currency));
      assert.equal(r.basis,r.report.endsWith('/FY')?'FY':/\/Q[234]$/.test(r.report)?'Q':'YTD');
      for(const [k,v] of Object.entries(r))if(typeof v==='number'){
        assert.ok(keys.has(k),k);assert.ok(Number.isFinite(v));cells++;
      }
      for(const [check,t,a,b] of [['balance','assets','liabilities','equity'],['profit','net_profit','parent_profit','minority_profit']]){
        if([t,a,b].every(k=>Number.isFinite(r[k])))assert.equal(Boolean(r.alerts?.includes(check)),Math.abs(r[t]-r[a]-r[b])>Math.max(1,Math.abs(r[t])*1e-5));
      }
    }
    assert.equal(cells,c.observations);
    total+=seen.size;observations+=cells;
  }
  assert.equal(total,finance.count);assert.equal(observations,finance.observations);
});
test('hotel archive retains restatements, independent cumulative and quarter records, and foreign fiscal dates',()=>{
  const get=code=>read(finance.rows.find(c=>c.code===code).path).rows;
  const jj=get('600754.SH');
  assert.equal(jj.find(r=>r.report==='2022/FY').revenue,11309960100.72);
  assert.equal(jj.find(r=>r.report==='2021/FY').revenue,11399658508.25);
  const h=get('1179.HK').filter(r=>r.period==='2026-09-30');
  assert.ok(h.find(r=>r.basis==='Q'));assert.ok(h.find(r=>r.basis==='YTD'));
  assert.equal(get('1929.HK').find(r=>r.report==='2027/Q6').period,'2026-09-30');
  assert.deepEqual([...new Set(get('IHG.N').filter(r=>r.report==='2006/FY').map(r=>r.currency))].sort(),['GBP','USD']);
});
test('market observations have unique ordered trading days and genuine valuations',()=>{
  assert.ok(market.rows.length>=46);
  let total=0,obs=0;
  for(const c of market.rows){
    const sh=read(c.path);
    assert.equal(sh.code,c.code);assert.equal(sh.rows.length,c.count);
    assert.equal(sh.rows[0][0],c.firstPeriod);assert.equal(sh.rows.at(-1)[0],c.lastPeriod);
    assert.equal(new URL(sh.sourceUrl).hostname,'datacenter-web.eastmoney.com');
    assert.deepEqual(sh.columns,market.columns);let last='';
    for(const [day,...values] of sh.rows){
      assert.ok(day>last&&day<=sh.updatedAt.slice(0,10));last=day;
      assert.equal(values.length,market.columns.length-1);
      assert.ok(values.every(v=>v===null||Number.isFinite(v)));
      obs+=values.filter(Number.isFinite).length;total++;
    }
  }
  assert.equal(total,market.count);assert.equal(obs,market.observations);
});
