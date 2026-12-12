'use strict';
const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),out=process.env.MACRO_SCREENSHOT_DIR;
const server=http.createServer((req,res)=>{let file;try{file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));}catch{res.writeHead(400);res.end();return;}if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}fs.readFile(file,(err,body)=>{if(err){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':{'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'}[path.extname(file)]||'text/plain'});res.end(body);});});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})}),page=await browser.newPage({viewport:{width:1512,height:1100},acceptDownloads:true}),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
  const ready=()=>page.waitForSelector('#indicators:not([hidden]) .macro-kpi',{state:'attached'});
  try{
    const start=Date.now();await page.goto(base+'/macro.html');await ready();
    assert.ok(page.url().includes('/macro.html?'));assert.equal(await page.locator('.macro-kpi').count(),6);
    assert.equal(await page.locator('#metric-list .macro-item').count(),17);assert.match(await page.locator('#overview-meta').innerText(),/17\/17/);
    assert.ok(!requests.some(url=>url.includes('predictions.json')));assert.match(await page.locator('#kpi-grid').innerText(),/50.1/);
    console.log('Initial local load including history:',Date.now()-start,'ms');
    async function checkCardGeometry(){
      const boxes=await page.locator('#indicators .macro-kpi').evaluateAll(nodes=>nodes.map(node=>{
        const b=node.getBoundingClientRect();
        const reading=node.querySelector('.macro-reading-row').getBoundingClientRect(),unit=node.querySelector('.macro-kpi-reading small').getBoundingClientRect(),style=getComputedStyle(node),innerWidth=node.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
        return {width:b.width,height:b.height,readingTop:reading.top-b.top,unitFits:unit.bottom<=reading.bottom+1,slotFillsWidth:Math.abs(reading.width-innerWidth)<=1,overflow:node.scrollHeight>node.clientHeight+1};
      }));
      assert.equal(boxes.length,6);
      assert.ok(Math.max(...boxes.map(b=>b.width))-Math.min(...boxes.map(b=>b.width))<=1,JSON.stringify(boxes));
      assert.ok(Math.max(...boxes.map(b=>b.height))-Math.min(...boxes.map(b=>b.height))<=1,JSON.stringify(boxes));
      assert.ok(boxes.every(b=>!b.overflow&&b.unitFits&&b.slotFillsWidth),'card content clipped: '+JSON.stringify(boxes));
      assert.ok(Math.max(...boxes.map(b=>b.readingTop))-Math.min(...boxes.map(b=>b.readingTop))<=1,'readings are misaligned: '+JSON.stringify(boxes));
    }
    await checkCardGeometry();
    assert.deepEqual(await page.locator('#kpi-grid [data-kpi]').evaluateAll(nodes=>nodes.map(node=>node.dataset.kpi)), ['cn-cpi','cn-retail','cn-pmi']);
    assert.equal(await page.locator('#context-grid .macro-kpi').count(),3);
    assert.equal(await page.locator('#recent-releases,#trend-presets,#mode,.macro-history,.macro-method,.macro-forecast-detail,#forecast-overview').count(),0);
    async function checkPlotWidth(){
      await page.waitForFunction(()=>{const svg=document.querySelector('#primary-chart svg');return svg&&Math.abs(svg.viewBox.baseVal.width-svg.closest('#primary-chart').clientWidth)<3;});
      const measured=await page.locator('#primary-chart svg').evaluate(svg=>{
        const b=svg.getBoundingClientRect(),matrix=svg.getScreenCTM();
        const xs=[...svg.querySelectorAll('polyline')].flatMap(line=>[...line.points].map(p=>new DOMPoint(p.x,p.y).matrixTransform(matrix).x));
        return {width:b.width,height:b.height,viewWidth:svg.viewBox.baseVal.width,plotWidth:Math.max(...xs)-Math.min(...xs),host:svg.closest('#primary-chart').clientWidth};
      });
      assert.ok(Math.abs(measured.viewWidth-measured.host)<3,JSON.stringify(measured));
      assert.ok(measured.plotWidth/measured.width>.65,'plot is squeezed: '+JSON.stringify(measured));
      assert.ok(measured.height>=250&&measured.height<=330,'plot height: '+JSON.stringify(measured));
    }
    async function checkAnnotationLayout(){
      await page.waitForFunction(()=>{const svg=document.querySelector('#primary-chart svg');return svg&&Math.abs(svg.viewBox.baseVal.width-svg.closest('#primary-chart').clientWidth)<3;});
      const layout=await page.locator('#primary-chart svg').evaluate(svg=>{
        const labels=[...svg.querySelectorAll('.site-value-label')].map(n=>({x:+n.getAttribute('x'),box:n.getBoundingClientRect()}));
        const ticks=[...svg.querySelectorAll('[data-chart-point]')].map(n=>({x:+n.getAttribute('cx'),title:n.textContent}));
        // No October 2025 CPI was published. The October 2026 YoY has no denominator.
        // For a gap spanning exactly Sep-Nov 2026, check its two calendar steps.
        const gaps=labels.slice(1).map((p,i)=>{
          const gap=p.x-labels[i].x;
          const missing=new URL(location.href).searchParams.get('indicator')==='us-cpi'&&
            ticks.some(t=>t.title.startsWith('2026-09')&&Math.abs(t.x-labels[i].x)<1)&&
            ticks.some(t=>t.title.startsWith('2026-11')&&Math.abs(t.x-p.x)<12)&&
            !ticks.some(t=>t.title.startsWith('2026-10'));
          return missing&&gap>170?gap/2:gap;
        });
        const overlap=labels.some((p,i)=>labels.some((q,j)=>i<j&&p.box.left<q.box.right&&q.box.left<p.box.right&&p.box.top<q.box.bottom&&q.box.top<p.box.bottom));
        // The chart breaks a line where a reading or its comparison period is missing.
        const segments=[...svg.querySelectorAll('polyline')].map(line=>{
          const points=line.points;
          return [points.getItem(0).x,points.getItem(points.numberOfItems-1).x];
        });
        const continuousGaps=gaps.filter((_,i)=>segments.some(([start,end])=>
          labels[i].x>=start-.02 && labels[i+1].x<=end+.02));
        return {width:svg.viewBox.baseVal.width,count:labels.length,gaps,continuousGaps,overlap};
      });
      assert.ok(layout.count>0&&layout.count<=Math.ceil(layout.width/72)+1,JSON.stringify(layout));
      assert.equal(layout.overlap,false,JSON.stringify(layout));
      if(layout.count>1)assert.ok(Math.min(...layout.gaps)>=60,JSON.stringify(layout));
      if(layout.continuousGaps.length){
        assert.ok(Math.max(...layout.continuousGaps)<=170,JSON.stringify(layout));
        assert.ok(Math.max(...layout.continuousGaps)-Math.min(...layout.continuousGaps)<=30,JSON.stringify(layout));
      }
    }
    assert.equal(await page.locator('#detail .site-value-option').count(),1);
    const valuesToggle=page.locator('#detail input[data-value-kind="value"]');
    assert(await valuesToggle.isChecked());assert(await page.locator('#detail .site-value-label').count()>0);
    await page.locator('#detail .site-value-menu > summary').click();
    await valuesToggle.uncheck();assert.equal(await page.locator('#detail .site-value-label').count(),0);
    await page.selectOption('#years','3');assert.equal(await valuesToggle.isChecked(),false);
    await valuesToggle.check();assert(await page.locator('#detail .site-value-label').count()>0);
    assert.equal(await page.locator('#detail .macro-trend-change b').evaluate(el=>getComputedStyle(el).fontSize),'16px');
    await checkPlotWidth();
    if(out){fs.mkdirSync(out,{recursive:true});await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(out,'宏观晨报-首屏.png'),fullPage:false});}
    await page.evaluate(()=>scrollTo(0,0));const beforeKpiClick=await page.evaluate(()=>scrollY);await page.locator('[data-kpi="cn-cpi"]').click();assert.match(await page.locator('#metric-title').innerText(),/CPI/);assert.equal(await page.evaluate(()=>scrollY),beforeKpiClick,'selecting a KPI should not jump to the trend detail');assert.equal(await page.locator('#comparison').count(),0);assert.equal(await page.locator('#comparison-chart').count(),0);
    assert.equal(await page.locator('.macro-chart svg').count(),1);assert.equal(new URL(page.url()).searchParams.has('comparison'),false);
    await page.locator('#years').selectOption('1');await page.reload();await ready();assert.equal(await page.locator('#years').inputValue(),'1');
    await page.locator('#primary-chart [data-chart-point]').first().focus();assert.ok(await page.locator('#primary-chart .research-tooltip').isVisible());assert.match(await page.locator('#primary-chart .research-tooltip').innerText(),/20\d{2}-\d{2}/);assert.doesNotMatch(await page.locator('#primary-chart .research-tooltip').innerText(),/发布|来源|计算/);
    if(out){fs.mkdirSync(out,{recursive:true});await page.locator('#primary-chart [data-chart-point]').first().evaluate(el=>el.blur());await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(out,'宏观核心指标-桌面.png'),fullPage:true});}
    await page.locator('[data-study=workspace]').click();await page.locator('#more-filters > summary').click();await page.locator('#frequency').selectOption('quarterly');assert.equal(await page.locator('#metric-list .macro-item').count(),2);
    await page.locator('#search').fill('不存在');await page.waitForFunction(()=>document.querySelector('#detail').textContent.includes('没有匹配'));assert.match(await page.locator('#detail').innerText(),/没有匹配/);assert.equal(await page.locator('#download-latest').isDisabled(),true);
    await page.locator('#reset-filters').click();await page.locator('#search').fill('社零');await page.waitForFunction(()=>document.querySelectorAll('#metric-list .macro-item').length===1);assert.equal(await page.locator('#metric-list .macro-item').count(),1);
    const download=page.waitForEvent('download');await page.locator('#download-latest').click();const csv=fs.readFileSync(await (await download).path(),'utf8');assert.equal(csv.split('\r\n').length,2);assert.match(csv,/社零/);
    const retailPeriod=['data/macro/automatic-series.json','data/history/public-latest.json']
      .map(pathname=>JSON.parse(fs.readFileSync(path.join(root,pathname),'utf8')).series['cn-retail']?.observations.at(-1).period)
      .filter(Boolean).sort().at(-1);
    assert.ok(csv.includes(retailPeriod));
    await page.locator('[data-study=overview]').click();await page.locator('[data-kpi="cn-pmi"]').click();assert.equal(await page.locator('#search').inputValue(),'');assert.match(await page.locator('.macro-latest').innerText(),/点/);
    await page.locator('[data-study=workspace]').click();await page.locator('#reset-filters').click();await page.locator('[data-country="US"]').click();await ready();await page.locator('[data-study=workspace]').click();assert.equal(await page.locator('#metric-list .macro-item').count(),14);assert.equal(await page.locator('#comparison').count(),0);
    await page.locator('#more-filters > summary').click();await page.locator('#health').selectOption('attention');assert.equal(await page.locator('#metric-list [data-id="us-cpi"]').count(),0);
    await page.locator('[data-study=overview]').click();await page.locator('[data-kpi="us-cpi"]').click();assert.equal(await page.locator('.macro-coverage').count(),0);
    assert.match(await page.locator('[data-kpi="us-cpi"] .macro-kpi-context').innerText(),/2025-10官方未发布/);assert.doesNotMatch(await page.locator('[data-kpi="us-fed-rate"]').innerText(),/数据滞后/);
    assert.equal(await page.locator('#comparison').count(),0);
    assert.match(await page.locator('#primary-chart #chart-title').textContent(),/同比/);assert.equal(await page.locator('#primary-chart .macro-chart-unit').textContent(),'同比（%）');await checkAnnotationLayout();
    for(const width of [1440,390])for(const years of ['1','5','0']){
      await page.setViewportSize({width,height:1000});await page.locator('#years').selectOption(years);await page.waitForTimeout(250);await checkAnnotationLayout();
    }
    await page.locator('[data-kpi="us-treasury10"]').click();await page.locator('#years').selectOption('0');assert.ok(await page.locator('#primary-chart [data-chart-point]').count()<=122);
    for(const width of [1920,1440,1024,768,390]){await page.setViewportSize({width,height:1000});await page.waitForTimeout(250);await checkPlotWidth();await checkCardGeometry();await checkAnnotationLayout();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);}
    await page.locator('[data-country="CN"]').click();await ready();
    for(const width of [1920,1440,1024,768,390]){await page.setViewportSize({width,height:1000});await page.waitForTimeout(250);await checkCardGeometry();}
    const cme=JSON.parse(fs.readFileSync(path.join(root,'data/gold-jewelry/macro.json'),'utf8'));
    const full=cme.fedwatchTables.at(-1);
    await page.goto(base+'/macro.html?country=CN&indicator=cn-cpi&comparison=cn-ppi&years=1');await ready();assert.equal(new URL(page.url()).searchParams.has('comparison'),false);
    if(out)await page.screenshot({path:path.join(out,'宏观核心指标-手机.png'),fullPage:true});
    await page.locator('[data-macro-section=forecasts]').click();await page.locator('[data-view="predictions"]').click();await page.waitForFunction(()=>document.querySelector('#prediction-list .pm-event'));assert.ok(requests.some(url=>url.includes('predictions.json')));
    assert.ok(await page.locator('#prediction-focus .pm-result').count()>0);
    await page.locator('#prediction-search').fill('降息25');
    const pm=JSON.parse(fs.readFileSync(path.join(root,'data/macro/predictions.json'),'utf8')),P=require('../scripts/prediction-model.js');
    const expected=P.groups(pm.markets,{query:'降息25',category:await page.locator('#prediction-category').inputValue(),wholeEvents:true}).length;
    assert.ok(expected>0);assert.equal(await page.locator('#prediction-list .pm-event').count(),expected);
    assert.match(await page.locator('#prediction-focus').innerText(),/维持不变/);
    await page.locator('.prediction-more-tools > summary').click();const predictionDownload=page.waitForEvent('download');await page.locator('#prediction-download').click();assert.match(fs.readFileSync(await (await predictionDownload).path(),'utf8'),/英文原文/);
    await page.clock.setFixedTime(new Date(full.retrievedAt));
    await page.goto(base+'/macro.html');await ready();
    await page.locator('[data-macro-section=forecasts]').click();
    await page.locator('[data-view="fedwatch"]').click();await page.waitForSelector('.fedwatch-kpi');
    assert.equal(await page.locator('.fedwatch-kpi').count(),3);assert.match(await page.locator('#fedwatch-status').innerText(),/获取/);
    await page.locator('.fedwatch-full-details>summary').click();assert.equal(await page.locator('.fedwatch-matrix tbody tr').count(),full.rows.length);
    assert.equal(await page.locator('.fedwatch-futures thead th').count(),full.futures.length);
    assert.doesNotMatch(await page.locator('#fedwatch-status').innerText(),/未提供/);assert.match(await page.locator('#fedwatch-status').innerText(),/获取/);
    for(let row=0;row<full.rows.length;row++){
      const cells=await page.locator('.fedwatch-matrix tbody tr').nth(row).locator('td').allInnerTexts();
      assert.equal(cells.length,full.columns.length);
      full.rows[row].probabilities.forEach((value,column)=>{if(value===null)assert.equal(cells[column],'—');else assert.equal(Number(cells[column].replace('%','')),value);});
    }
    const zeroIndex=full.rows[0].probabilities.findIndex(value=>value===0);assert.ok(zeroIndex>=0);assert.equal(await page.locator('.fedwatch-matrix tbody tr').first().locator('td').nth(zeroIndex).innerText(),'0%');
    const wholeDownload=page.waitForEvent('download');await page.locator('#fedwatch-table-download').click();
    const wholeCsv=fs.readFileSync(await (await wholeDownload).path(),'utf8');
    assert.equal(wholeCsv.split('\r\n').length,1+full.rows.length*full.columns.length+full.futures.length);
    for(const future of full.futures){assert.ok(wholeCsv.includes('"'+future.contract+'","'+future.contractMonth+'"'));assert.ok(wholeCsv.includes('"'+future.rawPrice+'"'));}assert.ok(wholeCsv.includes(full.retrievedAt));
    const laterMeeting=full.rows.at(-1).meetingDate;
    await page.locator('[data-fedwatch-meeting="'+laterMeeting+'"]').click();assert.equal(await page.locator('#fedwatch-meeting').inputValue(),laterMeeting);
    const history=cme.meetings.find(m=>m.meetingDate===laterMeeting).snapshots;
    const previous=history.filter(s=>s.retrievedAt&&s.retrievedAt!==full.retrievedAt).at(-1);
    assert.equal(await page.locator('#fedwatch-compare').inputValue(),previous?.retrievedAt||'');assert.equal(await page.locator('.fedwatch-range').count(),full.columns.length);
    for(const width of [1512,768,390]){await page.setViewportSize({width,height:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
    await page.setViewportSize({width:1512,height:1100});
    const firstMeeting=full.rows[0].meetingDate;
    await page.locator('#fedwatch-meeting').selectOption(firstMeeting);assert.ok((await page.locator('#fedwatch-content').innerText()).includes(firstMeeting));
    await page.locator('[data-macro-section=china]').click();await ready();assert.ok(await page.locator('#kpi-grid').isVisible());
    await page.route('**/data/macro/automatic-series.json',r=>r.fulfill({status:503,body:'unavailable'}));await page.goto(base+'/macro.html');await ready();assert.match(await page.locator('#data-warning').innerText(),/补充历史读取失败/);assert.ok(await page.locator('#retry').isVisible());await page.unroute('**/data/macro/automatic-series.json');await page.locator('#retry').click();await page.waitForFunction(()=>document.querySelectorAll('#metric-list .macro-item').length===17);await page.locator('#data-warning').waitFor({state:'hidden'});
    await page.route('**/data/macro/catalog.json',r=>r.fulfill({status:503,body:'unavailable'}));await page.goto(base+'/macro.html');await page.waitForFunction(()=>document.querySelector('#load-state').textContent.includes('读取失败'));assert.ok(await page.locator('#indicators').isHidden());assert.ok(await page.locator('#skeleton').isHidden());
    await page.unroute('**/data/macro/catalog.json');await page.locator('#retry').click();await ready();
    assert.deepEqual(errors,[]);console.log('PASS: no-jump KPI selection, single measured plot, compact detail without repeated sections, frequency/health/search filters, URL restore, CSV, chart keyboard access, daily performance, five viewport widths, lazy prediction loading, partial failure, full failure and retry.');
  }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});









