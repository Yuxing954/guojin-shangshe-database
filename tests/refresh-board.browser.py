"""Run with Playwright. Optional REFRESH_SHOTS writes screenshots outside the website."""
import os,csv,threading,json
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Local(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Local,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin='http://127.0.0.1:'+str(server.server_port)+'/'
out=os.environ.get('REFRESH_SHOTS')
def shot(name):
    if out:
        path=Path(out);path.mkdir(exist_ok=True,parents=True)
        page.screenshot(path=str(path/(name+'.png')))
def download(selector):
    with page.expect_download() as d:page.locator(selector).click()
    with d.value.path().open(encoding='utf-8-sig',newline='') as f:return list(csv.DictReader(f))
with sync_playwright() as pw:
    b=pw.chromium.launch(channel=os.environ.get('PLAYWRIGHT_CHANNEL') or None,headless=True)
    page=b.new_page(viewport={'width':1440,'height':975})
    page.set_default_timeout(10000)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(origin+'refresh.html')
    page.locator('[data-status=late]').wait_for()
    for w in [1920,1440,1280,1024,768,390,360]:
        page.set_viewport_size({'width':w,'height':975})
        page.wait_for_timeout(110)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
        assert page.locator('#watch-table tbody tr').first.evaluate('(el)=>el.getBoundingClientRect().width<=el.closest(".watch-scroll").clientWidth+1'),w
        if w in [1440,390,768]:shot('更新看板-'+str(w))
    page.set_viewport_size({'width':1440,'height':975})
    page.locator('#method').select_option('本机授权')
    assert page.locator('#watch-table tbody tr').count()==6
    assert 'method=' in page.url
    assert all(r['处理脚本']=='scripts/update_recruitment.py' for r in download('#download'))
    page.locator('[data-open=jobs-index]').click()
    page.locator('#watch-process summary').click()
    assert 'update_recruitment.py' in page.locator('#watch-process').inner_text()
    assert '保留上版' in page.locator('#watch-process').inner_text()
    shot('招聘流程')
    page.keyboard.press('Escape')
    page.locator('#reset').click()
    page.locator('[data-status=late]').click()
    assert page.locator('#state').input_value()=='late'
    if page.locator('tbody tr').count():
        data=download('#download')
        assert len(data)==page.locator('tbody tr').count() and all(x['状态']=='待更新' for x in data)
    page.locator('#reset').click()
    assert page.locator('#q').input_value()==''
    page.locator('.watch-next [data-next]').first.click()
    assert 'next=' in page.url and page.locator('tbody tr').count()>0
    page.locator('#reset').click()
    page.locator('#group').select_option('酒店')
    page.locator('#freq').select_option('周度')
    assert page.locator('#watch-table tbody tr').count()==3
    shot('酒店周度')
    page.locator('[data-open=industry]').click()
    page.locator('#series-export').wait_for()
    assert '2017-01-08' in page.locator('dialog[open]').inner_text()
    shot('酒店周度明细')
    page.reload()
    page.locator('#series-export').wait_for()
    assert page.locator('#group').input_value()=='酒店'
    data=download('#series-export')
    assert len(data)>400 and float(data[0]['数值'])>0
    page.keyboard.press('Escape')
    page.locator('#reset').click()
    page.locator('[data-tab=history]').click()
    page.locator('#q').fill('美国 CPI')
    page.locator('[data-open=us-cpi]').click()
    data=download('#series-export')
    assert data[-1]['期间']=='1913-01' and len(data)>=1366
    assert data[-1]['来源'] and data[-1]['原始链接']
    shot('宏观历史明细')
    page.keyboard.press('Escape')
    page.locator('#q').fill('锦江 600754')
    for k in ('companies-jinjiang','value-600754.SH'):
        page.locator('[data-open="'+k+'"]').click()
        data=download('#series-export')
        assert data[0]['数值'] and len(data)>100
        page.keyboard.press('Escape')
    page.locator('#q').fill('国际旅游 日本')
    assert page.locator('#watch-table tbody tr').count()==4
    page.locator('#watch-table tbody button').first.click()
    assert download('#series-export')[-1]['期间']=='1995'
    page.keyboard.press('Escape')
    page.locator('#reset').click()
    page.locator('[data-sort=first]').click()
    shot('历史覆盖')
    page.locator('[data-tab=log]').click()
    assert page.locator('#watch-table tbody tr').count()>100
    shot('更新记录')
    page.locator('[data-tab=runs]').click()
    page.locator('#watch-runs').get_by_text('读取失败').first.wait_for()
    assert page.locator('#watch-runs tbody a').count()==5
    page.locator('[data-tab=board]').click()
    page.route('**/data/refresh/status.json',lambda r:r.abort())
    page.locator('#reload').click()
    page.locator('#problem').get_by_text('刷新失败',exact=False).wait_for()
    assert page.locator('#watch-table tbody tr').count()>300
    page.unroute('**/data/refresh/status.json')
    page.goto(origin+'boards.html?scope=companies')
    page.locator('.board-index a[href="company-history.html"]').click()
    page.wait_for_url('**/company-history.html*')
    page.locator('.site-refresh-link').click()
    page.wait_for_url('**/refresh.html*')
    assert not errors,errors
    b.close()
server.shutdown()
print('PASS 7 widths, due and schedule filters, 5 historical exports, persisted links, records, offline fallbacks, directory navigation')
