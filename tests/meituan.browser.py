"""Verify the actual source, separate estimates from forecasts and test embedded URLs."""
import csv,json,os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright


base=sys.argv[1].rstrip('/')+'/'
out=Path(sys.argv[2]) if len(sys.argv)>2 else None
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from meituan_data import read,validate,PATH
revisions=read(PATH)
with sync_playwright() as pw:
    b=pw.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL','msedge'))
    for w in (1440,390,768,1024):
        page=b.new_page(viewport={'width':w,'height':844 if w==390 else 900})
        page.set_default_timeout(6000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/meituan/versions.json',lambda r:r.fulfill(status=503,body=''),times=1)
        page.goto(base+'meituan.html')
        page.click('#retry')
        page.wait_for_selector('#mt-source tbody tr')
        for i,v in enumerate(revisions['versions']):
            rows,meta=validate({**revisions,'versions':revisions['versions'][:i+1]})
            page.select_option('#mt-version',v['version'])
            assert page.locator('#mt-source tbody tr:visible').count()==len(rows)
            assert page.locator('#mt-chart .is-forecast').count()==sum(r['forecast'] and r['flash'] is not None for r in rows)
            if out:
                out.mkdir(exist_ok=True,parents=True)
                page.screenshot(path=out/f'after-{w}.png',full_page=True)
            page.click('[data-mt-series=mix]')
            page.select_option('#mt-scope','estimated')
            valid=[r for r in rows if not r['forecast']]
            assert page.locator('#mt-source tbody tr:visible').count()==len(valid)
            assert page.locator('#mt-chart .is-forecast').count()==0
            assert page.input_value('#mt-month')==valid[-1]['period']
            with page.expect_download() as dl:page.click('#mt-export')
            with dl.value.path().open(encoding='utf-8-sig') as f:actual=list(csv.DictReader(f))
            assert len(actual)==len(valid)
            for r,t in zip(valid,actual):
                raw=r['foodUE'] or ''
                protected="'"+raw if raw.startswith('+') or (raw.startswith('-') and '～' in raw) else raw
                assert r['period']==t['月份'] and protected==t['餐饮外卖UE（元）']
                assert t['选定版本']==v['version'] and t['口径']=='专家测算'
            page.reload()
            page.wait_for_selector('#mt-source tbody tr')
            assert page.input_value('#mt-scope')=='estimated'
            page.select_option('#mt-scope','all')
            page.click('[data-mt-series=flash]')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.goto(base+'industry.html?panelSector=meituan&panelView=mtScope%3Destimated#meituan')
        page.wait_for_selector('#industry-stage[data-state=ready]')
        frame=page.frame_locator('#panel-meituan')
        assert frame.locator('#mt-source tbody tr:visible').count()==len(valid)
        frame.locator('#mt-scope').select_option('all')
        page.wait_for_function("decodeURIComponent(location.search).includes('mtScope=all')")
        assert not errors,errors
        print('PASS versions, retry, forecasts, CSV, embedded view',w)
        page.close()
    b.close()
