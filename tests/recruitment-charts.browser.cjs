'use strict';
const {openAnnotation}=require('./chart-menu-helpers.cjs');
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),http=require('http');
const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts/chart-sizing');
const server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep))return res.writeHead(403).end();fs.readFile(f,(e,b)=>e?res.writeHead(404).end():res.writeHead(200,{'Content-Type':({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'})[path.extname(f)]||'text/plain'}).end(b));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=process.env.CHART_SIZE_BASE_URL||'http://127.0.0.1:'+server.address().port,b=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})}),p=await b.newPage({viewport:{width:1440,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));fs.mkdirSync(out,{recursive:true});
try{
 await p.goto(base+'/recruitment.html');const svg=p.locator('#posts-chart svg[data-chart-ready=true]'),tip=p.locator('#posts-chart .site-chart-tooltip');
 await svg.waitFor();await svg.scrollIntoViewIfNeeded();const bar=svg.locator('.site-value-bar').last();await bar.hover();await tip.waitFor({state:'visible'});assert.match(await tip.innerText(),/万个/);assert.match(await tip.innerText(),/同比/);
 await bar.click();await p.mouse.move(1,1);assert.equal(await tip.getAttribute('data-pinned'),'true');assert.ok(await tip.isVisible());await svg.press('Escape');assert.ok(await tip.isHidden());
 for(const mode of ['value','change','combo']){await p.selectOption('#mode',mode);await svg.waitFor();await svg.focus();await svg.press('End');assert.match(await tip.innerText(),mode==='change'?/同比/:/万个/);if(mode==='value')assert.doesNotMatch(await tip.innerText(),/同比/);await svg.press('Escape');}
 const change=p.locator('.recruitment-chart-card:visible').first().locator('[data-value-kind=change]');await openAnnotation(change);await change.uncheck();await svg.waitFor();assert.equal(await svg.locator('.site-value-label').count(),0);await svg.focus();await svg.press('End');assert.match(await tip.innerText(),/同比/);await svg.press('Escape');
 for(const width of [2880,1440,768,390]){await p.setViewportSize({width,height:1000});await p.waitForTimeout(300);for(const range of ['12','24','all']){await p.selectOption('#range',range);await svg.waitFor();const box=await svg.boundingBox();assert.ok(box.height<=361&&box.height>=260);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.equal(await p.locator('#posts-chart .site-chart-tooltip').count(),1);assert.equal(await p.locator('#posts-chart .site-chart-value-control').count(),0);}await svg.scrollIntoViewIfNeeded();await p.screenshot({path:path.join(out,'recruitment-'+width+'.png')});}
 await p.setViewportSize({width:1440,height:1000});await p.waitForTimeout(300);await openAnnotation(change);await change.check();await p.locator('[data-preview=posts]').click();const modal=p.locator('#shot-chart svg[data-chart-ready=true]');await modal.waitFor();await modal.locator('circle').last().hover();assert.match(await p.locator('#shot-chart .site-chart-tooltip').innerText(),/同比/);await p.locator('#shot-close').click();
 const download=p.waitForEvent('download');await p.locator('[data-png=posts]').click();const d=await download;const file=path.join(out,'recruitment-export.png');await d.saveAs(file);const png=fs.readFileSync(file);assert.ok(png.readUInt32BE(20)<=1012);assert.ok(png.readUInt32BE(16)>1000);
 const mobile=await b.newContext({viewport:{width:390,height:900},isMobile:true,hasTouch:true});const m=await mobile.newPage();await m.goto(base+'/recruitment.html');const ms=m.locator('#posts-chart svg[data-chart-ready=true]');await ms.waitFor();await ms.scrollIntoViewIfNeeded();await ms.locator('.site-value-bar').first().tap();assert.equal(await m.locator('#posts-chart .site-chart-tooltip').getAttribute('data-pinned'),'true');await mobile.close();
 await p.click('[data-frequency=weekly]');
 const companies=p.locator('#companies-chart svg[data-chart-ready=true]'),weeklyTip=p.locator('#companies-chart .site-chart-tooltip');
 await companies.waitFor();
 const raw=JSON.parse(fs.readFileSync(path.join(root,'data/recruitment/observations.json'),'utf8'));
 const points=raw.weekly.filter(r=>r.indicator_id===raw.indicatorIds.companies).sort((a,b)=>a.date.localeCompare(b.date));
 const last=points.at(-1),rate=n=>(last.value/points.at(-1-n).value-1)*100;
 assert.equal(await p.locator('#matrix tbody tr:first-child td').first().innerText(),last.date);
 assert.equal(await p.locator('#kpis article').count(),4);
 assert.equal(await companies.locator('.site-value-bar').count(),12);
 await companies.press('End');assert.match(await weeklyTip.innerText(),/52周同比/);assert.ok((await weeklyTip.innerText()).includes(rate(52).toFixed(1)));
 await p.selectOption('#mode','wow');await companies.press('End');assert.match(await weeklyTip.innerText(),/环比/);assert.ok((await weeklyTip.innerText()).includes(rate(1).toFixed(1)));
 await p.selectOption('#range','52');assert.equal(await companies.locator('.site-value-bar').count(),52);
 await p.selectOption('#year',last.date.slice(0,4));
 const csv=p.waitForEvent('download');await p.click('#csv');const exported=await p.evaluate(raw=>SiteData.csv(raw),fs.readFileSync(await (await csv).path(),'utf8'));
 assert.equal(exported.length,await p.locator('#matrix tbody tr').count());assert.equal(exported.at(-1)['周截至日'],last.date);
 assert.equal(Number(exported.at(-1)['新增招聘公司数（家）']),last.value);
 await p.click('[data-preview=index]');await modal.waitFor();await p.click('#shot-close');
 await p.click('[data-frequency=monthly]');assert.equal(await p.locator('.recruitment-chart-card:visible').count(),2);
 assert.equal(await p.locator('#matrix tbody tr').count(),raw.rows.length);
 await p.goto(base+'/recruitment.html?frequency=weekly');await companies.waitFor();
 for(const width of [1440,1024,768,390]){
  await p.setViewportSize({width,height:900});await p.waitForTimeout(250);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.equal(await p.locator('.recruitment-chart-card:visible').count(),4);
 }
 assert.deepEqual(errors,[]);console.log('PASS weekly DataYes rates, filters, CSV, monthly regression, hover, click, touch, modal, modes, bounded sizing and PNG');
}finally{await b.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
