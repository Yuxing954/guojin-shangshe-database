// Real local data. No synthetic values are written to production.
'use strict';
const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 fs.readFile(file,(error,body)=>{if(error){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':({'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.csv':'text/csv; charset=utf-8'})[path.extname(file)]||'text/plain'}).end(body);});
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch(),base='http://127.0.0.1:'+server.address().port;
 try{
 const context=await browser.newContext({viewport:{width:1400,height:1100}});await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 for(const url of ['industry.html#dutyfree','industry.html#hotel','industry.html#gold','industry.html#dining','hotel-dashboard.html','dutyfree-dashboard.html','gold-jewelry.html','macro.html','consumption-macro.html','dining.html']){
   console.log('Checking chart '+url);await page.goto(base+'/'+url,{waitUntil:'domcontentloaded'});
   const id=url.split('#')[1],scope=url.startsWith('industry.html#')&&['hotel','dutyfree','dining'].includes(id)?page.frameLocator('#panel-'+id):page;
   if(scope!==page){await page.waitForFunction(id=>{const f=document.getElementById('panel-'+id),m=f?.contentDocument?.querySelector('body > main,body > .wrap');return m&&Math.abs(f.offsetHeight-m.getBoundingClientRect().height-8)<3;},id);await page.waitForTimeout(500);}
   const svg=scope.locator('svg.site-interactive-chart:visible:not(.macro-spark)').first();await svg.waitFor({timeout:20000});await svg.scrollIntoViewIfNeeded();
   const box=await svg.boundingBox();await page.mouse.move(box.x+box.width*.4,box.y+box.height*.4);
   const tooltip=scope.locator('.site-chart-tooltip:not([hidden])');await tooltip.waitFor();assert.ok((await tooltip.innerText()).trim().length>4,url+' exact value tooltip');assert.doesNotMatch(await tooltip.innerText(),/来源：|发布：|计算值|已固定|÷/,url+' concise tooltip');
   await svg.click();assert.equal(await tooltip.getAttribute('data-pinned'),'true',url+' pin');
   const pinned=await tooltip.innerText();await page.mouse.move(2,2);assert.equal(await tooltip.innerText(),pinned,url+' retained outside plot');
   await svg.press('End');await svg.press('Escape');assert.equal(await scope.locator('.site-chart-tooltip:not([hidden])').count(),0,url+' dismiss');
   await page.setViewportSize({width:390,height:900});await page.waitForTimeout(700);await svg.scrollIntoViewIfNeeded();await svg.click();await tooltip.waitFor();
   const bounds=await tooltip.boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=391,url+' mobile tooltip bounds');
   await svg.press('Escape');await page.setViewportSize({width:1400,height:1100});await page.waitForTimeout(250);
 }
 
 // The old consumption route redirects to macro. Its current trend picker
 // and US housing starts each show one published series, with a range picker.
 for(const [url,id,title,unit] of [
   ['consumption-macro.html?indicator=retail','cn-retail','社零当月同比','%'],
   ['macro.html?country=US&indicator=us-housing-starts','us-housing-starts','新屋开工','千套']
 ]){
   await page.goto(base+'/'+url);
   const chart=page.locator('#primary-chart'),selector=page.locator('#quick-indicator');
   await chart.locator('svg.site-interactive-chart').waitFor();
   assert.equal(new URL(page.url()).pathname,'/macro.html');
   if(id==='cn-retail')await selector.selectOption(id);
   assert.equal(await selector.inputValue(),id);
   assert.equal(new URL(page.url()).searchParams.get('indicator'),id);
   assert.equal(await page.locator('#metric-title').innerText(),title);
   assert.ok((await chart.locator('.macro-chart-unit').textContent()).includes(unit));
   const dots=chart.locator('circle[data-chart-point]'),count=await dots.count(),last=await dots.last().textContent();
   await page.locator('#years').selectOption('1');
   assert.ok(await dots.count()>0&&await dots.count()<count,id+' narrower range');
   assert.equal(await dots.last().textContent(),last,id+' latest value remains in range');
   await page.locator('#years').selectOption('5');
   assert.equal(await dots.count(),count);
   // Preserve the three original paired-renderer checks separately from the
   // new single-series UI. Retail amounts come from official monthly data,
   // not from the macro headline, which may already be a growth rate.
   const rows=await page.evaluate(async id=>{
     const get=async path=>(await fetch(path)).json();
     if(id==='cn-retail'){
       const feed=await get('data/consumption-macro/observations.json');
       return feed.observations.filter(r=>r.indicatorId==='retail'&&r.frequency==='monthly'&&r.basis==='month')
         .map(r=>({period:r.period,value:r.value,change:r.yoy})).sort((a,b)=>a.period.localeCompare(b.period));
     }
     const [catalog,snapshot,automatic,latest]=await Promise.all(
       ['macro/catalog','macro/snapshot','macro/automatic-series','history/public-latest'].map(path=>get('data/'+path+'.json')));
     MacroModel.mergeAutomatic(catalog,snapshot,automatic);
     MacroModel.mergeLatest(catalog,snapshot,latest);
     const spec=catalog.series.find(s=>s.id===id);
     return MacroModel.chartRows(spec,snapshot.series[id],'yoy',0).map(r=>({period:r.period,value:r.value,change:r.chartValue}));
   },id);
   assert.ok(rows.some(r=>Number.isFinite(r.value)&&Number.isFinite(r.change)),id+' reported value and YoY');
   for(const mode of ['combo','value','change']){
     const rendered=await page.evaluate(({rows,unit,mode})=>{
       const el=document.createElement('div');
       el.innerHTML=SiteCharts.paired(rows,{unit,...(mode==='combo'?{}:{mode})}).html;
       return ['.site-value-bar','.site-change-line','.site-axis-label'].map(css=>el.querySelectorAll(css).length);
     },{rows,unit:id==='cn-retail'?'亿元':unit,mode});
     assert.equal(rendered[0],mode==='change'?0:rows.filter(r=>Number.isFinite(r.value)).length,id+' value bars');
     assert.equal(rendered[1]>0,mode!=='value',id+' YoY line');
     assert.equal(rendered[2],mode==='combo'?2:1,id+' axes');
   }
   console.log('PASS macro indicator, time range and paired modes '+id);
 }

 async function pairedState(host,mode){
   const chart=page.locator(host);
   assert.equal(await chart.locator('.site-value-bar').count()>0,mode!=='change',host+' '+mode+' values');
   assert.equal(await chart.locator('.site-change-line').count()>0,mode!=='value',host+' '+mode+' YoY');
   assert.equal(await chart.locator('.site-axis-label').count(),mode==='combo'?2:1,host+' '+mode+' axes');
 }
 async function modes(control,host){
   await page.waitForSelector(host+' svg.site-paired-chart');
   assert.equal(await page.locator(control).inputValue(),'combo',host+' default combo');
   await pairedState(host,'combo');
   for(const mode of ['value','change','combo']){
     await page.locator(control).selectOption(mode);
     await pairedState(host,mode);
   }
 }
 await page.goto(base+'/dining.html');
 await page.locator('#dining-tabs [data-dr=demand]').click();
 await modes('#dr-mode','#dr-chart');
 await page.goto(base+'/dutyfree-dashboard.html');await page.waitForSelector('#hn-growth .site-value-bar');
 await pairedState('#hn-growth','combo');
 // Hainan now exposes a metric selector. Check it plus its three rendering
 // modes and exercise the user-visible mode selector on the Korea tab.
 for(const metric of ['shoppers','sales']){
   await page.locator('#hn-metric').selectOption(metric);
   assert.match(await page.locator('#hn-trend-title').innerText(),metric==='sales'?/购物金额/:/购物人次/);
   await pairedState('#hn-growth','combo');
 }
 for(const mode of ['value','yoy','combo']){
   await page.evaluate(mode=>{trendModes.hn=mode;renderHainan();},mode);
   await pairedState('#hn-growth',mode==='yoy'?'change':mode);
 }
 await page.locator('#tabs [data-view=korea]').click();
 await modes('#kr-mode','#kr-sales-chart');
 await page.goto(base+'/hotel-dashboard.html');await page.waitForSelector('#main-chart .site-paired-chart');assert.equal(await page.locator('#mode-switch [aria-pressed=true]').getAttribute('data-mode'),'combo');
 for(const mode of ['value','change','combo']){
   await page.locator('#mode-switch [data-mode='+mode+']').click();
   await pairedState('#main-chart',mode);
 }
 await page.locator('#metric-switch [data-metric=occupancy_rate]').click();assert.match(await page.locator('#main-chart .site-change-axis').first().textContent(),/百分点/);
 await page.goto(base+'/gold-jewelry.html');await page.locator('[data-view=demand]').click();await page.waitForSelector('#retail-chart .site-paired-chart');assert.ok(await page.locator('#volume-chart .site-paired-chart').count()>0);
 assert.deepEqual(errors,[]);console.log('PASS: 10 chart pages, whole-area hover, pinned click, leave, keyboard and narrow-screen bounds');
 const touch=await browser.newContext({viewport:{width:390,height:900},hasTouch:true,isMobile:true});await touch.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 const phone=await touch.newPage();await phone.goto(base+'/dutyfree-dashboard.html');const chart=phone.locator('#hn-growth');await chart.waitFor();await phone.waitForSelector('#hn-growth.site-interactive-chart');await chart.tap();
 assert.equal(await phone.locator('.site-chart-tooltip:not([hidden])').getAttribute('data-pinned'),'true');console.log('PASS: touch tap shows and pins actual monthly value');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});

