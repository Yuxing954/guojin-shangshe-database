"""Use a local static server. Usage: python tests/desk.browser.py http://127.0.0.1:8000/"""
import csv
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

base = sys.argv[1].rstrip('/')+'/'
root = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads((root / path).read_bytes())


def export(page):
    with page.expect_download() as job:
        page.click('#export')
    with job.value.path().open(encoding='utf-8-sig', newline='') as stream:
        return list(csv.DictReader(stream))


with sync_playwright() as runtime:
    browser = runtime.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL','msedge'))
    page = browser.new_page(viewport=dict(width=1440,height=900))
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base) else route.abort())
    page.route('**/desk-index.json', lambda route: route.fulfill(status=503,body=''),times=1)
    page.goto(base)
    page.click('#desk-state button')
    page.wait_for_selector('#watch-table tbody tr')
    page.wait_for_function("document.getElementById('basis').textContent.includes('预测')")
    assert page.locator('#watch-table tbody tr').count()==len(read('data/history/companies-index.json')['rows'])
    print('PASS failure, retry, coverage')
    for group,rows in read('scripts/desk-index.json')['groups'].items():
        page.select_option('#industry',group)
        assert page.locator('#pulse-list > *').count()==len(rows)
        for button in page.locator('#pulse-list button').all():
            button.click()
            assert page.locator('#plot-title').inner_text().startswith(button.locator('strong').inner_text())
            assert page.locator('#pulse-chart circle').count()>0
    page.select_option('#window','24')
    page.locator('#pulse-chart svg').hover()
    page.wait_for_selector('.site-chart-tooltip:visible')
    print('PASS industry series, ranges, hover')
    rows=export(page)
    assert len(rows)==len(read('data/history/companies-index.json')['rows'])
    page.locator('[data-star]').first.click()
    page.click('#favorites')
    assert len(export(page))==1
    page.click('#favorites')
    for i in range(2):
        page.locator('[data-pick]').nth(i).click()
    page.click('#compare')
    page.click('[data-sort=name]')
    assert len(export(page))==2
    page.click('#compare')
    page.fill('#find-company','00000000000')
    assert page.is_disabled('#export')
    page.fill('#find-company','600754')
    assert '锦江' in page.inner_text('#watch-table')
    print('PASS export, favorites, compare, sort and empty filter')
    page.fill('#query','no-entry-'*60)
    assert '没有' in page.inner_text('#papers')
    page.click('#reset-news')
    page.click('#next')
    assert '2 /' in page.inner_text('#hits')
    page.locator('#calendar-mode').scroll_into_view_if_needed()
    page.wait_for_function("!!document.getElementById('month').innerText")
    page.click('#calendar-mode')
    page.locator('[data-day]').first.click()
    assert page.locator('#on-date a').count()
    page.emulate_media(color_scheme='dark')
    assert page.locator('.appearance-select').count()==0
    assert page.evaluate("getComputedStyle(document.documentElement).colorScheme")=='light'
    page.keyboard.press('Control+k')
    page.click('.jump-mode')
    page.fill('.site-launcher input','行业景气')
    page.keyboard.press('Enter')
    assert not page.locator('.site-launcher').is_visible()
    print('PASS research pagination, calendar, fixed light and in-page search')
    page.locator('#opinions a').first.click()
    page.wait_for_selector('#article-dialog[open]')
    assert '调研' in page.inner_text('#article-title') or len(page.inner_text('#article-title'))>6
    assert len(page.inner_text('#article-dialog'))>180
    page.click('#close-article')
    assert not page.locator('[data-kind=minutes]').count()
    page.click('[data-kind=all_views]')
    page.wait_for_selector('#results [data-entry]')
    print('PASS source article, close and market views')
    page.goto(base+'company-history.html?code=600754.SH')
    page.wait_for_selector('#matrix tbody')
    page.select_option('#change','cagr')
    page.wait_for_function("document.querySelector('#chartHead').innerText.includes('CAGR')")
    meta=next(r for r in read('data/history/companies-index.json')['rows'] if r['code']=='600754.SH')
    rev={r['report']:r['revenue'] for r in read(meta['path'])['rows'] if r.get('revenue')}
    expected=((rev['2025/FY']/rev['2022/FY'])**(1/3)-1)*100
    assert f'{expected:.2f}' in page.inner_text('#matrix'),expected
    page.goto(base+'company-history.html?mode=market&code=600754.SH')
    page.wait_for_selector('#matrix tbody')
    page.click('.desk-actions button:last-child')
    assert page.locator('#matrix thead th').count()<=61 and len(export(page))>60
    print('PASS three-year CAGR and full export across pages')
    page.set_viewport_size(dict(width=390,height=844))
    for path in ['online.html','dining.html','index.html','boards.html?scope=companies','research.html']:
        page.goto(base+path)
        page.wait_for_timeout(600)
        if path=='online.html':
            page.locator('#kpis [role=button]').last.click()
            assert page.input_value('#metric')=='均价'
        if path=='dining.html':
            page.wait_for_selector('#brand-curve svg')
            page.select_option('#category','茶饮')
        if path=='index.html':
            page.click('#site-products-toggle')
            assert page.locator('#site-products-panel').is_visible()
            assert not page.locator('.appearance-select').count()
            assert page.evaluate("getComputedStyle(document.documentElement).colorScheme")=='light'
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),path
    assert not errors,errors
    print('PASS mobile, shopping prices, dining and light-only navigation')
    browser.close()
