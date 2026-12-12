"""Verify live rendered data, saved indicators and exports against a static checkout."""
import csv
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
data=json.loads((root/'scripts/desk-index.json').read_bytes())
url=sys.argv[1].rstrip('/')+'/'
out=Path(sys.argv[2]) if len(sys.argv)>2 else None
if out:out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as p:
    b=p.chromium.launch(channel='msedge',args=['--no-proxy-server'])
    for w in (1440,390,768,1024,1920):
        pg=b.new_page(viewport=dict(width=w,height=844 if w==390 else 900),color_scheme='dark')
        pg.set_default_timeout(8000)
        errors=[]
        pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        def shot(name):
            if out:pg.screenshot(path=out/f'{name}-{w}.png')
            assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth'),(name,w)
            assert pg.evaluate("getComputedStyle(document.documentElement).colorScheme")=='light'
        pg.goto(url+'boards.html?scope=industry')
        pg.wait_for_selector('#sector-matrix tbody tr')
        assert pg.locator('#sector-matrix tbody tr').count()==sum(map(len,data['groups'].values()))
        shot('matrix')
        if w>760:
            pg.click('.rail-control')
            pg.click('#site-products-toggle')
            assert pg.locator('#site-products-panel a').first.is_visible()
            shot('rail')
            pg.click('.rail-control')
        pg.select_option('#sector-matrix select','酒店')
        pg.locator('#sector-matrix [data-pin]').first.click()
        pg.click('[data-only]')
        assert pg.locator('#sector-matrix tbody tr').count()==1
        with pg.expect_download() as job:pg.click('[data-csv]')
        with job.value.path().open(encoding='utf-8-sig') as f:rows=list(csv.DictReader(f))
        assert len(rows)==1 and rows[0]['指标']=='全国 RevPAR'
        v=data['groups']['酒店'][0]
        assert abs(float(rows[0]['增速变化（百分点）'])-(v['change']-v['previousChange']))<1e-5
        pg.goto(url)
        pg.wait_for_selector('.pinned-list a')
        pg.wait_for_selector('#desk-changes a')
        assert 'RevPAR' in pg.inner_text('#pinned-metrics')
        assert pg.get_attribute('#pin-current','aria-pressed')=='true'
        shot('home')
        pg.click('#pin-current')
        assert pg.locator('#pinned-metrics').is_hidden()
        pg.select_option('#industry','线上数据')
        pg.locator('#pulse-list button').last.click()
        pg.click('#pulse-chart .ct-open')
        assert '均价' in pg.inner_text('dialog.ct-sheet')
        assert '元/件' in pg.inner_text('dialog.ct-sheet')
        assert pg.locator('dialog.ct-sheet tbody tr').count()==12
        pg.keyboard.press('Escape')
        pg.click('#pin-current')
        assert '均价' in pg.inner_text('#pinned-metrics')
        assert not errors,errors
        print('PASS',w,flush=True)
        pg.close()
    b.close()
