const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  try {
    const type = {'.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml'};
    res.setHeader('Content-Type', type[path.extname(file)] || 'text/plain');
    res.end(fs.readFileSync(file));
  } catch { res.writeHead(404).end(); }
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({headless: true, ...(process.env.RESEARCH_BROWSER_EXECUTABLE ? {executablePath: process.env.RESEARCH_BROWSER_EXECUTABLE} : {})});
    const page = await browser.newPage({viewport: {width: 1440, height: 1000}});
    const errors = [], requests = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => requests.push(r.url()));
    const base = 'http://127.0.0.1:' + server.address().port;
    page.setDefaultTimeout(9000);
    for(const width of [1440,1024,768,390]){
      await page.setViewportSize({width,height:860});
      await page.goto(base+'/research.html');
      await page.waitForSelector('.portal-research-title');
      assert.deepEqual(await page.locator('#research-tabs button').allTextContents(),['商社段子','全部段子']);
      assert.equal(await page.locator('nav a[href="research.html"]').first().textContent(),'市场观点');
      assert.equal(await page.locator('[data-kind="views"]').getAttribute('aria-pressed'),'true');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(process.env.SITE_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.SITE_SCREENSHOT_DIR,'views-'+width+'.png')});
      await page.locator('#next').click();
      assert.match(await page.locator('#page-label').innerText(),/^2 /);
      await page.locator('[data-kind="all_views"]').click();
      const title=await page.locator('.portal-research-title').first().innerText();
      await page.locator('#search').fill(title.slice(0,6));
      await page.locator('.portal-research-title').first().click();
      assert(await page.locator('#article-dialog').isVisible());
      assert((await page.locator('#article-body').innerText()).length>0);
      await page.locator('#close-article').click();
      await page.locator('#clear').click();
      await page.locator('#sector').selectOption('travel');
      assert.equal(new URL(page.url()).searchParams.get('sector'),'travel');
      console.log(width,'passed');
    }
    await page.goto(base+'/research.html?kind=minutes&scope=archived&asset=old&record=removed');
    await page.waitForSelector('.portal-research-title');
    assert.equal(new URL(page.url()).searchParams.get('kind'),'views');
    assert(!new URL(page.url()).searchParams.has('asset'));
    assert(!await page.locator('#article-dialog').isVisible());
    await page.goto(base+'/search.html?type=minutes');
    await page.waitForSelector('.resource-result');
    assert.equal(await page.locator('[data-kind="minutes"],a[href*="kind=minutes"]').count(),0);
    await page.locator('[data-kind="views"]').click();
    assert(await page.locator('a[href*="kind=views"]').count()>0);
    assert(!requests.some(url=>/\/(library|work-minutes|market-briefs)\.json|\/processed\//.test(url)));
    assert.deepEqual(errors,[]);
  } finally {if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
