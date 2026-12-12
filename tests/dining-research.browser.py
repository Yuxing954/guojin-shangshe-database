import sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
base=sys.argv[1].rstrip('/')+'/'
out=Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
source=json.loads((root/'data/dining/supply.json').read_bytes())
assert all(r['opening']+r['added']-r['closed']==r['ending'] for r in source['stores'])
with sync_playwright() as p:
 b=p.chromium.launch(channel='msedge')
 pg=b.new_page()
 pg.set_default_timeout(4700)
 errors=[]
 pg.on('pageerror',lambda err:errors.append(str(err)))
 pg.goto(base+'dining.html#tab=demand')
 pg.wait_for_selector('#dr-chart svg')
 for w in [1440,1024,768,390]:
  pg.set_viewport_size({'width':w,'height':900})
  for k in ['demand','supply','category','chain','finance','cost','brand']:
   pg.click('[data-dr='+k+']')
   pg.wait_for_selector('#matrix' if k=='brand' else '.dr-table')
   pg.wait_for_timeout(90)
   assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,k)
   if w in [390,1440]:
    pg.screenshot(path=str(out/f'{k}-{w}.png'))
   if k=='finance':
    pg.select_option('#dr-report','2026-06-30')
    assert pg.locator('.dr-table tbody tr').count()==10
    assert '223.37' in pg.inner_text('.dr-table')
   if k=='supply':
    pg.select_option('#dr-supply','必胜客')
    assert '必胜客' in pg.inner_text('#dr-chart')
   if k=='demand':
    pg.select_option('#dr-metric','revenue')
    assert '5,235' in pg.inner_text('.dr-stats') or '5235' in pg.inner_text('.dr-stats')
    pg.select_option('#dr-metric','above_ytd')
    pg.select_option('#dr-range','12')
    assert pg.locator('.dr-table').last.locator('tbody tr').count()==12
   if k=='chain' and w==1440:
    with pg.expect_download() as job:
     pg.locator('[data-dr-export]').first.click()
    assert '54%' in job.value.path().read_text(encoding='utf8')
  print(w,'OK',flush=True)
 pg.goto(base+'industry.html?panelSector=dining&panelView=tab%3Dsupply#dining')
 f=pg.frame_locator('#panel-dining')
 f.locator('#dr-supply').wait_for()
 f.locator('[data-dr=finance]').click()
 f.locator('#dr-report').wait_for()
 assert not errors,errors
 print('PASS embedded')
 b.close()
