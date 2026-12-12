"""Build a reproducible, compact read-only projection of the public dashboard files."""
import csv
from datetime import date
import json
import re
import statistics
from pathlib import Path
from collections import defaultdict
from urllib.parse import quote
if __package__:
    from .meituan_data import estimates
else:
    from meituan_data import estimates

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'


def read(path):
    return json.loads((DATA / (path+'.json')).read_text(encoding='utf-8-sig'))


def table(path):
    with (DATA / (path+'.csv')).open(encoding='utf-8-sig') as stream:
        return list(csv.DictReader(stream))


def num(x):
    return None if x in (None, '') else float(x)


def delta(v, p, pp=False):
    if v is not None and p is not None and (pp or p > 0):
        return round(v-p if pp else (v/p-1)*100, 4)


def pulse():
    groups = defaultdict(list)

    def add(group, title, unit, source, href, rows, field, yoy=None, factor=1, period='period', pp=False):
        records = sorted(rows, key=lambda r:r[period])
        data = {r[period]: round(num(r[field])*factor, 6) if num(r.get(field)) is not None else None for r in records}
        assert len(data) == len(records), title
        row = next((r for r in records[::-1] if data[r[period]] is not None), None)
        if row is None:
            return
        last = row[period]
        def compare(r):
            if not r or yoy=='skip':return None
            current=r[period]
            reported=num(r.get(yoy)) if yoy else None
            return reported if reported is not None else delta(data[current],data.get(str(int(current[:4])-1)+current[4:]),pp)
        change=compare(row)
        # Preserve calendar slots, including gaps. Do not label a stale observation as the prior period.
        match=re.fullmatch(r'(\d{4})([-QW])(\d+)',last)
        if match:
            year,mark,slot=match.groups()
            year,slot=int(year),int(slot)
            for _ in range(23):
                slot-=1
                if not slot:
                    year-=1
                    slot={'-':12,'Q':4,'W':date(year,12,28).isocalendar().week}[mark]
                key=str(year)+mark+str(slot).zfill(1 if mark=='Q' else 2)
                if key<records[0][period]:break
                data.setdefault(key,None)
        values = [[p,v] for p,v in sorted(data.items()) if p<=last][-24:]
        prior=values[-2][0] if len(values)>1 else None
        previous=next((r for r in records if r[period]==prior),None)
        groups[group].append(dict(name=title,unit=unit,source=source,href=href,values=values,
            change=change,pp=pp,previousChange=compare(previous),previousPeriod=prior,asOf=row.get('end_date',last)))

    def link(key,view=''):
        return 'industry.html?panelSector='+key+('&panelView='+quote(view) if view else '')+'#'+key

    hotel = [r for r in table('hotel_industry_weekly') if r['region']=='全国' and r['segment']=='全部']
    for title,field,unit in [('全国 RevPAR','revpar','元'),('平均房价 ADR','adr','元'),('入住率 OCC','occupancy_rate','%'),('客房供给 · 15 间及以上','room_count_15plus','万间')]:
        add('酒店',title,unit,'酒店之家 · 同周',link('hotel','view=structure' if unit=='万间' else 'view=overview&metric='+('occ' if field=='occupancy_rate' else field)),
            hotel,field,factor={'%':100,'万间':.0001}.get(unit,1),period='period_id',pp=unit=='%')
    add('酒店','华住入住 ADR','元','酒店之家 · 同周',link('hotel','view=groups'),
        [r for r in table('hotel_group_weekly') if r['group']=='华住' and r['region']=='全国'],'stay_adr',period='period_id')
    for t,k,u,y in [('购物金额','shopping_sales_cny_100m','亿元','sales_yoy_pct'),('购物人次','shoppers_10k','万人次','shoppers_yoy_pct'),('客单价','spend_per_shopper_cny','元','spend_per_shopper_yoy_pct')]:
        add('免税',t,u,'海南离岛免税',link('dutyfree','monthly'),table('dutyfree_monthly'),k,y,period='period_id')
    for t,k,u in [('国内出游 · 累计','trips','亿人次'),('国内旅游花费 · 累计','spend','亿元')]:
        add('旅游',t,u,'文旅部',link('travel','domestic'),read('tourism/domestic-official')['cumulative'],k,k+'YoY')
    border = [r for r in read('tourism/inbound-official')['border'] if re.fullmatch(r'q[1-4]',r['scope'])]
    for t,k in [('外国人入境','foreignIn'),('内地居民出境','mainlandOut')]:
        add('旅游',t,'万人次','国家移民管理局 · 单季',link('travel','inbound'),border,k,k+'YoY')
    for t,k,u,y in [('旅客量','passengers','万人次','passengersYoY'),('发船量','sailings','艘次','sailingsYoY'),('床位载客率','load','%','loadYoYPp')]:
        add('三峡游轮',t,u,'三峡游轮月报',link('tourism'),[r for r in table('tourism/three-gorges-cruises') if r['scope']=='monthly'],k,y,pp=u=='%')
    retail = read('consumption-macro/observations')['observations']
    for g,k,t in [('餐饮','catering','餐饮收入'),('餐饮','above_catering','限额以上餐饮'),('黄金珠宝','category_5','限上金银珠宝零售')]:
        add(g,t,'亿元','国家统计局 · 当月','national-retail.html?basis=month',[r for r in retail if r['indicatorId']==k and r['basis']=='month'],'value','yoy')
    brands = table('douyin-brand-monthly')
    for brand in ['周大福','周大生','中国黄金']:
        rows = [r for r in brands if brand in r['品牌']]
        if rows:
            add('黄金珠宝',brand+' · 抖音','亿元','抖音样本销售','online.html?brand='+quote(rows[0]['品牌']),rows,'销售额',factor=1e-8,period='月份')
    for k,t,u,y,s in [('新增招聘帖数(个)','新增招聘帖','万个','帖数同比(%)',.0001),('招聘年均薪资(元/年)','招聘年均薪资','万元','薪资同比(%)',.0001),('本月周数','合并周数','周',None,1)]:
        add('企业招聘',t,u,'通联 · 周度合并',link('recruitment'),table('recruitment/monthly'),k,y,s,'月份')
    rows,meta = estimates()
    for t,k in [('餐饮外卖','food'),('闪购','flash'),('小象超市','elephant')]:
        add('美团',t+'日均','万单',meta['source']+' · 专家测算',link('meituan'),rows,k)
        groups['美团'][-1]['updated']=meta['published']
    # Use a complete panel for the sample total and the quantity-weighted price.
    months=defaultdict(dict)
    names={r['品牌'] for r in brands}
    for r in brands:
        if r['品牌'] in months[r['月份']]:
            raise ValueError('Duplicate Douyin brand/month')
        months[r['月份']][r['品牌']]=r
    totals=[]
    for period,batch in sorted(months.items()):
        if set(batch)!=names or any(not r['销售额'] or not r['销量'] for r in batch.values()):
            totals.append(dict(period=period))
            continue
        sales=sum(float(r['销售额']) for r in batch.values())
        qty=sum(float(r['销量']) for r in batch.values())
        totals.append(dict(period=period,sales=sales,qty=qty,price=sales/qty if qty else None))
    for k,t,unit,scale in [('sales','销售额','亿元',1e-8),('qty','销量','万件',1e-4),('price','均价','元/件',1)]:
        add('线上数据',t,unit,f'抖音 · {len(names)} 品牌完整样本','online.html',totals,k,factor=scale)
    exports = read('macro/automatic-series')['series']['cn-exports-monthly']['observations']
    add('跨境电商','货物出口同比 · 美元','%','全国货物出口，非跨境电商单独口径','macro.html?view=indicators&indicator=cn-exports-monthly',exports,'value','skip')
    return groups


def tracking(groups):
    prices = {}
    sectors = defaultdict(lambda:defaultdict(list))
    for meta in read('history/companies-market-index')['rows']:
        data = json.loads((ROOT/meta['path']).read_bytes())
        assert data['columns'][:3] == ['TRADE_DATE','CLOSE_PRICE','PE_TTM']
        series = sorted(data['rows'])
        day,price,pe = series[-1][:3]
        prices[meta['code']] = dict(day=day,price=price,move=delta(price,series[-2][1]) if len(series)>1 else None,
                                    pe=pe,trend=[[r[0],r[1]] for r in series[-20:]])
        for d,_,v,*rest in series[-756:]:
            if v and v>0:
                sectors[meta['sector']][d].append(v)
    summary = []
    for sector,days in sectors.items():
        medians = [[d,round(statistics.median(v),4)] for d,v in sorted(days.items()) if len(v)>=2]
        if not medians:
            continue
        d,pe = medians[-1]
        summary.append(dict(name=sector,day=d,pe=pe,count=len(days[d]),trend=medians[-20:],
                            n=len(medians),rank=sum(v<=pe for _,v in medians)/len(medians)*100))
    companies = []
    for meta in read('history/companies-index')['rows']:
        code=meta['code']
        raw=json.loads((ROOT/meta['path']).read_bytes())
        rows=[r for r in raw['rows'] if r.get('revenue') is not None]
        info=dict(code=code,name=meta['name'],sector=meta['sector'],**prices.get(code,{}))
        if rows:
            row=rows[-1]
            info.update(revenue=row['revenue']/1e8,currency=row['currency'],period=row['report'],basis=row['basis'])
            if meta['name'] in ['小商品城','安克创新','致欧科技','赛维时代'] and len(groups['跨境电商'])<5:
                annual=[r for r in rows if r['report'].endswith('/FY') and r['currency']==row['currency']]
                if annual:
                    for r in annual:
                        r['year']=r['report'][:4]
                    # Restrict to a single reporting basis for each fiscal year.
                    unique={r['year']:r for r in annual}
                    last=int(max(unique))
                    series=[[str(y),round(unique[str(y)]['revenue']/1e8,8) if str(y) in unique else None]
                            for y in range(max(int(min(unique)),last-11),last+1)]
                    groups['跨境电商'].append(dict(name=info['name']+' · 年营收',values=series[-12:],unit='亿'+row['currency'],
                        change=delta(series[-1][1],unique.get(str(int(series[-1][0])-1),{}).get('revenue',0)/1e8),
                        previousPeriod=series[-2][0] if len(series)>1 else None,
                        previousChange=delta(series[-2][1],unique.get(str(int(series[-2][0])-1),{}).get('revenue',0)/1e8) if len(series)>1 else None,
                        updated=meta['updatedAt'],pp=False,href='company-history.html?code='+code,asOf=series[-1][0],source=meta['source']+' · 集团合并'))
        companies.append(info)
    return companies,summary


def research(companies):
    items=[]
    recent=next(db for db in read('research/recent')['dbs'] if db['id']=='views')
    for r in recent['rows']:
        topic=re.search(r'/topic/(\d+)',r.get('原文链接',''))
        if not topic:
            continue
        body=r['内容'].strip()
        signed='【国金商社】' in body[:10]
        if not signed and len(items)>=100:
            continue
        lines=[s.strip() for s in re.sub(r'<[^>]*>','',body).splitlines() if s.strip()]
        if not lines:
            continue
        title=re.sub(r'^[\W_]*(?:国金商社】)?[\W_]*','',lines[0],count=1).strip()
        title=re.sub(r'^(?:红包|太阳|玫瑰|咖啡|礼物|庆祝|强|爱心|抱拳)\]\s*','',title)
        title=title or r['标题']
        hit=[c for c in companies if c['name'].removesuffix('-S') in title]
        items.append(dict(title=title,summary=' '.join(lines[1:])[:125] if signed else '',
            date=r['时间'][:10],time=r['时间'],href='research.html?kind=views&topic='+topic[1],
            author='国金商社' if signed else r['作者'],signed=signed,kind='观点',
            sector=' '.join(sorted({c['sector'] for c in hit})),company=' '.join(c['name'] for c in hit)))
    for date in read('daily/index')['dates']:
        path=DATA/'daily'/'onepage'/(date+'.json')
        if not path.is_file():
            continue
        issue=read('daily/onepage/'+date)
        if (issue.get('schemaVersion')==2 and issue.get('date')==date and
                issue.get('publicationStatus','published')=='published' and
                any(issue.get(k) for k in ('dailySummaryPoints','dailySummary','headline','focus','industryUpdates','companyAnnouncements'))):
            items.append(dict(date=date,kind='日报',title=issue.get('headline') or '国金商社日报',href='daily.html?date='+date))
    return sorted(items,key=lambda x:x['date'] or '',reverse=True)


def build():
    groups=pulse()
    companies,sectors=tracking(groups)
    dining=read('dining/observations')
    for k,t in [('haidilao','海底捞'),('taier','太二'),('jiumaojiu','九毛九')]:
        rows=[r for r in dining['records'] if r['brandId']==k and r.get('raw') and r['scope']=='month']
        if rows:
            r=max(rows,key=lambda v:v['period'])
            groups['餐饮'].append(dict(name=t+' · '+r['metric'],unit='',text=r['raw'],asOf=r['period'],
                href='dining.html#brand='+k,source=r['dataNature'],values=[]))
    covered={r['code'] for r in read('coverage-companies')['companies']}
    for c in companies:
        c['covered']=c['code'] in covered
    gold=read('gold-jewelry/live')
    if gold.get('price') is not None:
        groups['黄金珠宝'].append(dict(name=gold['name'],text=str(gold['price'])+' '+gold['unit']+' · '+gold['source'],
            asOf=gold['asOf'][:16].replace('T',' '),source=gold['source'],updated=gold['retrievedAt'],stamp='抓取',href='industry.html#gold',values=[]))
    tracker=read('refresh/status')
    keys={'industry','domestic','cruise','hainan','dining','meituan','jobmonth',
          'jinjiang-revenue','btg-revenue','hworld-revenue','atour-revenue','marriott','hilton','hyatt','ihg'}
    directory=[{k:r.get(k) for k in ('id','name','latest','source')} for r in tracker['rows'] if r['id'] in keys]
    sources={r['file']:r.get('updated') for r in tracker['rows'] if r.get('updated')}
    def origin(group,r):
        if group=='酒店':return 'hotel_group_weekly.csv' if '华住' in r['name'] else 'hotel_industry_weekly.csv'
        if group=='旅游':return 'tourism/'+('domestic' if '国内' in r['name'] else 'inbound')+'-official.json'
        if group=='餐饮':return 'dining/observations.json' if r.get('text') else 'consumption-macro/observations.json'
        if group=='黄金珠宝':
            if '抖音' in r['name']:return 'douyin-brand-monthly.csv'
            return 'gold-jewelry/live.json' if r.get('text') else 'consumption-macro/observations.json'
        if group=='跨境电商' and 'code=' in r['href']:return 'history/companies-'+r['href'].split('code=')[1]+'.json'
        return {'三峡游轮':'tourism/three-gorges-cruises.csv','线上数据':'douyin-brand-monthly.csv','免税':'dutyfree_monthly.csv','企业招聘':'recruitment/observations.json','美团':'meituan/versions.json','跨境电商':'macro/automatic-series.json'}[group]
    for g,metrics in groups.items():
        for r in metrics:
            r['path']=path='data/'+origin(g,r)
            if not (ROOT/path).is_file():raise FileNotFoundError(path)
            commits=tracker['files'].get(path,{}).get('commits',[])
            if not r.get('updated'):
                r['updated']=sources.get('data/tourism/three-gorges-cruises.json' if g=='三峡游轮' else path)
                if not r['updated'] and path.endswith('.json'):
                    obj=read(path[5:-5])
                    if isinstance(obj,dict):r['updated']=obj.get('updatedAt') or obj.get('checkedAt')
            if not r.get('updated') and commits:
                r.update(updated=commits[0][0],stamp='文件提交')
    return dict(groups=groups,companies=companies,sectors=sectors,items=research(companies),directory=directory)


if __name__=='__main__':
    raw=json.dumps(build(),ensure_ascii=False,separators=(',',':'),allow_nan=False)
    dest=ROOT/'scripts'/'desk-index.json'
    dest.write_bytes((raw+'\n').encode())
    print('Research desk:',len(raw.encode()),'bytes')
