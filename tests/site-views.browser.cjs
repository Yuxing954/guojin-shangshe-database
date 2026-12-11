'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.SITE_SCREENSHOT_DIR;
const server=http.createServer((req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  const types={'.css':'text/css','.js':'text/javascript','.html':'text/html','.svg':'image/svg+xml','.json':'application/json'};
  fs.readFile(file,(err,body)=>err?res.writeHead(404).end():res.writeHead(200,{'Content-Type':(types[path.extname(file)]||'text/plain')+'; charset=utf-8'}).end(body));
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
  try{
    const context=await browser.newContext({viewport:{width:1440,height:940},permissions:['clipboard-read','clipboard-write']});
    await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(12000);
    const shot=async name=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,name+'.png')});}};
    const open=async file=>page.goto(origin+'/'+file,{waitUntil:'domcontentloaded'});
    const panel=key=>page.frameLocator('#panel-'+key);
    const ready=async key=>{
      await page.locator('#panel-'+key+'[data-state=ready]').waitFor({state:'visible'});
      const stamp=panel(key).locator('#asof.dashboard-asof');
      await stamp.locator('.dashboard-asof-value').waitFor({state:'visible'});
      const row=await stamp.evaluate(el=>{
        const rect=el.getBoundingClientRect(),value=el.querySelector('.dashboard-asof-value');
        return [el.querySelector('.dashboard-asof-label').textContent,rect.left,rect.height,
          getComputedStyle(el).marginBottom,getComputedStyle(value).fontWeight];
      });
      assert.deepEqual(row,['数据截至',0,28,'16px','600'],key+' reporting date');
    };
    const search=page.locator('.site-launcher input');
    await open('boards.html?scope=industry');
    assert.deepEqual(await page.locator('.site-nav nav a').allTextContents(),['行业数据','线上数据','宏观数据','重点公司','观点纪要','实时行情']);
    await page.keyboard.press('Control+k');await search.fill('600754');
    assert.equal(await page.locator('#site-options a').count(),1);
    assert.match(await page.locator('#site-options a').first().innerText(),/锦江酒店/);
    await search.fill('酒店');await search.press('ArrowDown');
    assert.equal(await search.getAttribute('aria-activedescendant'),'site-option-1');
    await search.press('ArrowUp');await shot('launcher');await search.press('Escape');
    assert.equal(await page.locator('dialog.site-launcher[open]').count(),0);
    await page.locator('.site-launch').click();await search.fill('出入境');await search.press('Enter');
    await ready('travel');const travel=panel('travel');
    assert.equal(await travel.locator('.site-nav').count(),0);
    await travel.locator('#domestic-period-scope').selectOption('ytd');
    await travel.locator('#domestic-period-kpis button').nth(1).click();
    assert.equal(await travel.locator('#domestic-period-charts article:visible').count(),1);
    assert.equal(await travel.locator('#domestic-quarter-spend svg').isVisible(),true);
    await travel.locator('#domestic-period-charts [data-travel-layout]:visible').first().click();
    assert.equal(await travel.locator('#domestic-period-charts article:visible').count(),3);
    await travel.locator('#domestic-period-kpis button').nth(1).click();
    await travel.locator('#domestic-period-year').press('Control+k');await search.waitFor();await search.press('Escape');
    await page.locator('.site-nav [data-view-copy]').click();
    const link=await page.evaluate(()=>navigator.clipboard.readText());
    assert.equal(new URL(link).hash,'#travel');
    const params=new URLSearchParams(new URL(link).searchParams.get('panelView'));
    assert.equal(params.get('metric'),'spend');assert.equal(params.get('domestic-period-scope'),'ytd');
    await page.locator('.site-nav [data-view-save]').click();await page.locator('.site-nav [data-view-save]').click();
    assert.equal(await page.locator('.site-saved a').count(),1);
    await page.locator('[data-key=dutyfree]').click();await ready('dutyfree');
    const duty=panel('dutyfree');await duty.locator('#hn-range').selectOption('24');
    await duty.locator('#view-monthly .site-reading-hit').nth(1).click();
    await page.waitForFunction(()=>new URLSearchParams(new URLSearchParams(location.search).get('panelView')).get('metric')==='shoppers');
    await page.reload();await ready('dutyfree');
    assert.equal(await duty.locator('#hn-range').inputValue(),'24');
    assert.equal(await duty.locator('#hn-metric').inputValue(),'shoppers');
    await page.locator('.site-saved a').click();await ready('travel');
    assert.equal(await travel.locator('#domestic-period-scope').inputValue(),'ytd');
    assert.ok(await travel.locator('#domestic-quarter-spend').isVisible());
    await page.locator('.site-nav [data-view-copy]').click();
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),link);
    console.log('PASS keyboard search, chart switching, copied URL, save, reload and filtered destination');
    for(const width of [1920,1440,1024,768,390,320]){
      await page.setViewportSize({width,height:940});await page.waitForTimeout(130);
      const geometry=await page.evaluate(()=>{
        const box=selector=>document.querySelector(selector).getBoundingClientRect();
        const doc=document.querySelector('#panel-travel').contentDocument;
        return {overflow:document.documentElement.scrollWidth>innerWidth+1||doc.documentElement.scrollWidth>doc.documentElement.clientWidth+1,
          clipped:innerWidth<=760&&box('.site-brand-name').right>box('.site-launch').left,
          covered:innerWidth<=760&&box('.site-launch').right>box('#site-products-toggle').left};
      });
      assert.deepEqual(geometry,{overflow:false,clipped:false,covered:false},'travel at '+width);
    }
    const noteButton=travel.locator('#asof .dashboard-asof-toggle'),notes=travel.locator('#asof-notes');
    assert.equal(await notes.isVisible(),false);await noteButton.press('Enter');
    assert.equal(await notes.isVisible(),true);assert.equal(await noteButton.getAttribute('aria-expanded'),'true');
    await noteButton.press('Space');assert.equal(await notes.isVisible(),false);
    assert.equal((await travel.locator('#asof').boundingBox()).height,28);
    await page.locator('.site-launch').click();await page.locator('.site-remove-saved').click();
    assert.equal(await page.locator('.site-saved a').count(),0);await search.press('Escape');
    await open('boards.html?scope=industry&token=private&password=private');
    await page.locator('.site-launch').click();await page.locator('.site-launcher [data-view-save]').click();
    const href=await page.locator('.site-saved a').getAttribute('href');
    assert.equal(href,origin+'/boards.html?scope=industry');await search.press('Escape');
    await page.evaluate(()=>localStorage.setItem('sinolink:views:/',JSON.stringify([{href:'javascript:alert(1)',name:'x'},{href:'https://example.org/boards.html',name:'y'}])));
    await page.reload();assert.equal(await page.locator('.site-saved a').count(),0);
    console.log('PASS narrow screens, saved-view removal and local URL restrictions');
    await page.setViewportSize({width:1440,height:940});
    await open('industry.html?panelSector=hotel#hotel');await ready('hotel');
    const hotel=panel('hotel'),week=hotel.locator('#week-select');
    const cutoff=await hotel.locator('#asof .dashboard-asof-value').textContent();
    assert.match(cutoff,/^\d{4}-\d{2}-\d{2}$/);
    assert.ok(await hotel.locator('#week-next').isDisabled());
    await hotel.locator('#week-prev').click();const selected=await week.inputValue();
    assert.equal(await hotel.locator('#asof .dashboard-asof-value').textContent(),cutoff);
    assert.notEqual(selected,'latest');await hotel.locator('#core-kpis [data-reading=occupancy_rate]').click();
    await page.waitForFunction(()=>{const p=new URLSearchParams(new URLSearchParams(location.search).get('panelView'));return p.get('metric')==='occupancy_rate'&&p.get('week')!=='latest';});
    await page.reload();await ready('hotel');assert.equal(await week.inputValue(),selected);
    assert.equal(await hotel.locator('#metric-switch [aria-pressed=true]').getAttribute('data-metric'),'occupancy_rate');
    assert.match(await hotel.locator('#trend-caption').textContent(),/百分点/);
    await hotel.locator('#week-next').click();assert.equal(await week.inputValue(),'latest');
    await hotel.locator('#core-kpis [data-reading=adr]').click();
    assert.match(await hotel.locator('#trend-caption').textContent(),/ADR/);
    for(const key of ['travel','tourism','dutyfree','dining','meituan','recruitment','hotel']){
      await page.locator('#sector-tabs [data-key='+key+']').click();await ready(key);
      assert.equal(new URL(page.url()).hash,'#'+key);
      assert.equal(await page.locator('#sector-tabs [aria-pressed=true]').count(),1);
      assert.equal(await panel(key).locator('.site-nav').count(),0);
      if(key==='tourism'){
        const series=JSON.parse(fs.readFileSync(path.join(root,'data/tourism/three-gorges-details.json'),'utf8')).records;
        const headers=panel(key).locator('#age-table th[data-period]');
        await headers.first().waitFor({state:'attached'});
        assert.deepEqual(await headers.allTextContents(),series.map(row=>row.period));
        assert.equal(await panel(key).locator('#company-table th[data-period]').count(),series.length);
      }
    }
    assert.match(await hotel.locator('#trend-caption').textContent(),/ADR/);
    console.log('PASS hotel navigation, weekly selection, KPI linkage, seven cached sectors');
    for(const country of ['CN','US']){
      await open('macro.html?view=indicators&country='+country);await page.locator('#kpi-grid .macro-kpi:visible').first().waitFor();
      for(const width of [1920,1440,1024,768,390]){
        await page.setViewportSize({width,height:940});await page.waitForTimeout(180);
        const sizes=await page.locator('#kpi-grid .macro-kpi:visible').evaluateAll(cards=>cards.map(c=>({height:c.offsetHeight,overflow:c.scrollWidth>c.clientWidth+1||c.scrollHeight>c.clientHeight+2})));
        assert.ok(sizes.length>=3);assert.equal(new Set(sizes.map(x=>x.height)).size,1,country+' '+width);
        assert.ok(sizes.every(s=>!s.overflow),country+' '+width+' '+JSON.stringify(sizes));
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      }
    }
    assert.deepEqual(errors,[]);console.log('PASS China and US KPI card geometry at five widths');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
