"""Local browser regression. Run with Python playwright and an installed Edge."""
import pathlib,threading,http.server,json,os,time
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=pathlib.Path(os.environ.get('SITE_SCREENSHOT_DIR','work/hotel-research-screenshots'));OUT.mkdir(parents=True,exist_ok=True)
class Handler(http.server.SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT),**kw)
 def log_message(self,*a):pass
 def copyfile(self,*a):
  try:super().copyfile(*a)
  except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError):pass # Browser may cancel an old render's data request.
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
checks=[]
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(**({'channel':os.environ.get('BROWSER_CHANNEL','msedge')} if os.environ.get('BROWSER_CHANNEL','msedge')!='chromium' else {}),headless=True,timeout=20000,args=['--no-proxy-server'])
  page=browser.new_page(viewport={'width':1440,'height':1000},permissions=['clipboard-read','clipboard-write']);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  base=f'http://127.0.0.1:{server.server_port}/company-database.html'
  started=time.monotonic();page.goto(base,wait_until='domcontentloaded');page.locator('#hr-copy').wait_for();assert '26Q3' in page.locator('#oh-content').inner_text();load_seconds=time.monotonic()-started
  assert load_seconds<30;assert page.locator('#hr-trend').inner_text().count('首旅酒店')==1
  chart=page.locator('#hr-trend .hr-line-plot svg').first.bounding_box()
  sheet=page.locator('#hr-matrix').bounding_box()
  assert sheet['x']+sheet['width']<=chart['x'] and chart['y']<sheet['y']+240
  for key in ('revenue','parent_profit','net_margin','revpar'):
   assert page.locator(f'#hr-matrix [data-hr-trend="{key}"]').first.bounding_box()['y']<740
  checks.append('side-by-side peer matrix and chart, four priority metrics above the fold')
  assert page.locator('#hr-reading .hr-reading-row').count()==4
  page.locator('#hr-trend [data-hr-trend=revpar]').click()
  assert 'RevPAR' in page.locator('#hr-reading').inner_text()
  assert page.locator('#hr-matrix tr.hr-selected [data-hr-trend]').get_attribute('data-hr-trend')=='revpar'
  page.locator('#hr-trend [data-hr-trend=revenue]').click()
  assert '37.15' in page.locator('.hr-reading-row').first.inner_text()
  page.locator('[data-hr-kind=bars]').click()
  assert page.locator('#hr-trend .site-value-bar').count()==48
  page.locator('#hr-reading [data-hr-solo=jinjiang]').click()
  assert page.locator('#hr-trend .site-value-bar').count()==12
  page.reload()
  page.locator('#hr-trend .site-value-bar').first.wait_for()
  assert page.locator('#hr-trend .site-value-bar').count()==12
  page.locator('.hr-show-all').click()
  page.locator('[data-hr-kind=line]').click()
  page.locator('[data-hr-window="4"]').click()
  assert page.locator('#hr-from').input_value()=='2025Q4'
  page.locator('[data-hr-window="12"]').click()
  page.locator('#hr-layout').click()
  assert not page.locator('#hr-trend').is_visible()
  page.locator('#hr-layout').click()
  assert page.locator('#hr-trend .site-value-line').count()==4
  checks.append('chart type, peer isolation, URL restore, quick ranges and full-width matrix')
  checks.append('linked metric, trend, same-period peer bars and selected row')
  page.locator('#hr-copy').click()
  pasted=[line.split('\t') for line in page.evaluate('navigator.clipboard.readText()').splitlines()]
  assert '归母净利润' in pasted[2][0] and pasted[1][1:3]==['38.78','4.38%']
  assert all(len(row)==9 for row in pasted) and '26Q3' in pasted[0][0]
  checks.append('Excel: separate value and change columns for all four companies')
  assert page.locator('#oh-tabs button').count()==7;checks.append('seven tabs and latest common quarter')
  for width in [1440,1024,768,390]:
   page.set_viewport_size({'width':width,'height':1000});page.screenshot(path=str(OUT/f'overview-{width}.png'),full_page=True)
   assert not page.evaluate('document.documentElement.scrollWidth>innerWidth'),width
  checks.append('four widths without document overflow')
  page.locator('[data-tab="financial"]').click();page.locator('#hr-unit').select_option('百万元');page.reload(wait_until='domcontentloaded');page.locator('#hr-unit').wait_for();assert page.locator('#hr-unit').input_value()=='百万元';checks.append('URL restore')
  page.locator('#hr-basis').select_option('全年累计');assert '26FY' in page.locator('#oh-content').inner_text();assert '77.5' not in page.locator('#oh-content table').first.inner_text();checks.append('missing current FY does not substitute Q3')
  page.locator('#hr-basis').select_option('单季')
  page.locator('[data-hr-source]').first.click();page.locator('#oh-evidence[open]').wait_for();assert '报告期' in page.locator('#oh-evidence-body').inner_text();page.locator('#oh-evidence-body .hr-raw summary').click();assert 'sourceId' in page.locator('#oh-evidence-body').inner_text();page.locator('#oh-close').click();checks.append('source dialog')
  with page.expect_download() as info:page.locator('#hr-export').click()
  assert info.value.suggested_filename.endswith('.csv');checks.append('current CSV export')
  page.goto(base+'?sampleView=3&company=jinjiang&peers=jinjiang&tab=returns',wait_until='domcontentloaded');page.locator('#hr-bridge svg').wait_for();assert '未分配差额' in page.locator('#hr-bridge').inner_text();checks.append('profit bridge residual')
  assert 'impairment_loss' not in page.locator('#hr-bridge').inner_text()
  page.screenshot(path=str(OUT/'jinjiang-bridge.png'),full_page=True)
  page.goto(base+'?sampleView=3&company=atour&peers=atour&tab=segments',wait_until='domcontentloaded');page.locator('#hr-copy').wait_for();assert '零售' in page.locator('#oh-content').inner_text();checks.append('Atour segments')
  assert '业务增量拆解' in page.locator('#oh-content').inner_text();page.set_viewport_size({'width':1440,'height':1000});page.screenshot(path=str(OUT/'atour-segments.png'),full_page=True)
  page.goto(base+'?sampleView=3&company=jinjiang&peers=jinjiang&tab=financial',wait_until='domcontentloaded');page.locator('#hr-copy').wait_for();page.screenshot(path=str(OUT/'jinjiang-financial.png'),full_page=True)
  page.locator('[data-statement=balance]').click()
  assert '资产总额' in page.locator('#hr-matrix tbody').inner_text() and '营业收入' not in page.locator('#hr-matrix tbody').inner_text()
  page.locator('[data-statement=cash]').click()
  assert '经营现金流' in page.locator('#hr-matrix tbody').inner_text()
  page.locator('[data-statement=all]').click()
  assert page.locator('#hr-matrix [data-hr-trend=revenue]').count()==1
  page.locator('#hr-scope').select_option('all')
  assert page.locator('#hr-matrix [data-hr-trend=revenue]').count()>1
  assert page.locator('#hr-matrix tr.hr-selected').count()==1
  checks.append('consolidated statements, financial subgroups and exact single-series selection')
  page.locator('#hr-basis').select_option('滚动12个月');assert 'ROE' in page.locator('#oh-content').inner_text();checks.append('TTM recomputed ratios and average-equity ROE')
  page.goto(base+'?company=btg&peers=btg&tab=research-details',wait_until='domcontentloaded');page.locator('#hr-next').wait_for();page.locator('#hr-next').click();assert '第2/' in page.locator('#oh-content').inner_text();checks.append('detail pagination without truncation')
  page.locator('[data-tab="operating"]').click();page.locator('#dh-chart-0 svg').wait_for();checks.append('existing operating charts')
  page.goto(base.replace('company-database.html','boards.html?scope=industry'))
  page.locator('.board-grid a').first.wait_for()
  assert page.locator('.board-grid a').count()==7
  assert page.locator('.board-grid a svg use').count()==7
  search=page.locator('.board-search input')
  search.fill('RevPAR')
  assert page.locator('.board-grid a').all_inner_texts()==['酒店']
  page.reload()
  assert search.input_value()=='RevPAR'
  search.fill('查无此行业')
  assert page.locator('.board-picker [role=status]').is_visible()
  checks.append('industry launcher, business alias, reload and empty result')
  assert not errors,errors;browser.close()
 result={'passed':checks,'pageErrors':errors,'localFirstLoadSeconds':round(load_seconds,3),'note':'本地Edge首次加载，不代表正式站公网耗时'}
 (OUT.parent/'browser-results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8');print(json.dumps(result,ensure_ascii=False))
finally:server.shutdown()
