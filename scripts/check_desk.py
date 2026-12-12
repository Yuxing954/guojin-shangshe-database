"""Fail closed on stale or inconsistent desk / industry extracts. Run after both builds."""
from collections import Counter
import json
from math import isclose, isfinite
from urllib.parse import urlsplit
from build_desk import ROOT, build, read, table, delta
from meituan_data import estimates


def require(value, message):
    if not value:
        raise ValueError(message)


def verify():
    desk = json.loads((ROOT/'scripts/desk-index.json').read_bytes())
    require(desk == build(), 'Desk projection is stale')
    require(delta(0, 2) == -100 and delta(0, 0) is None and delta(None, 3) is None
            and delta(2, 0, True) == 2, 'Zero or percentage-point regression')
    groups = desk['groups']
    require(set('酒店 免税 旅游 三峡游轮 餐饮 黄金珠宝 美团 企业招聘 线上数据 跨境电商'.split()) <= groups.keys(),
            'Missing industry')
    for group, series in groups.items():
        require(len(set(r['name'] for r in series)) == len(series), group+' duplicate metric')
        require(any(r['values'] for r in series), group+' has no chart')
        for row in series:
            key = group+' '+row['name']
            require(row['source'] and row.get('asOf') and (ROOT/row['path']).is_file(), key+' source')
            target = urlsplit(row['href'])
            require(not target.netloc and (ROOT/target.path).is_file(), key+' target')
            values = row['values']
            if values:
                periods = [p for p, _ in values]
                require(row['unit'] and periods == sorted(set(periods)), key+' unit / order')
                require(isfinite(values[-1][1]) and all(v is None or isfinite(v) for _,v in values), key+' value')
                if len(values)>1:
                    require(row['previousPeriod'] == periods[-2], key+' prior period')
                if row.get('previousChange') is not None:
                    require(len(values)>1 and values[-2][1] is not None, key+' missing prior')
            else:
                require(row.get('text'), key+' no reading')
    expected, _ = estimates()
    for row, key in zip(groups['美团'], ('food','flash','elephant'), strict=True):
        obs = [r for r in expected if r[key] is not None][-1]
        require(row['values'][-1] == [obs['period'],obs[key]], 'Forecast in desk '+key)
    hotel = {r['period_id']:r for r in table('hotel_industry_weekly')
             if r['region']=='全国' and r['segment']=='全部'}
    occ = next(x for x in groups['酒店'] if 'OCC' in x['name'])
    week,value = occ['values'][-1]
    base = hotel.get(str(int(week[:4])-1)+week[4:],{}).get('occupancy_rate')
    require(occ['pp'] and isclose(value,float(hotel[week]['occupancy_rate'])*100,abs_tol=1e-6),'OCC unit')
    if base:
        require(isclose(occ['change'],value-float(base)*100,abs_tol=.0001),'OCC points')
    supply = read('dining/supply')
    seen = set()
    for store in supply['stores']:
        key = store['brand'],store['period']
        require(key not in seen and store['period'] in supply['sources'],str(key))
        require(store['opening']+store['added']-store['closed']==store['ending'],str(key)+' balance')
        seen.add(key)
    sales, qty, price = (r['values'][-1] for r in groups['线上数据'])
    require(sales[0] == qty[0] == price[0] and qty[1]>0 and
            isclose(sales[1]*10000/qty[1],price[1],abs_tol=.001),'Sample weighted price')
    items = desk['items']
    require(len(set(r['href'] for r in items))==len(items),'Duplicate article or daily')
    for r in items:
        require(r['kind'] in ('观点','日报') and r['title'],r['href'])
        if r['kind']=='日报':
            issue=read('daily/onepage/'+r['date'])
            require(issue.get('publicationStatus','published')=='published',r['date'])
    codes = [r['code'] for r in desk['companies']]
    require(len(codes)==len(set(codes))==len(read('history/companies-index')['rows']),'Company coverage')
    print('Verified:',len(groups),'groups',sum(map(len,groups.values())),'metrics',len(codes),'companies',
          Counter(r['kind'] for r in items))


if __name__=='__main__':
    verify()
