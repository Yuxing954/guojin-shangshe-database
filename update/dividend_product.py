"""Refresh the merchant sector dividend product from Eastmoney public data tables."""
from concurrent.futures import ThreadPoolExecutor
import sys
import json
import math
from datetime import date, timedelta
from pathlib import Path
import requests

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data/products/dividend'
API = 'https://datacenter-web.eastmoney.com/api/data/v1/get'

def query(report, code, cols, extra='', sort='TRADE_DATE', key='SECURITY_CODE'):
    params = dict(reportName=report, columns=cols, filter=f'({key}="{code}")'+extra,
                  sortColumns=sort, sortTypes='-1', pageSize=500)
    rows = []
    for page in range(1, 100):
        res = requests.get(API, params={**params, 'pageNumber':page}, timeout=30)
        res.raise_for_status()
        obj = res.json()
        if obj.get('code') == 9201:
            return rows
        if not obj.get('success'):
            raise ValueError(obj.get('message'))
        rows.extend(obj['result']['data'])
        if page >= obj['result']['pages']:
            return rows
    raise ValueError('Unexpected pagination')

def collect(code, end):
    start = end.replace(year=end.year-5) if (end.month,end.day)!=(2,29) else end.replace(year=end.year-5,day=28)
    prices=query('RPT_VALUEANALYSIS_DET',code,'TRADE_DATE,CLOSE_PRICE,CHANGE_RATE,PB_MRQ,TOTAL_MARKET_CAP,TOTAL_SHARES,SECURITY_NAME_ABBR',f"(TRADE_DATE>'{start}')(TRADE_DATE<='{end}')")
    if not prices:
        raise ValueError('无可用行情')
    now=prices[0]
    day=date.fromisoformat(now['TRADE_DATE'][:10])
    divs=query('RPT_SHAREBONUS_DET',code,'EX_DIVIDEND_DATE,REPORT_DATE,PRETAX_BONUS_RMB,BONUS_IT_RATIO,ASSIGN_PROGRESS',f"(EX_DIVIDEND_DATE>'{day-timedelta(days=365)}')(EX_DIVIDEND_DATE<='{day}')",sort='EX_DIVIDEND_DATE')
    cash=0
    adjustment=1
    events=[]
    for row in divs:
        if row['ASSIGN_PROGRESS']!='实施分配':continue
        adjustment*=1+(row['BONUS_IT_RATIO'] or 0)/10
        dps=(row['PRETAX_BONUS_RMB'] or 0)/10
        cash+=dps/adjustment
        events.append([row['EX_DIVIDEND_DATE'][:10],dps])
    latest_distribution = next((r for r in divs if r['ASSIGN_PROGRESS']=='实施分配'
                                and (r['REPORT_DATE'] or '')[:4]==str(day.year)
                                and (r['PRETAX_BONUS_RMB'] or 0)>0), None)
    arrangement = None
    if latest_distribution:
        period = latest_distribution['REPORT_DATE'][5:10]
        label = {'03-31':'一季度','06-30':'中期','09-30':'三季度','12-31':'年度'}.get(period,period)
        arrangement = f"{label}每10股派{latest_distribution['PRETAX_BONUS_RMB']:g}元"
    pb=[r['PB_MRQ'] for r in prices if r['PB_MRQ'] is not None]
    forecasts=query('RPT_WEB_RESPREDICT',code,'ALL',sort='SECURITY_CODE')
    eps={r['YEAR'+str(i)]:r['EPS'+str(i)] for r in forecasts for i in range(1,5) if r['YEAR_MARK'+str(i)]=='E'}
    profit=lambda year: eps[year]*now['TOTAL_SHARES']/1e8 if eps.get(year) is not None else None
    buy=query('RPTA_WEB_GETHGLIST_NEW',code,'DIM_SCODE,UPDATEDATE,REPURNUM,REPURSTARTDATE',f"(UPDATEDATE>='{day.year}-01-01')(UPDATEDATE<='{day}')",sort='UPDATEDATE',key='DIM_SCODE')
    rep=any((r['REPURNUM'] or 0)>0 and (r['REPURSTARTDATE'] or '')[:4]==str(day.year) for r in buy)
    return dict(code=code,name=now['SECURITY_NAME_ABBR'],date=str(day),price=now['CLOSE_PRICE'],cash=cash,events=events,
        distribution=arrangement,cap=now['TOTAL_MARKET_CAP']/1e8,yieldPct=100*cash/now['CLOSE_PRICE'],pb=now['PB_MRQ'],
        percentile=100*sum(v<=now['PB_MRQ'] for v in pb)/len(pb) if pb and now['PB_MRQ'] is not None else None,
        change=100*(math.prod(1+r['CHANGE_RATE']/100 for r in prices[:10])-1) if len(prices)>=10 and all(r['CHANGE_RATE'] is not None for r in prices[:10]) else None,
        profit26=profit(2026),profit27=profit(2027),pe=now['CLOSE_PRICE']/eps[2026] if (eps.get(2026) or 0)>0 else None,
        repurchase='已实施回购' if rep else '待核实')

def coverage():
    companies = json.loads((ROOT/'data/coverage-companies.json').read_text(encoding='utf8'))['companies']
    pool = {c['code'].split('.')[0]: c['sector'] for c in companies
            if c['code'].endswith(('.SH', '.SZ', '.BJ'))}
    return pool

def refresh():
    end = date.today()
    pool = coverage()
    def fetch_one(item):
        code, sector = item
        row = collect(code, end)
        row['sector'] = sector
        return row

    with ThreadPoolExecutor(max_workers=4) as workers:
        rows = list(workers.map(fetch_one, pool.items()))
    stamp = max(r['date'] for r in rows)
    current = [r for r in rows if r['date'] == stamp]
    for row in rows:
        if row['date'] != stamp:
            print(row['code'], '行情截至', row['date'], file=sys.stderr)
    DATA.mkdir(parents=True,exist_ok=True)
    path = DATA/(stamp+'.json')
    if path.exists():
        previous = json.loads(path.read_text(encoding='utf8'))
        if ({r['code'] for r in previous['rows']} & pool.keys()) - {r['code'] for r in current}:
            raise ValueError('本期缺少已有公司记录')
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps({'date':stamp,'retrieved':str(end),'rows':current},ensure_ascii=False,indent=2),encoding='utf8')
    tmp.replace(path)
    dates=sorted((p.stem for p in DATA.glob('????-??-??.json')),reverse=True)
    (DATA/'index.json').write_text(json.dumps(dates),encoding='utf8')
    print(stamp,len(current),'companies')

if __name__=='__main__':
    refresh()
