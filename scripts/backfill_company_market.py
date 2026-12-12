"""Daily market snapshots. Keep observation date independent of reporting period.
python scripts/backfill_company_market.py --fetch --cache ../.cache/market
"""
import argparse, datetime as dt, hashlib, json, time
from urllib.parse import urlencode
from pathlib import Path
from backfill_companies import ROOT, OUT, TZ, HOTELS, coverage, dump

URL='https://datacenter-web.eastmoney.com/api/data/v1/get'
SOURCE='东方财富公开估值分析'
COLUMNS=['TRADE_DATE','CLOSE_PRICE','PE_TTM','PB_MRQ','PS_TTM','TOTAL_MARKET_CAP','PCF_OCF_TTM']
LABELS=['交易日','收盘价','PE-TTM','PB-MRQ','PS-TTM','总市值','市现率（经营现金流 TTM）']

def acquire(cache,code):
    import requests
    query=dict(reportName='RPT_VALUEANALYSIS_DET',columns=','.join(['SECUCODE',*COLUMNS]),filter=f'(SECUCODE="{code}")',
               sortColumns='TRADE_DATE',sortTypes=-1,pageSize=5000,pageNumber=1,source='WEB',client='WEB')
    url=URL+'?'+urlencode(query)
    response=requests.get(url,timeout=25,headers={'User-Agent':'Mozilla/5.0','Referer':'https://data.eastmoney.com/'})
    response.raise_for_status()
    result=response.json().get('result')
    if not result or not result.get('data') or result['pages']!=1 or result['count']!=len(result['data']):
        raise ValueError('empty or incomplete response')
    raw=dict(url=url,checkedAt=dt.datetime.now(TZ).isoformat(timespec='seconds'),
             sha256=hashlib.sha256(response.content).hexdigest(),data=result['data'])
    if any(r['SECUCODE']!=code for r in raw['data']):raise ValueError('security mismatch')
    dump(cache/f'{code}.json',raw)

def build(cache,selected,fetch,refresh):
    cache.mkdir(exist_ok=True,parents=True)
    OUT.mkdir(exist_ok=True,parents=True)
    index=OUT/'companies-market-index.json'
    prev={c['code']:c for c in json.loads(index.read_bytes())['rows']} if index.exists() else {}
    companies=[c for c in coverage() if c['code'].endswith(('.SH','.SZ','.BJ'))]
    missing=[]
    for c in companies:
        code=c['code']
        if selected and code not in selected:continue
        path=cache/f'{code}.json'
        if refresh or (fetch and not path.exists()):
            try:acquire(cache,code)
            except Exception as e:
                print(code,'failed',str(e)[:80],flush=True)
                missing.append(code)
                continue
            time.sleep(.25)
        if not path.exists():
            missing.append(code)
            continue
        raw=json.loads(path.read_bytes())
        rows=[]
        for x in reversed(raw['data']):
            day=x['TRADE_DATE'][:10]
            dt.date.fromisoformat(day)
            if x['SECUCODE']!=code or day>raw['checkedAt'][:10] or (rows and day<=rows[-1][0]):
                raise ValueError((code,day,'invalid date or code'))
            values=[x[col] for col in COLUMNS[1:]]
            if any(n is not None and not isinstance(n,(int,float)) for n in values):raise ValueError((code,day,'invalid value'))
            rows.append([day,*values])
        p=f'data/history/companies-market-{code}.json'
        if (ROOT/p).exists():
            old=json.loads((ROOT/p).read_bytes())['rows']
            available={r[0] for r in rows}
            if any(r[0] not in available for r in old):raise ValueError(f'Lost historical trading day for {code}')
        meta=dict(code=code,name=c['name'],id=HOTELS.get(code,code.lower().replace('.','-')),
                  sector='酒店' if code in HOTELS else c['sector'],path=p,count=len(rows),firstPeriod=rows[0][0],lastPeriod=rows[-1][0],
                  source=SOURCE,updatedAt=raw['checkedAt'],observations=sum(x is not None for r in rows for x in r[1:]))
        dump(ROOT/p,dict(**meta,sourceUrl=raw['url'],sha256=raw['sha256'],columns=COLUMNS,labels=LABELS,rows=rows))
        prev[code]=meta
        print(code,len(rows),flush=True)
    rows=[prev[c['code']] for c in companies if c['code'] in prev]
    if not rows:raise ValueError('no market data')
    dump(index,dict(source=SOURCE,currency='CNY',columns=COLUMNS,labels=LABELS,
        units=['日期','元/股','倍','倍','倍','元','倍'],count=sum(r['count'] for r in rows),
        observations=sum(r['observations'] for r in rows),firstPeriod=min(r['firstPeriod'] for r in rows),
        lastPeriod=max(r['lastPeriod'] for r in rows),updatedAt=max(r['updatedAt'] for r in rows),rows=rows))
    if missing:raise SystemExit('Skipped unavailable securities: '+','.join(missing))

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache',required=True,type=Path)
    parser.add_argument('--code',action='append')
    parser.add_argument('--fetch',action='store_true')
    parser.add_argument('--refresh',action='store_true')
    args=parser.parse_args()
    if args.cache.resolve().is_relative_to(ROOT):parser.error('choose a local cache outside the website')
    build(args.cache,args.code,args.fetch,args.refresh)
