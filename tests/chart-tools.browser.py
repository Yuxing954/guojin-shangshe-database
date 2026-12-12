"""Run against the actual site, e.g. python tests/chart-tools.browser.py http://127.0.0.1:8000 ."""
import os
from pathlib import Path
import struct
import sys
from playwright.sync_api import sync_playwright

base=sys.argv[1].rstrip('/')+'/'
evidence=Path(os.environ['CHART_EVIDENCE']) if os.environ.get('CHART_EVIDENCE') else None
if evidence:
    evidence.mkdir(parents=True,exist_ok=True)

with sync_playwright() as p:
    browser=p.chromium.launch(channel=os.getenv('BROWSER_CHANNEL','msedge'))
    page=browser.new_page(viewport=dict(width=1440,height=900),accept_downloads=True)
    page.set_default_timeout(8000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    # Inspect the exported TSV without overwriting the operator's clipboard.
    page.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.savedTSV=s}})")
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
    dialog=page.locator('dialog.ct-sheet')
    rows=dialog.locator('tbody tr')

    def click(name):
        dialog.get_by_role('button',name=name,exact=True).click()

    def save_chart(filename):
        with page.expect_download() as job:
            click('高清 PNG')
        result=job.value
        data=result.path().read_bytes()
        assert data.startswith(b'\x89PNG')
        width,height=struct.unpack('>II',data[16:24])
        assert width>=1800 and height>=500 and len(data)>15000
        if evidence:
            result.save_as(evidence/filename)

    for width in (1440,1024,768,390):
        page.set_viewport_size(dict(width=width,height=844 if width==390 else 900))
        page.goto(base+'hotel-dashboard.html#view=overview&window=12')
        page.locator('#metric-switch [data-metric=occupancy_rate]').click()
        button=page.locator('#main-chart .ct-open')
        button.wait_for()
        assert button.count()==1
        button.scroll_into_view_if_needed()
        if evidence:
            page.screenshot(path=evidence/f'hotel-{width}.png')
        button.click()
        dialog.wait_for()
        assert rows.count()==12,rows.count()
        assert '百分点' in dialog.inner_text() and '酒店之家' in dialog.inner_text()
        if evidence:
            page.screenshot(path=evidence/f'detail-{width}.png')
        click('复制 Excel')
        page.wait_for_function("window.savedTSV?.includes('百分点')")
        data=page.evaluate('window.savedTSV').splitlines()
        assert len(data)==15 and '酒店之家' in data[-1]
        click('两期对比')
        assert rows.count()==2 and '百分点' in rows.first.inner_text()
        dialog.locator('select').first.select_option(index=0)
        diff=float(data[-2].split('\t')[1])-float(data[2].split('\t')[1])
        assert abs(float(rows.first.locator('td').nth(3).inner_text())-diff)<1e-5
        click('全部明细')
        if width in (1440,390):
            save_chart(f'export-{width}.png')
        click('关闭')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print('PASS',width)
    checks=[('online.html','#trend'),('macro.html','#primary-chart'),('hotel-dashboard.html#view=monthly','#hm-charts'),
            ('dutyfree-dashboard.html','.dutyfree-plot'),('industry.html?panelSector=hotel#hotel','#main-chart')]
    for path,host in checks:
        page.goto(base+path,wait_until='domcontentloaded')
        target=page.frame_locator('#panel-hotel') if path.startswith('industry') else page
        target.locator(host+' .ct-open').first.click()
        dialog.wait_for()
        assert rows.count()>1
        if path=='online.html':
            page.get_by_role('button',name='历年同期',exact=True).click()
            assert rows.count()==12
            assert dialog.locator('th').count()>=3
            dialog.locator('select:visible').select_option(index=1)
            assert '同比' in dialog.locator('th').first.inner_text()
            click('全部明细')
            assert rows.count()==18
        assert dialog.evaluate('n=>n.getBoundingClientRect().right<=innerWidth')
        page.keyboard.press('Escape')
        dialog.wait_for(state='detached')
        print('PASS',path)
    assert not errors,errors
    browser.close()
