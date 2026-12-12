"""Regression for the seven-tab overseas workspace and exact-period comparisons."""
import pathlib,threading,http.server,json,os
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=pathlib.Path(os.environ.get('SITE_SCREENSHOT_DIR','work/overseas-screenshots'));OUT.mkdir(parents=True,exist_ok=True)
class Handler(http.server.SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT),**kw)
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(**({'channel':os.environ.get('BROWSER_CHANNEL','msedge')} if os.environ.get('BROWSER_CHANNEL','msedge')!='chromium' else {}),headless=True,args=['--no-proxy-server']);page=browser.new_page(viewport={'width':1440,'height':1000});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  url=f'http://127.0.0.1:{server.server_port}/overseas-hotels.html?peers=marriott,hilton,hyatt,ihg&tab=financial'
  page.goto(url,wait_until='networkidle');assert page.locator('#oh-tabs button').count()==7
  cells=page.locator('#oh-content table').first.locator('tbody tr').first.locator('td').all_text_contents();assert cells[1].startswith('7,005');assert cells[-1].replace('—','').strip()==''
  for width in [1440,1024,768,390]:
   page.set_viewport_size({'width':width,'height':1000});assert not page.evaluate('document.documentElement.scrollWidth>innerWidth');page.screenshot(path=str(OUT/f'overseas-financial-{width}.png'),full_page=True)
  page.locator('#oh-fin-period').select_option('2025FY');page.locator('h3',has_text='同报告期财务 · 25FY').wait_for()
  cells=page.locator('#oh-content table').first.locator('tbody tr').first.locator('td').all_text_contents()
  for i,company in enumerate(['marriott','hilton','hyatt','ihg'],1):
   records=json.loads((ROOT/f'data/companies/overseas/{company}.json').read_text(encoding='utf8'))['finance'];fy=[r for r in records if r['region']=='集团' and r['metric']=='营业收入' and r['period']=='2025FY'];quarters=[r for r in records if r['region']=='集团' and r['metric']=='营业收入' and r['period'] in ['2025Q1','2025Q2','2025Q3','2025Q4']]
   expected=fy[0]['value'] if fy else sum(r['value'] for r in quarters);assert fy or len(quarters)==4;assert cells[i].startswith(f'{expected:,.2f}')
  page.locator('[data-tab=brands]').click();page.locator('text=开业规模').wait_for();assert '10,241' in page.locator('#oh-content').inner_text();assert '1,059,806' in page.locator('#oh-content').inner_text()
  page.locator('[data-tab=returns]').click();page.locator('text=股东回报快照').wait_for();assert '10月28日' in page.locator('#oh-content').inner_text();assert '未来预测' not in page.locator('#oh-content').inner_text()
  page.reload(wait_until='networkidle');assert page.locator('[data-tab=returns]').get_attribute('aria-selected')=='true'
  page.locator('#company-picker>summary').click();page.locator('[data-company=hyatt]').click();page.wait_for_function("new URL(location.href).searchParams.get('peers').split(',').length===3")
  assert not errors;browser.close()
 result={'passed':['seven tabs','same-period financial with missing IHG Q3','four widths','complete-quarter FY derivation versus all four actual source datasets','explicit system totals','actual capital return date retained','URL restore','visible multi-select'],'pageErrors':errors}
 (OUT.parent/'overseas-browser-results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8');print(json.dumps(result,ensure_ascii=False))
finally:server.shutdown()
