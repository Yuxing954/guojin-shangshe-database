"""Read-only source audit. Emit an atomic, reproducible public status index. No network or vendor credentials."""
from __future__ import annotations
import argparse, csv, json, re, sys, hashlib, subprocess
from pathlib import Path
from datetime import datetime, date, timedelta, timezone
from collections import Counter
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'update'))
import macro_due as policy
from meituan_data import estimates
from merge_recruitment_history import merge as reconcile_jobs
TZ=timezone(timedelta(hours=8))
DAY=timedelta(days=1)
OUT=ROOT/'data/refresh/status.json'
def load(path):
    return json.loads((ROOT/path).read_bytes())
def data(f):return load('data/'+f+'.json')
def csvrows(p):
    with (ROOT/p).open(encoding='utf-8-sig',newline='') as stream:return list(csv.DictReader(stream))
def stamp(value):
    if not value:return None
    if len(value)==10:return date.fromisoformat(value).isoformat()
    d=datetime.fromisoformat(value.replace('Z','+00:00'))
    if d.tzinfo is None:raise ValueError('Missing time zone: '+value)
    return d.astimezone(TZ).isoformat(timespec='seconds')
def key(p):
    return re.sub(r'-(?=Q)','',str(p)).replace('FY','Q4').replace('H1','Q2')
def months(a,b):
    i=int(a[:4])*12+int(a[5:7])-1;j=int(b[:4])*12+int(b[5:7])-1
    return [f'{v//12}-{v%12+1:02}' for v in range(i,j+1)]
def gaps(dates,freq):
    if not dates:return []
    a,b=dates[0],dates[-1]
    if freq=='月度' and all(re.fullmatch(r'\d{4}-\d\d',x) for x in dates):all_dates=months(a,b)
    elif freq=='周度' and len(a)==10:
        d=date.fromisoformat(a);all_dates=[str(d+i*7*DAY) for i in range((date.fromisoformat(b)-d).days//7+1)]
    elif freq=='年度' and a.isdigit() and b.isdigit():all_dates=[str(y) for y in range(int(a),int(b)+1)]
    elif freq=='季度' and all(re.fullmatch(r'\d{4}Q[1-4]',x) for x in dates):
        all_dates=[f'{y}Q{n}' for y in range(int(a[:4]),int(b[:4])+1) for n in range(1,5) if a<=f'{y}Q{n}'<=b]
    else:return []
    return sorted(set(all_dates)-set(dates))
def due_events(group,ref,freq,sid):
    """First planned batch per release cycle. A retry is not a second expected observation."""
    spec=policy.POLICY['windows'][group]
    dates=[];seen=set()
    for n in range(-120,101):
        d=ref+n*DAY
        if 'exactDates' in spec:
            if d.isoformat() not in spec['exactDates']:continue
        elif any(k.startswith('exactDays') for k in spec) and 'exactDays'+str(d.year) not in spec:continue
        elif not policy.in_window(d,spec,policy.window_key(d,group)):continue
        cycle=policy.window_key(d,group)
        if cycle in seen:continue
        seen.add(cycle)
        expected=policy.expected_period({'id':sid,'frequency':freq},d)
        if sid=='cn-lpr':expected=d.isoformat()[:7]
        dates.append([str(d)+'T08:20:00+08:00',key(expected)])
    past=[x for x in dates if x[0][:10]<=str(ref)]
    return past[-2:]+[x for x in dates if x[0][:10]>str(ref)]
def git_times(paths):
    # CI checks out the complete public branch. No local filesystem timestamps.
    cmd=['git','log','--no-renames','--format=@%cI %h','--name-only','--',*sorted(paths)]
    raw=subprocess.check_output(cmd,cwd=ROOT,encoding='utf8')
    changes={}
    for line in raw.splitlines():
        if line.startswith('@'):current=line[1:].split()
        elif line in paths and len(changes.get(line,[]))<3:changes.setdefault(line,[]).append(current)
    return changes
def validate_supply(supply):
    sources=supply['sources']
    seen=set()
    for row in supply['stores']:
        key=(row['brand'],row['period'])
        if key in seen or row['period'] not in sources:
            raise ValueError(f'Duplicate store record or missing filing {key}')
        seen.add(key)
        if (any(type(row[k]) is not int or row[k]<0 for k in ('opening','added','closed','ending'))
                or row['opening']+row['added']-row['closed']!=row['ending']):
            raise ValueError(f'Store reconciliation failed {key}')
    if len({r['period'] for r in supply['chain']})!=len(supply['chain']):
        raise ValueError('Duplicate chain period')
    if any(not 0<=r[k]<=100 for r in supply['chain'] for k in ('all','beverage')):
        raise ValueError('Invalid chain share')
    for k in [supply['costSource'],*[r['source'] for r in supply['coffee']],*[r[3] for r in supply['market']]]:
        if not sources[k].startswith('https://'):
            raise ValueError('Missing disclosure link '+k)

# Collectors may require local entitlements. The public workflow only validates
# snapshots and builds derived files. No terminal requests run on GitHub.
def process(row):
    k,group=row['id'],row['group']
    if row['mode']=='历史归档':
        return ('历史归档','归档修订后','scripts/build_refresh_board.py','保留原统计口径及来源，检查起止期与重复年度')
    if k in ('industry','supply','group'):
        return ('人工导入','周日截止，次周一核验','scripts/update_hotel_csv.py','按周、地区和分层去重，核对导入批次与总记录数')
    if k=='holiday':
        return ('人工导入','假期披露后','scripts/import_hotel_holidays.py','核对年份、假期天数和可比日期')
    if k=='invest':
        return ('授权查询','月度披露后','scripts/import_hotel_investment.py','核验累计同比，1 月无独立值')
    if k=='domestic':
        return ('公开披露','季度发布后','scripts/update_domestic_tourism.py','区分单季、累计与人均值')
    if k=='cruise':
        return ('人工核录','月报发布后',None,'按月份去重，客运量、发船量与床位载客率分列')
    if group=='旅游':
        return ('人工导入','各来源发布后','scripts/import_tourism_workbooks.py','核对目的地、客源与当期口径，保留来源表位置')
    if group=='免税':
        return ('人工导入' if k=='dfholiday' else '授权查询','假期披露后' if k=='dfholiday' else '月度披露后',
                {'hainan':'scripts/update_dutyfree_monthly.py','korea':'scripts/import_korea_dutyfree.py','dfholiday':'scripts/import_dutyfree_holidays.py'}[k],
                '核对地区、统计期间、币种及人次，原值与同比分列')
    if k=='meituan':
        return ('人工核录','新证据发布后','scripts/meituan_data.py','按版本追加，检查闪购分项合计，排除预测月份')
    if group=='餐饮':
        return ('人工核录','月度跟踪后' if k=='dining' else '财报或协会披露后',None,
                '区分品牌、同店与全店，不将定性描述转成数字' if k=='dining' else '核对来源链接、门店期初加新开减关闭与期末、连锁化率范围')
    if group=='企业招聘':
        return ('本机授权','周一 10:00 采集，完整月归集','scripts/update_recruitment.py','核对通联指标 ID、周日截至日、每周唯一性及完整月汇总，历史修订需复核')
    if group=='线上数据':
        return ('人工导入','销售记录到库后',None,'核对品牌与月份唯一性，均价按销售额除以销量计算')
    if k=='gold':
        return ('云端采集','每 5 分钟尝试','update/gold_live.py','核对品种、交易时间及实际报价，休市不补值')
    if k=='gold-brand':
        return ('人工核录','公开报价后',None,'核对品牌、报价日期和每克单价')
    if k in ('daily_prediction','daily_market') or (group.endswith('宏观') and row.get('rule')):
        return ('计划核验','按披露窗口','update/macro_auto.py','核验发布时间、指标身份、期间和来源，缺期不补零')
    if k.startswith('official-'):
        return ('公开披露','官方发布后','scripts/import_consumption_macro.py','核对当月、累计和合并月，按原披露核验单位')
    if k=='research':
        return ('增量汇总','增量入库后及每日 10:30','scripts/build_research_recent.py','按原文标识去重，核对增量覆盖范围')
    if k=='daily':
        return ('人工发布','审核通过后','scripts/build_daily_report.py','仅使用正式索引，排除待核草稿')
    if k=='earnings':
        return ('授权查询','披露日变动后','scripts/import-earnings-choice.cjs','区分预定与实际披露日')
    if k=='dividend':
        return ('授权查询','估值批次核验后','update/dividend_product.py','核对交易日、市场及口径')
    if row['file'].startswith('data/companies/research/'):
        return ('授权核验','行情快照或财报披露后','scripts/build_hotel_research.py','按公司、期间、币种和单季口径核对')
    return ('授权查询' if row['mode']=='授权查询' else '人工核录','来源发布后',None,'核对原表口径、有效期数与记录覆盖，历史变动需复核')


def build(ref,commits=None,previous=None):
    rows=[];cal={};fingerprints={}
    def add(id,name,group,freq,source,file,periods,url,updated=None,*,count=None,rule=None,mode='披露跟踪',note='',missing=None,history=None,unit=None,change=None,error=None,link=None):
        dates=sorted(set(str(x) for x in periods if x),key=key)
        if file not in fingerprints:fingerprints[file]=hashlib.sha256((ROOT/file).read_bytes()).hexdigest()
        if not dates and not error:error='暂无有效观测'
        row=dict(id=id,name=name,group=group,freq=freq,source=source,file=file,url=url,first=dates[0] if dates else None,
                 latest=dates[-1] if dates else None,updated=stamp(updated),periods=len(dates),count=count if count is not None else len(dates),
                 rule=rule,mode=mode,note=note,missing=missing if missing is not None else gaps(dates,freq),history=history,unit=unit,change=change,error=error,link=link)
        rows.append({k:v for k,v in row.items() if v is not None and v!=''})
    hotel='industry.html?panelSector=hotel&panelView=view%3D'
    wk=data('hotel-update-record')
    for kind,title,view,dim in [('industry','酒店经营 · 全国及城市','overview','segment'),('group','酒店集团 · 入住价格','groups','group'),('supply','酒店供给 · 在营规模','structure','room_band')]:
        f='hotel_'+kind+'_weekly.csv';full='data/'+f;rs=csvrows(full);record=wk['datasets'][f]
        dates=[r['end_date'] for r in rs];n=len(rs)
        keys={(r['period_id'],r['region'],r[dim]) for r in rs}
        if n!=len(keys):raise ValueError(f+' duplicate keys')
        field,unit,preview={'industry':('revpar','元','全国全店 RevPAR'),'group':('stay_adr','元','华住全国入住 ADR'),'supply':('room_count','间','全国在营客房')}[kind]
        points=[[r['end_date'],float(r[field])] for r in rs if r['region']=='全国' and r[dim]==('华住' if kind=='group' else '全部') and r[field]]
        ok=record['asOf']==max(dates) and record['rowCount']==n
        add(kind,title,'酒店','周度','酒店之家',full,dates,hotel+view+'#hotel',wk['importedAt'] if ok else None,
            count=n,rule='hotel',mode='人工导入',history=points,unit=unit,note='预览为'+preview+'。周日截至，按次周一晚估算到库。'+('' if ok else '导入记录与现表不一致，待复核。'),
            change={'added':record['added'],'revised':record['revised']} if ok else None)
    for id,name,file,col,freq,view,src in [
        ('stock','月末酒店供给','hotel-supply-monthly.csv','month','月度','monthly','酒店之家'),
        ('share','集团客房市占率','hotel_market_share_annual.csv','year','年度','groups','酒店集团原表'),
        ('holiday','酒店节假日经营','hotel_holiday_daily.csv','current_date','假期','holiday','酒店之家'),
        ('association','酒店业规模与结构','hotel-association-annual.csv','年份','年度','annual','中国饭店协会'),
        ('invest','住宿餐饮业固定资产投资','hotel-investment-monthly.csv','period_id','月度','monthly','国家统计局 · Choice')]:
        rs=csvrows('data/'+file);ds=sorted({r[col] for r in rs if r[col]})
        add(id,name,'酒店',freq,src,'data/'+file,ds,hotel+view+'#hotel',count=len(rs),mode='人工导入' if id!='invest' else '授权查询',
            history=[[r[col],float(r['yoy_pct'])] for r in rs if r.get('yoy_pct')] if id=='invest' else None,unit='%' if id=='invest' else None,
            missing=[x for x in gaps(ds,freq) if id!='invest' or not x.endswith('-01')],note='预览为累计同比，1月无单独披露。' if id=='invest' else '')
    h=[r for r in data('hotel-le-quarterly')['rows'] if r.get('rooms') is not None];ds=[('20'+r['quarter'] if len(r['quarter'])==4 else r['quarter']) for r in h if r.get('rooms') is not None]
    add('le','在建客房 · 中国','酒店','季度','Lodging Econometrics','data/hotel-le-quarterly.json',ds,hotel+'structure#hotel',note='早期仅有年末样本，历史空档不作逾期。',missing=[],history=[[p,r['rooms']] for p,r in zip(ds,h)],unit='间')
    d=data('hotel-hci/observations');rs=d['observations']
    add('hci','住宿业消费指数','酒店','月度',d['publisher'],'data/hotel-hci/observations.json',[r['period'] for r in rs],hotel+'monthly#hotel',d.get('updatedAt'),count=len(rs))
    for cid,name in [('jinjiang','锦江酒店'),('btg','首旅酒店'),('hworld','华住集团'),('atour','亚朵集团')]:
        f='companies/research/'+cid+'-verified';obs=data(f)['observations']
        for suffix,label,metric in [('finance','归母净利润','parent_profit'),('revenue','营业收入','revenue')]:
            rs=[r for r in obs if r['metric']==metric and r.get('value') is not None and re.fullmatch(r'\d{4}Q[1-4]',r['period']) and r.get('periodBasis')=='单季' and r.get('scope')=='全部' and r.get('region')=='集团整体' and r.get('status')!='forecast']
            if not rs:continue
            add(cid+'-'+suffix,name+' · '+label,'重点公司','季度','公司披露 / Choice','data/'+f+'.json',[r['period'] for r in rs],'company-database.html?company='+cid,max([r['queriedAt'] for r in rs if r.get('queriedAt')],default=None),
                count=len(rs),note='合并单季，按公告更新。',mode='财报核验')
    for cid,name in [('marriott','万豪'),('hilton','希尔顿'),('hyatt','凯悦'),('ihg','洲际')]:
        f='companies/overseas/'+cid;d=data(f);rs=[r for r in d['finance'] if r.get('value')!=None]
        add(cid,name+' · 财务','重点公司','半年 / 年度' if cid=='ihg' else '季度','公司原披露','data/'+f+'.json',[r['period'] for r in rs],'overseas-hotels.html?company='+cid,d.get('updatedAt'),count=len(rs),mode='财报核验')
    d=data('companies/research/valuation')['observations']
    for flag,title in [('market','酒店行情与估值'),('forecast','酒店盈利预测')]:
        rs=[r for r in d if r['status']==flag and r.get('asOf')]
        add(flag,title,'重点公司','快照','东方财富 Choice','data/companies/research/valuation.json',[r['asOf'] for r in rs],'company-database.html?peers=jinjiang,btg,hworld,atour',max(r['updatedAt'] for r in rs),count=len(rs),note='按行情或预测采集时点统计，不使用预测目标年度。',mode='授权查询')
    d=data('earnings-calendar');rs=[r for r in d['records'] if r.get('actual') and r['actual']<=str(ref)]
    add('earnings','财报披露日历','重点公司','公告','Choice','data/earnings-calendar.json',[r['actual'] for r in rs],'earnings.html',d['updatedAt'],count=len(rs),note='只统计有实际披露日的记录。')
    d=data('products/dividend/index')
    add('dividend','红利资产跟踪','重点公司','快照','Wind / Choice','data/products/dividend/index.json',d,'dividend-product.html',mode='授权查询')
    industry=lambda key:'industry.html?panelSector='+key+'#'+key
    d=data('tourism/dashboard')
    for k,label,rs in [('domestic','国内旅游',d['domestic']['quarters']),('inbound','入境游 · 边检查验',d['inbound']['border'])]:
        add(k,label,'旅游','季度' if k=='domestic' else '披露期','文化和旅游部' if k=='domestic' else '国家移民管理局','data/tourism/dashboard.json',[r['period'] for r in rs],'industry.html?panelSector=travel&panelView=view%3D'+k+'#travel',d['checkedAt'])
    for i,dest in enumerate(d['outbound']['destinations']):
        rs=[r for r in dest['records'] if r.get('value')!=None]
        add('destination'+str(i),'中国游客 · '+dest['name'],'旅游','月度','目的地统计原表','data/tourism/dashboard.json',[r['period'] for r in rs],'industry.html?panelSector=travel&panelView=view%3Doutbound%26destination%3D'+dest['name']+'#travel',d['checkedAt'],history=[[r['period'],r['value']] for r in rs],unit='万人次')
    d=data('tourism/three-gorges-cruises')
    add('cruise','三峡游轮 · 客运量','旅游','月度','重庆航运交易所及转引','data/tourism/three-gorges-cruises.json',[r['period'] for r in d['records']],industry('tourism'),d.get('updatedAt'),history=[[r['period'],r['monthly']['passengers']] for r in d['records']],unit='万人次')
    rs=csvrows('data/dutyfree_monthly.csv')
    add('hainan','海南离岛免税','免税','月度','海口海关 / Choice','data/dutyfree_monthly.csv',[r['period_id'] for r in rs],industry('dutyfree'),mode='授权查询',history=[[r['period_id'],float(r['shopping_sales_cny_100m'])] for r in rs if r['shopping_sales_cny_100m']],unit='亿元')
    d=data('dutyfree/korea')
    add('korea','韩国免税','免税','月度',d['sourceName'],'data/dutyfree/korea.json',[r['period'] for r in d['rows']],'industry.html?panelSector=dutyfree&panelView=korea#dutyfree',d['updatedAt'],count=len(d['rows']))
    d=data('dutyfree/holidays');rs=[r for r in d['records'] if r['kind']=='holiday' and r['status']=='available']
    add('dfholiday','海南免税 · 假期','免税','假期','海关披露','data/dutyfree/holidays.json',[str(r['year'])+'-'+'-'.join(v.zfill(2) for v in r['period'].split('-')[-1].split('.')) for r in rs],'industry.html?panelSector=dutyfree&panelView=holidays#dutyfree',d['updatedAt'],count=len(rs))
    d=data('dining/observations')
    add('dining','餐饮及茶饮品牌','餐饮','月度','行业跟踪原表','data/dining/observations.json',[r['id'] for r in d['periods'] if r['kind']=='month'],industry('dining'),d['updatedAt'],count=len(d['records']),mode='人工导入')
    supply=data('dining/supply')
    validate_supply(supply)
    for brand,slug in [('肯德基','kfc'),('必胜客','pizza-hut'),('瑞幸','luckin')]:
        rs=supply['coffee'] if slug=='luckin' else [r for r in supply['stores'] if r['brand']==brand]
        last=max(rs,key=lambda x:x['period'])
        add('stores-'+slug,brand+' · 期末门店','餐饮','年度' if slug=='luckin' else '半年 / 年度',
            '瑞幸咖啡' if slug=='luckin' else '百胜中国','data/dining/supply.json',[r['period'] for r in rs],industry('dining'),
            link=supply['sources'][last.get('source',last['period'])],unit='家',history=[[r['period'],r['ending']] for r in rs])
    rs=supply['chain']
    add('dining-chain','全国餐饮连锁化率','餐饮','年度','中国连锁经营协会','data/dining/supply.json',
        [r['period'] for r in rs],industry('dining'),unit='%',history=[[r['period'],r['all']] for r in rs],
        link=supply['sources']['cc25'])
    for name,keyname,title,provider in [('market',0,'餐饮行业门店规模与出清','中国连锁经营协会'),('cost',1,'餐厅成本与盈利','百胜中国')]:
        rs=supply[name]
        add('dining-'+name,title,'餐饮','披露期',provider,'data/dining/supply.json',[r[keyname] for r in rs],industry('dining'),
            count=len(rs),link=supply['sources'][supply['costSource'] if name=='cost' else max(rs,key=lambda r:r[0])[3]])
    rs,meta=estimates()
    add('meituan','美团 · 外卖与闪购','美团','月度',meta['source']+' · 专家测算','data/meituan/versions.json',
        [r['period'] for r in rs],industry('meituan'),link=meta['url'],mode='人工核录',
        history=[[r['period'],r['food']] for r in rs if r['food'] is not None],unit='万单/日',
        note='餐饮外卖日均单量，剔除预测。版本 '+meta['version']+'，发布 '+meta['published']+'。')
    d=data('recruitment/observations')
    if reconcile_jobs(d,dict(accessed=d['updatedAt'],weekly=d['weekly']))!=d:
        raise ValueError('Recruitment monthly observations not synchronized')
    for metric,id,title,unit in [('posts','jobs','全国新增招聘帖数','条'),('companies','jobs-companies','新增招聘公司数量','家'),
                                 ('salary','jobs-salary','招聘年均薪资','元/年'),('index','jobs-index','招聘指数','2017年1月1日=100')]:
        code=d['indicatorIds'][metric]
        subset=[r for r in d['weekly'] if r['indicator_id']==code]
        if not subset or len({r['date'] for r in subset})!=len(subset):
            raise ValueError('Missing or duplicate weekly key '+code)
        add(id,title,'企业招聘','周度',d['source']+' · '+code,'data/recruitment/observations.json',[r['date'] for r in subset],
            'recruitment.html?frequency=weekly',d['updatedAt'],mode='授权查询',history=[[r['date'],r['value']] for r in subset],unit=unit,
            rule='hotel',note='周日截至。各序列独立统计，招聘看板展示共同周。')
    for metric,id,title,unit in [('posts','jobmonth','招聘月度合并 · 帖数','条'),('salary','jobmonth-salary','招聘月度合并 · 薪资','元/年')]:
        add(id,title,'企业招聘','月度',d['source'],'data/recruitment/observations.json',[r['month'] for r in d['rows']],
            industry('recruitment'),d['updatedAt'],mode='授权查询',history=[[r['month'],r[metric]] for r in d['rows']],unit=unit,
            rule='monthEnd',note='仅纳入完整自然月，按周截至日归月。帖数求和，薪资取周均值。')
    rs=csvrows('data/douyin-brand-monthly.csv')
    if len({(r['品牌'],r['月份']) for r in rs})!=len(rs):
        raise ValueError('Duplicate brand and month')
    add('douyin','抖音品牌销售','线上数据','月度','抖音销售跟踪','data/douyin-brand-monthly.csv',[r['月份'] for r in rs if r['销售额']],'online.html',count=len(rs),mode='人工导入',note='渠道销售额，不等于财务确认收入。')
    d=data('gold-jewelry/live')
    add('gold','上金所 Au99.99','行情','盘中',d['source'],'data/gold-jewelry/live.json',[stamp(d['asOf'])[:16].replace('T',' ')],'quotes.html',d['retrievedAt'],mode='定时采集',note='每5分钟尝试。休市、行情不变时文件可能不更新。')
    d=data('gold-jewelry/observations')
    add('gold-brand','品牌金价','行情','日度','品牌公开报价','data/gold-jewelry/observations.json',[r['quoteDate'] for r in d['quotes']],'quotes.html',d.get('checkedAt'),count=len(d['quotes']),note='已核验的历史报价样本。')
    d=data('research/updates/manifest')
    add('research','市场观点增量','研究资料','批次','观点收录清单','data/research/updates/manifest.json',[d['coverageFrom'][:10],d['coverageTo'][:10]],'research.html?kind=views',d['syncedAt'],count=d['counts']['views'],note='最近增量批次的覆盖范围，非全部历史。')
    add('daily','国金商社日报','研究资料','日度','日报归档','data/daily/index.json',data('daily/index')['dates'],'daily.html',mode='人工发布')

    reg={r['id']:r for r in data('macro/choice-registry')['series']}
    cat={r['id']:r for r in data('macro/catalog')['series']}
    # Only the curated groups in MacroModel can be opened in the macro workspace.
    # A non-curated id would silently select CPI or payroll on arrival.
    macro_groups=(ROOT/'scripts/macro-model.js').read_text(encoding='utf-8').split('const groups=[',1)[1].split('];',1)[0]
    routes={country.lower()+'-'+metric for country,group in re.findall(r'\b(CN|US):\s*\[([^\]]*)\]',macro_groups)
            for metric in re.findall(r"""['"]([a-z0-9-]+)['"]""",group)}
    if not {'cn-cpi','us-payroll'}<=routes:raise ValueError('Macro navigation groups changed')
    def macro_url(sid,consumer='',basis='month'):
        if sid in routes:
            return 'macro.html?view=indicators&country='+sid[:2].upper()+'&indicator='+sid+'&years=0'
        if re.fullmatch(r'(retail|retail_ex_auto|retail_urban|retail_rural|goods|catering|above_total|above_goods|above_catering|online_goods|category_\d+)',consumer):
            return 'national-retail.html?basis='+basis+'&window=all'
        return 'refresh.html?tab=history&detail='+sid
    macro_dates={};definitions={}
    schedule={'us-cpi':'bls_cpi','us-core-cpi':'bls_cpi','us-unemployment':'bls_employment','us-payroll':'bls_employment','us-earnings':'bls_employment','us-housing-starts':'census_housing','us-gdp-quarter':'us_gdp','us-treasury10':'daily_market'}
    cov=data('macro/coverage')['series'];automatic=data('macro/automatic-series')['series']
    labels={'monthly':'月度','daily':'日度','quarterly':'季度','annual':'年度'}
    for source,series in [('automatic-series',automatic),('snapshot',data('macro/snapshot')['series'])]:
        for sid,r in series.items():
            if source=='snapshot' and sid in automatic:continue
            spec={**cat.get(sid,{}),**reg.get(sid,{}),**(r.get('spec') or {}),'id':sid}
            rs=[v for v in r.get('observations',[]) if v.get('value') is not None]
            definitions[sid]=(r,spec)
            macro_dates[sid]={key(v['period']) for v in rs}
            label=spec.get('name') or spec.get('originalName') or sid
            code=spec.get('frequency','');group=schedule.get(sid)
            if not group and sid in reg:group=policy.group_for(reg[sid])
            if group and code in {'monthly','daily','quarterly'}:
                rule=group+':'+code+(':trade' if sid=='us-trade-balance' else ':lpr' if sid=='cn-lpr' else '')
                cal[rule]=due_events(group,ref,code,sid)
            else:rule=None
            country='美国' if sid.startswith('us-') else '中国'
            add(sid,label,'消费宏观' if sid.startswith('consumer-') else country+'宏观',labels.get(code,'披露期'),spec.get('publisher') or r.get('sourceOrganization','官方披露').split(';')[0][:55],
                'data/macro/'+source+'.json',[key(v['period']) for v in rs],macro_url(sid,r.get('consumerId',''),r.get('basis','month')),
                r.get('fetchedAt') or r.get('checkedAt'),rule=rule,mode='早批核验' if rule else '披露跟踪',
                note=(str(spec.get('adjustment') or '')+' '+('最近核验 '+str(stamp(r.get('checkedAt'))) if r.get('checkedAt') else '')).strip(),
                missing=cov.get(sid,{}).get('missingPeriods',[]),unit=spec.get('unit'),link=r.get('sourceUrl'),
                history={'series':sid,'baseSource':r.get('provider') or r.get('sourceOrganization') or spec.get('publisher') or '官方披露'},
                error='来源报错，保留历史' if r.get('status') in ('error','failed') else None)
    for f,group,name,page in [('macro/predictions','daily_prediction','Polymarket 重要预测','predictions'),('gold-jewelry/macro','daily_market','FedWatch 利率概率','fedwatch')]:
        d=data(f);v=d if group=='daily_prediction' else d['fedwatchUpdate'];t=stamp(v.get('fetchedAt') or v.get('retrievedAt'))
        cal[group]=[[dt,dt[:10]] for dt,_ in due_events(group,ref,'daily','')]
        add(group,name,'海外预期','日度','Polymarket' if group=='daily_prediction' else 'CME','data/'+f+'.json',[t[:10]] if t else [],'macro.html?view='+page,t,rule=group,mode='早批核验',note='按实际抓取日核对，未将预测目标日期当成数据日期。')
    for f,name in [('observations','地方社零 · 分地区'),('history','地方社零 · 历史')]:
        d=data('regional-retail/'+f)
        ds=[p[0] for r in d['series'] for p in r['points'] if p[1]!=None] if f=='history' else [r['period'] for r in d['observations'] if r.get('amount')!=None or r.get('yoy')!=None]
        add('regional-'+f,name,'消费宏观','月度','各地统计局 / Choice','data/regional-retail/'+f+'.json',ds,'regional-retail.html',d.get('updatedAt'),count=len(ds),note='各地区统计期不同，展示已披露范围。',missing=[])
    d=data('consumption-macro/observations')
    official_checked=stamp(d['checkedAt'])
    official_sources={s['id']:s for s in d['sources']}
    official_records=[v for v in d['observations'] if v.get('quality')!='estimate' and
                      official_sources[v['sourceId']].get('quality')=='official']
    for r in d['indicators']:
        sid=r['id'];rs=[v for v in official_records if v['indicatorId']==sid and (v.get('value')!=None or v.get('yoy')!=None)]
        if not rs:continue
        source=official_sources[max(rs,key=lambda v:(v['endDate'],official_sources[v['sourceId']]['publishedAt']))['sourceId']]
        add('official-'+sid,r['name']+' · 官方原表','消费宏观','披露期',source['publisher'],'data/consumption-macro/observations.json',
            [v['endDate'] for v in rs],macro_url('official-'+sid,sid,'ytd' if sid=='online_goods' else 'month'),d['checkedAt'],
            count=len(rs),note='原始披露，可含累计与单月。最近披露 '+source['publishedAt']+'，刷新日为原表核验日。',link=source['url'])
    d=data('history/tourism-wdi')
    for r in d['series']:
        points=r['observations']
        add('wdi-'+r['id'],r['area']+' · '+r['name'],'国际旅游','年度',d['provider'],'data/history/tourism-wdi.json',[v[0] for v in points],'refresh.html?tab=history&q='+r['area'],r['checkedAt'],mode='历史归档',note=d['scope'],unit=r['unit'],history=points,link=r['sourceUrl'])
    for file in ['lodging-annual','lodging-hk-monthly','lodging-investment-legacy','lodging-groups-annual']:
        f='data/history/'+file+'.csv'
        if not (ROOT/f).exists():continue
        rs=csvrows(f)
        for sid in sorted({r.get('series_id','legacy') for r in rs}):
            sub=[r for r in rs if r.get('series_id','legacy')==sid];r=sub[-1]
            field='yoy_pct' if sid=='legacy' else 'occupancy_pct'
            pts=[[x['period_id'],float(x[field])] for x in sub if x.get(field)]
            add('lodging-'+sid,('住宿餐饮投资 · 旧口径' if sid=='legacy' else ('华住 · ' if sid.startswith('hworld_') else '')+r['scope']+' · 入住率'),'酒店','年度' if file.endswith('-annual') else '月度',r.get('source') or '国家统计局 · Choice',f,[x[0] for x in pts],('company-database.html?company=hworld' if sid.startswith('hworld_') else ''),r.get('checked_at'),mode='历史归档',unit='%',note='独立口径。预览为'+('投资累计同比' if sid=='legacy' else '入住率')+'，完整指标见原表。',history=pts or None,link=r.get('source_url'))
            if sid.startswith('hworld_'):rows[-1]['note']='预览为入住率，店数、客房数、ADR 和 RevPAR 见原表。分模式数据不可与合计相加。'
            if sid=='legacy':rows[-1]['missing']=[v for v in rows[-1]['missing'] if not v.endswith('-01')]
    tails=data('history/public-latest')['series'] if (ROOT/'data/history/public-latest.json').exists() else {}
    primary={row['id']:row for row in rows if (row.get('history') or {}) and isinstance(row.get('history'),dict) and 'series' in row['history']}
    def check_scope(sid,entry,alias=False):
        active,spec=definitions[sid]
        if any(spec.get(f)!=entry.get(f) for f in ('frequency','kind','unit')):
            raise ValueError('Macro scope changed: '+sid)
        fields={'consumerIdentity':'identitySha256','consumerMapping':'mappingSha256'} if alias else {
            'registryId':'registryId','identitySha256':'identitySha256','mappingSha256':'mappingSha256'}
        if any(entry.get(k) and entry[k]!=active.get(v) for k,v in fields.items()):
            raise ValueError('Macro identity changed: '+sid)
    if tails:
        fingerprints['data/history/public-latest.json']=hashlib.sha256((ROOT/'data/history/public-latest.json').read_bytes()).hexdigest()
    for sid,r in tails.items():
        if sid not in primary:continue
        base=primary[sid]
        check_scope(sid,r)
        points={key(v['period']) for v in r['observations'] if v.get('value') is not None and key(v['period'])>key(base.get('latest',''))}
        if not points:continue
        previous_values={v['period']:v['value'] for v in definitions[sid][0]['observations']}
        revised=sum(1 for v in r['observations'] if 'previousValue' in v and key(r['currentEnd'])==base['latest']
                    and previous_values.get(v['period'])==v['previousValue'])
        macro_dates[sid].update(points)
        base['history']['tail']='data/history/public-latest.json'
        base['change']=dict(added=len(points),revised=revised)
        base.update(latest=max(points),updated=stamp(r['checkedAt']),count=base['count']+len(points),periods=base['periods']+len(points))
        base['missing']=[v for v in base['missing'] if key(v) not in points]
        base['source']=r['provider']
        base['link']=r['sourceUrl']
        base['note']=str(definitions[sid][1].get('adjustment') or '')+' · 最新期取自'+r['provider']+'，原表历史保留各期来源。'
    for kind in ('public','companies'):
        f='data/history/'+kind+'-index.json'
        if not (ROOT/f).exists():continue
        idx=load(f)
        if kind=='public':fingerprints[f]=hashlib.sha256((ROOT/f).read_bytes()).hexdigest()
        for r in idx['series' if kind=='public' else 'rows']:
            pub=kind=='public'
            if not r.get('count'):continue
            k=r.get('id') or r['code'];a,b=(r['start'],r['end']) if pub else (r['firstPeriod'],r['lastPeriod'])
            if pub and k in primary:
                base=primary[k]
                if r['mode']=='extend':
                    part=load(r['path'])
                    if part['id']!=k or part['receiptSha256']!=r['receiptSha256'] or len(part['observations'])!=r['count']:
                        raise ValueError('Macro history shard mismatch: '+k)
                    fingerprints[r['path']]=hashlib.sha256((ROOT/r['path']).read_bytes()).hexdigest()
                    for sid in dict.fromkeys([k,r.get('consumerRegistryId')]):
                        if sid not in primary:continue
                        base=primary[sid]
                        check_scope(sid,r,alias=sid!=k)
                        before=key(base['first'])
                        prefix={key(v[0]) for v in part['observations'] if key(v[0])<before and v[1] is not None}
                        if not prefix:continue
                        macro_dates[sid].update(prefix)
                        base['history'].update(prefix=r['path'],before=before,prefixSource=r['provider'],prefixAt=stamp(r['checkedAt']))
                        if r.get('note'):base['note']=(base.get('note','')+' '+r['note']).strip()
                    continue
                if r['mode']=='new' and not base.get('latest'):
                    base.pop('error',None)
                    base.update(first=key(a),latest=key(b),periods=r['count'],count=r['count'],file=r['path'],updated=stamp(r['checkedAt']),
                                history={'public':True},unit=r['unit'],source=r['provider'],link=r['sourceUrl'],note=r['adjustment'],missing=[])
                    fingerprints[r['path']]=hashlib.sha256((ROOT/r['path']).read_bytes()).hexdigest()
                    macro_dates[k]={key(v[0]) for v in load(r['path'])['observations'] if v[1] is not None}
                    continue
            page=macro_url('public-'+k) if pub else 'company-history.html?code='+r['code']
            add(kind+'-'+str(k),r['name']+(' · 历史段' if pub else ' · '+r['code']),'宏观回溯' if pub else '公司历史',labels.get(r.get('frequency'),'报告期'),r.get('provider') or r.get('source') or '公开财报',r['path'],[a,b],page,r.get('checkedAt') or r.get('updatedAt'),count=r['count'],mode='历史归档' if pub else '财报核验',note=r.get('adjustment') if pub else r.get('sector'),unit=r.get('unit'),link=r.get('sourceUrl'),history={'public':True} if pub else {'company':True},missing=[])
            rows[-1]['periods']=r.get('periodCount') or (r['count'] if pub else len({x['period'] for x in load(r['path'])['rows']}))
    # Match the consumer page: verified disclosures win at the individual field level.
    # A January-February block is never added to a single-month series.
    for sid,base in primary.items():
        active,spec=definitions[sid];dates=macro_dates[sid]
        if active.get('consumerId'):
            field='yoy' if active.get('consumerMeasure')=='yoy' else 'value'
            scopes=[active['basis']]+(['jan_feb'] if 2 in spec.get('combinedMonths',[]) else [])
            selected=[v for v in official_records if v['indicatorId']==active['consumerId'] and v['frequency']==spec['frequency']
                      and v['basis'] in scopes and v.get(field) is not None]
            if selected:
                newest=max(selected,key=lambda v:v['period']);source=official_sources[newest['sourceId']]
                base['history']['official']=dict(file='data/consumption-macro/observations.json',indicator=active['consumerId'],
                    frequency=spec['frequency'],basis=scopes,field=field)
                if key(newest['period'])>=base.get('latest',''):
                    base.update(source=source['publisher'],link=source['url'],updated=official_checked)
                    base['note']=(spec.get('adjustment') or spec.get('originalName',''))+' · 原始披露优先，最近发布 '+source['publishedAt']+'。'
                dates.update(key(v['period']) for v in selected)
        if not dates:continue
        ordered=sorted(dates)
        exceptions={key(v) for v in cov.get(sid,{}).get('structuralPeriods',[])}
        missing=set(gaps(ordered,base['freq']))|{key(v) for v in base['missing']}
        missing-=exceptions|dates
        if base['freq']=='月度':
            missing={p for p in missing if int(p[-2:]) not in spec.get('expectedMissingMonths',[])}
        base.update(first=ordered[0],latest=ordered[-1],periods=len(dates),count=len(dates),missing=sorted(missing))
    for r in data('history/companies-market-index')['rows']:
        v=load(r['path'])
        if v['columns'][2]!='PE_TTM' or len(v['rows'])!=r['count']:raise ValueError(r['path'])
        add('value-'+r['code'],r['name']+' · '+r['code'],'公司估值','交易日',r['source'],r['path'],[x[0] for x in v['rows']],
            'company-history.html?mode=market&code='+r['code'],r['updatedAt'],count=r['count'],mode='披露跟踪',missing=[],
            note='预览为 PE-TTM，负值按来源保留。收盘价、市值与其他估值见公司历史库。',unit='PE-TTM（倍）',history={'market':True},link=v.get('sourceUrl'))
        if rows[-1]['periods']!=r['count']:raise ValueError('Duplicate trading date '+r['code'])
    if len({r['id'] for r in rows})!=len(rows):raise ValueError('Duplicate id')
    if commits is None:commits=git_times(fingerprints)
    if previous:
        lost={r['id'] for r in previous['rows']}-{r['id'] for r in rows}
        if lost:raise ValueError('Missing series: '+str(sorted(lost)))
    prior={r['id']:r for r in (previous or {}).get('rows',[])}
    log=(previous or {}).get('changes',[])[:]
    for row in rows:
        f=row['file'];before=prior.get(row['id'])
        # Legacy 'jobs' counted every indicator in the weekly input. Compare
        # against the stored posts history when moving to one row per ID.
        if before and row['id']=='jobs' and before['count']>before['periods'] and len(before.get('history',[]))==before['periods']:
            before=dict(before,count=before['periods'])
        if before and (before.get('latest') and not row.get('latest') or key(before.get('latest',''))>key(row.get('latest','')) or before['count']>row['count']):
            if row['id'] not in {'research','daily_market','daily_prediction','gold','forecast','market','earnings'}:raise ValueError('Coverage decreased. Review '+row['id'])
        if before and any(before.get(k)!=row.get(k) for k in ('first','latest','count','updated')):
            log.insert(0,dict(id=row['id'],date=str(ref),before=before.get('latest'),after=row.get('latest'),delta=row['count']-before['count']))
    plans={}
    for row in rows:
        method,when,script,check=process(row)
        pid=script or row['file']
        plan=dict(method=method,when=when,script=script,check=check)
        if pid in plans and plans[pid]!=plan:
            pid=row['id']
        plans[pid]=plan
        row['process']=pid
    return dict(version=1,plans=plans,asOf=str(ref),zone='Asia/Shanghai',rows=rows,calendar=cal,files={f:{'sha256':sha,'commits':[[stamp(t),rev] for t,rev in commits.get(f,[])]} for f,sha in fingerprints.items()},changes=log,
        notes=['数据截至按有效观测统计，刷新时间优先采用来源抓取或导入记录。文件提交时间另列，不能证明来源发布或核验成功。','计划按北京时间，宏观复用仓库到期表。酒店与招聘周度按次周一晚、招聘月度按次月7日晚估算。无明确日期的披露项不纳入按期率。','同口径补充历史可在明细查看。已知缺期只列有明确连续期规则或核验清单的空档。记录数按源表计，不等于去重后的跨库指标数量。'])
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--commits',type=Path);parser.add_argument('--date',type=date.fromisoformat,default=datetime.now(TZ).date())
    parser.add_argument('--output',type=Path,default=OUT);args=parser.parse_args()
    f=args.output;f.parent.mkdir(exist_ok=True,parents=True)
    result=build(args.date,load(args.commits.resolve()) if args.commits else None,json.loads(f.read_bytes()) if f.exists() else None)
    tmp=f.with_suffix('.tmp');tmp.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n',encoding='utf8',newline='\n');tmp.replace(f)
    print('Index',len(result['rows']),Counter(x['group'] for x in result['rows']),f.stat().st_size)
