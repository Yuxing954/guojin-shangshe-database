'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),U=require('../scripts/site-ui.js'),D=require('../scripts/site-data.js');
test('legacy routes retain query before sector hash',()=>{assert.equal(U.route('sec-hotel','?metric=adr&q=酒店'),'industry.html?metric=adr&q=%E9%85%92%E5%BA%97#hotel');assert.equal(U.route('watch-assistant','?q=x',true),'hotel-weekly-product.html?q=x');assert.equal(U.route('unknown'),'');});
test('CSV preserves identifiers, source fields, empty missing values and real negatives; escapes formulas',()=>{const csv=D.encodeCsv([{code:'000001',value:-2,missing:null,source:'a,"b"',text:'=1+1'}]);assert.ok(csv.startsWith('\uFEFF'));assert.match(csv,/"000001","-2","","a,""b""","'=1\+1"/);});
test('HTTP failure and timeout reject instead of parsing error bodies',async()=>{const original=global.fetch;try{global.fetch=async()=>({ok:false,status:503});await assert.rejects(U.request('/data'),/503/);global.fetch=(_p,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted'))));await assert.rejects(U.request('/data','json',10),/aborted/);}finally{global.fetch=original;}});


test('dashboard dates preserve the precision of the underlying observation',()=>{
  for(const [input,expected] of [['2026-12-06','2026-12-06'],['2026/8/1 09:10','2026-08-01 09:10'],
    ['2026-09','2026年9月'],['2026M11','2026年11月'],['2026Q3','2026年第3季度'],
    ['2026H1','2026年上半年'],['2025','2025年'],['2026年国庆','2026年国庆'],[null,'']]){
    assert.equal(U.periodLabel(input),expected);
  }
});
