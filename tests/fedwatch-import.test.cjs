'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const I=require('../update/fedwatch_import.cjs'),F=require('../scripts/fedwatch-model.js'),D=require('../data/gold-jewelry/macro.json');
const raw=fs.readFileSync(path.join(__dirname,'../data/macro/fedwatch-receipt-20261022T033905500Z.json')),receipt=JSON.parse(raw),now=Date.parse(receipt.retrievedAt)+60000;
function prior(){const d=structuredClone(D);const laterIds=new Set(d.fedwatchTables.filter(t=>Date.parse(t.retrievedAt)>=Date.parse(receipt.retrievedAt)).map(t=>t.sourceId));d.fedwatchTables=d.fedwatchTables.filter(t=>!laterIds.has(t.sourceId));d.sources=d.sources.filter(s=>!laterIds.has(s.id));for(const m of d.meetings)m.snapshots=m.snapshots.filter(s=>!laterIds.has(s.sourceId));d.meetings=d.meetings.filter(m=>m.snapshots.length);d.fedwatchUpdate={status:'error'};return d;}
test('real complete receipt keeps all meetings, all contracts, zeros, blanks and source time',()=>{const t=I.parse(receipt,now);assert.ok(F.validTable(t));assert.equal(t.rows.length,10);assert.equal(t.futures.length,13);assert.equal(t.rows[0].probabilities[2],0);assert.equal(t.rows[0].probabilities.at(-1),null);assert.equal(t.observedAt,null);assert.equal(t.futures[0].rawPrice,'96.1150');assert.equal(t.futures[0].contractMonth,'2026-10');});
test('rejects partial tables, missing cells, bad mass and duplicated contracts before any write',()=>{for(const mutate of [r=>r.tables.pop(),r=>r.tables[1].rows[2].pop(),r=>r.tables[1].rows[2][1]='100%',r=>r.tables[0].rows[1][1]=r.tables[0].rows[1][0]]){const r=structuredClone(receipt);mutate(r);assert.throws(()=>I.parse(r,now));}});
test('rejects unreviewed source, fabricated source clock, stale replay and future receipt',()=>{assert.throws(()=>I.parse({...receipt,url:'https://other.example'},now));assert.throws(()=>I.parse({...receipt,observedAt:receipt.retrievedAt},now));assert.throws(()=>I.parse(receipt,now+25*3600000));assert.throws(()=>I.parse(receipt,now-120000));});
test('invalid calendar dates and unrecognized price formats are rejected',()=>{for(const mutate of [r=>r.tables[1].rows[2][0]='2026/02/31',r=>r.tables[0].rows[2][0]='--',r=>r.tables[1].rows[1][1]='375-400%']){const r=structuredClone(receipt);mutate(r);assert.throws(()=>I.parse(r,now));}});
test('recovery appends evidence and snapshots, preserving previous history and unrelated data',()=>{const old=prior(),out=I.merge(old,receipt,raw,now);assert.equal(out.noChange,false);assert.equal(out.data.fedwatchUpdate.status,'ready');assert.equal(out.data.fedwatchUpdate.error,undefined);assert.deepEqual(out.data.fedwatchTables.slice(0,-1),old.fedwatchTables);assert.deepEqual(out.data.series,old.series);assert.deepEqual(out.data.policy,old.policy);for(const m of old.meetings)assert.deepEqual(out.data.meetings.find(n=>n.meetingDate===m.meetingDate).snapshots.slice(0,m.snapshots.length),m.snapshots);assert.equal(out.digest,require('node:crypto').createHash('sha256').update(raw).digest('hex'));});
test('same full values and ready status do not rewrite or append acquisition-only snapshots',()=>{const ready=I.merge(prior(),receipt,raw,now).data;const out=I.merge(ready,{...receipt,retrievedAt:new Date(now).toISOString()},raw,now);assert.equal(out.noChange,true);assert.equal(out.data,ready);assert.deepEqual(out.changedFiles,[]);});
test('failed import leaves existing bytes unchanged',()=>{const root=fs.mkdtempSync(path.join(os.tmpdir(),'fedwatch-test-'));try{const dir=path.join(root,'data/gold-jewelry');fs.mkdirSync(dir,{recursive:true});const target=path.join(dir,'macro.json'),bad=path.join(root,'bad.json');fs.writeFileSync(target,JSON.stringify(D));fs.writeFileSync(bad,JSON.stringify({...receipt,provider:'unreviewed'}));const before=fs.readFileSync(target);assert.throws(()=>I.run(root,bad));assert.deepEqual(fs.readFileSync(target),before);}finally{fs.rmSync(root,{recursive:true,force:true});}});


test('compares meeting dates with the FOMC local calendar including the meeting day',()=>{
  const r=structuredClone(receipt);
  r.retrievedAt='2026-10-22T03:00:00Z'; // October 21 in New York.
  const first=r.tables[1].rows[2];
  for(const date of ['2026/10/21','2026/10/22']){
    first[0]=date;
    assert.doesNotThrow(()=>I.merge(prior(),r,Buffer.from(JSON.stringify(r)),Date.parse(r.retrievedAt)));
  }
  first[0]='2026/10/20';
  assert.throws(()=>I.parse(r,Date.parse(r.retrievedAt)),/meeting_date/);
});
