"""Download published consolidated reporting periods without projecting or restating them.

Example: python scripts/backfill_companies.py --fetch --cache ../.cache/company-history
A failed or incomplete response cannot replace an existing series. Raw responses stay local.
"""
from pathlib import Path
from collections import defaultdict
from datetime import date, datetime, timezone, timedelta
import argparse, hashlib, json, os, re, time
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/history'
TZ = timezone(timedelta(hours=8))
HOST = 'https://datacenter.eastmoney.com/securities/api/data/v1/get'
SOURCE = '东方财富公开财务报表'
HOTELS = {'600754.SH':'jinjiang','600258.SH':'btg','1179.HK':'hworld','ATAT.O':'atour','301073.SZ':'junting',
          'MAR.O':'marriott','HLT.N':'hilton','H.N':'hyatt','IHG.N':'ihg'}
EXTRA = [('MAR.O','万豪国际'), ('HLT.N','希尔顿'), ('H.N','凯悦酒店'), ('IHG.N','洲际酒店')]
FIELDS = {
 'inc': ('RPT_F10_FINANCE_GINCOME',dict(
     revenue='OPERATE_INCOME',cost='OPERATE_COST',sales_expense='SALE_EXPENSE',admin_expense='MANAGE_EXPENSE',
     rd_expense='RESEARCH_EXPENSE',finance_expense='FINANCE_EXPENSE',investment_income='INVEST_INCOME',
     fair_value_gain='FAIRVALUE_CHANGE_INCOME',operating_profit='OPERATE_PROFIT',pretax_profit='TOTAL_PROFIT',
     income_tax='INCOME_TAX',net_profit='NETPROFIT',parent_profit='PARENT_NETPROFIT',
     minority_profit='MINORITY_INTEREST',deducted_profit='DEDUCT_PARENT_NETPROFIT',eps='BASIC_EPS')),
 'bs': ('RPT_F10_FINANCE_GBALANCE',dict(
     assets='TOTAL_ASSETS',liabilities='TOTAL_LIABILITIES',equity='TOTAL_EQUITY',parent_equity='TOTAL_PARENT_EQUITY',
     monetary_funds='MONETARYFUNDS',receivables='ACCOUNTS_RECE',inventory='INVENTORY',fixed_assets='FIXED_ASSET',
     cip='CIP',goodwill='GOODWILL',use_right='USERIGHT_ASSET',lease_liabilities='LEASE_LIAB')),
 'cf': ('RPT_F10_FINANCE_GCASHFLOW',dict(
     operating_cf='NETCASH_OPERATE',investing_cf='NETCASH_INVEST',financing_cf='NETCASH_FINANCE',
     capex='CONSTRUCT_LONG_ASSET',cash_change='CCE_ADD')),
 'a': ('RPT_F10_FINANCE_MAINFINADATA',dict(gross_profit='MLR',roe='ROEJQ',roic='ROIC',gross_margin='XSMLL',debt_ratio='ZCFZL')),
 'hk': ('RPT_HKF10_FN_MAININDICATOR',dict(
     revenue='OPERATE_INCOME',gross_profit='GROSS_PROFIT',operating_profit='OPERATE_PROFIT',
     parent_profit='HOLDER_PROFIT',pretax_profit='PRETAX_PROFIT',eps='BASIC_EPS',
     assets='TOTAL_ASSETS',liabilities='TOTAL_LIABILITIES',parent_equity='TOTAL_PARENT_EQUITY',
     operating_cf='NETCASH_OPERATE',investing_cf='NETCASH_INVEST',financing_cf='NETCASH_FINANCE',
     cash_equivalents='END_CASH',roe_avg='ROE_AVG',roic_annualized='ROIC_YEARLY',pe_ttm='PE_TTM',pb_ttm='PB_TTM')),
 'us': ('RPT_USF10_FN_GMAININDICATOR',dict(
     revenue='OPERATE_INCOME',gross_profit='GROSS_PROFIT',parent_profit='PARENT_HOLDER_NETPROFIT',
     eps='BASIC_EPS',roe_avg='ROE_AVG',roa='ROA',gross_margin='GROSS_PROFIT_RATIO',debt_ratio='DEBT_ASSET_RATIO'))
}

# Foreign summaries can use traded currency even for translated figures. Take
# all amounts exclusively from statement items with a matching original currency.
DETAIL = {
 'hki':('RPT_HKF10_FN_INCOME',dict(revenue='004001999',cost='004005002',gross_profit='004007999',operating_profit='004010999',
    pretax_profit='004011999',parent_profit='004025002',net_profit='004012999',minority_profit='004025001',sales_expense='004010003',
    admin_expense='004010004',income_tax='004012001',eps='004027002')),
 'hkb':('RPT_HKF10_FN_BALANCE',dict(assets='004009999',liabilities='004025999',equity='004036999',parent_equity='004030999',
    cash_equivalents='004002010',receivables='004002003',inventory='004002001',goodwill='004001005',ppe='004001002')),
 'hkc':('RPT_HKSK_FN_CASHFLOW',dict(operating_cf='003999',investing_cf='005999',financing_cf='007999')),
 'usi':('RPT_USF10_FN_INCOME',dict(revenue='004001999',cost='004003999',gross_profit='004005999',operating_profit='004009999',
    parent_profit='004015999',net_profit='004013999',minority_profit='004015001',sales_expense='004007002',admin_expense='004007003',
    rd_expense='004007001',income_tax='004013001',eps='004017003')),
 'usb':('RPT_USF10_FN_BALANCE',dict(assets='004005999',liabilities='004011999',equity='004017999',parent_equity='004013999',
    cash_equivalents='004001001',inventory='004001008',goodwill='004003004')),
 'usc':('RPT_USSK_FN_CASHFLOW',dict(operating_cf='003999',investing_cf='005999',financing_cf='007999'))
}
FIELDS.update(DETAIL)

def coverage():
    companies=json.loads((ROOT/'data/coverage-companies.json').read_bytes())['companies']
    names = {i['code']:i for i in companies}
    for code,name in EXTRA:names.setdefault(code,dict(code=code,name=name,sector='海外酒店'))
    return sorted(names.values(),key=lambda a: list(HOTELS).index(a['code']) if a['code'] in HOTELS else 100)

def requests_for(code):
    if code.endswith(('.SH','.SZ','.BJ')):
        for t in ['inc','bs','cf','a']:yield t,code
    elif code.endswith('.HK') and code!='1179.HK':
        for t in ['hk','hki','hkb','hkc']:yield t,code.zfill(8)
    else:
        for t in ['us','usi','usb','usc']:
            yield t,{'1179.HK':'HTHT.O','HLT.N':'HLT.O','LKNCY.OO':'LKNCY.F'}.get(code,code)

def endpoint(table,code,page=1):
    extra={'hk':['START_DATE','DATE_TYPE_CODE'],'us':['NOTICE_DATE','START_DATE','CURRENCY_ABBR','DATE_TYPE']}.get(table,['NOTICE_DATE','UPDATE_DATE'])
    keys = ['SECUCODE','SECURITY_NAME_ABBR','REPORT_DATE','REPORT_TYPE','CURRENCY',*extra,*FIELDS[table][1].values()]
    condition=f'(SECUCODE="{code}")'
    if table in DETAIL:
        keys=['SECUCODE','SECURITY_NAME_ABBR','REPORT_DATE','START_DATE','REPORT','REPORT_TYPE','STD_ITEM_CODE','ITEM_NAME','AMOUNT',
            'CURRENCY_CODE' if table.startswith('hk') else 'CURRENCY_ABBR','ACCOUNT_STANDARD']
        if table.endswith('b'):keys.remove('START_DATE')
        condition+='(STD_ITEM_CODE in ('+','.join('"'+s+'"' for s in FIELDS[table][1].values())+'))'
    return HOST+'?'+urlencode(dict(reportName=FIELDS[table][0],columns=','.join(keys),filter=condition,
        sortColumns='REPORT_DATE',sortTypes=-1,pageSize=4000 if table in DETAIL else 500,pageNumber=page,source='SECURITIES',client='PC'))

def download(cache,table,code,refresh=False):
    import requests
    path=cache/f'{code}-{table}.json'
    if path.exists() and not refresh:return
    url=endpoint(table,code)
    response=requests.get(url,headers={'User-Agent':'Mozilla/5.0','Referer':'https://emweb.eastmoney.com/'},timeout=25)
    response.raise_for_status()
    j=response.json()
    if not j.get('result') or not j['result'].get('data'):raise ValueError(str(j.get('message'))[:80])
    if j['result']['pages']!=1 or len(j['result']['data'])!=j['result']['count']:raise ValueError('truncated upstream response')
    if any(x['SECUCODE']!=code for x in j['result']['data']):raise ValueError('wrong security')
    cache.mkdir(exist_ok=True, parents=True)
    raw=dict(url=url,checkedAt=datetime.now(TZ).isoformat(timespec='seconds'),sha256=hashlib.sha256(response.content).hexdigest(),payload=j)
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(raw,ensure_ascii=False),encoding='utf8')
    os.replace(tmp,path)

def fetch(cache,selected=None,refresh=False):
    for c in coverage():
        if selected and c['code'] not in selected:continue
        for table,code in requests_for(c['code']):
            try:
                if (cache/f'{code}-{table}.json').exists() and not refresh:continue
                download(cache,table,code,refresh)
                print('ok',code,table,flush=True)
            except Exception as e:print('unavailable',code,table,str(e)[:140],flush=True)
            time.sleep(.22)

REPORT_TYPE = {'年报':'FY', '中报':'Q6', '一季报':'Q1', '三季报':'Q9'}
RATIOS = dict(gross_margin='毛利率',debt_ratio='资产负债率',roe='加权平均 ROE',roic='投入资本回报率',
              roe_avg='平均净资产收益率',roa='总资产收益率',roic_annualized='年化投入资本回报率')
LABELS = dict(
    revenue='营业收入',cost='营业成本',sales_cost='销售成本',gross_profit='毛利润',sales_expense='销售费用',
    admin_expense='管理费用',rd_expense='研发费用',finance_expense='财务费用',investment_income='投资收益',
    fair_value_gain='公允价值变动收益',operating_profit='营业利润',pretax_profit='税前利润',income_tax='所得税',
    net_profit='净利润',parent_profit='归母净利润',minority_profit='少数股东损益',deducted_profit='扣非归母净利润',
    eps='基本每股收益',assets='总资产',liabilities='总负债',equity='股东权益合计',parent_equity='归母净资产',
    monetary_funds='货币资金',cash_equivalents='现金及等价物',receivables='应收账款',inventory='存货',fixed_assets='固定资产',
    ppe='物业、厂房及设备',cip='在建工程',goodwill='商誉',use_right='使用权资产',lease_liabilities='租赁负债',
    operating_cf='经营现金流净额',investing_cf='投资现金流净额',financing_cf='筹资现金流净额',capex='购建长期资产支出',
    cash_change='现金及等价物净增加额',**RATIOS)
TABLE_NAMES = dict(inc='利润表',bs='资产负债表',cf='现金流量表',a='财务指标',hk='财务指标',us='财务指标',
                   hki='利润表',hkb='资产负债表',hkc='现金流量表',usi='利润表',usb='资产负债表',usc='现金流量表')
# HK sales cost, unlike a universal cost of sales, is a specific line item.
DETAIL['hki'][1]['sales_cost']=DETAIL['hki'][1].pop('cost')

def report_key(x,table):
    end=x['REPORT_DATE'][:10]
    date.fromisoformat(end)
    if table in DETAIL:
        report=x['REPORT']
    elif table=='us':
        report=x['REPORT_TYPE']
    elif table=='hk':
        report=x['REPORT_TYPE'][:4]+'/'+REPORT_TYPE[x['REPORT_TYPE'][5:]]
    else:
        report=end[:4]+'/'+REPORT_TYPE[x['REPORT_TYPE']]
        if end[5:]!={'FY':'12-31','Q1':'03-31','Q6':'06-30','Q9':'09-30'}[report[5:]]:
            raise ValueError(f'bad report date {end} {report}')
    if not re.fullmatch(r'\d{4}/(?:FY|Q[123469])',report):raise ValueError(report)
    return end,report

def normalize(company,cache):
    code=company['code']
    sources={}
    by_key={}
    notices=defaultdict(dict)
    # Read the statement currency first. Never infer it from the listing.
    for table,security in sorted(requests_for(code),key=lambda t:t[0] in ('us','hk')):
        raw=json.loads((cache/f'{security}-{table}.json').read_bytes())
        fields=FIELDS[table][1]
        if table in ('us','hk'):
            # HK PE and PB snapshots repeat across old reports and do not establish historical prices.
            fields={k:v for k,v in fields.items() if k in RATIOS}
        reverse={v:k for k,v in fields.items()}
        sources[table]=dict(name=TABLE_NAMES[table],sourceCode=security,table=FIELDS[table][0],fields=fields,
                            url=raw['url'],checkedAt=raw['checkedAt'],sha256=raw['sha256'])
        for x in raw['payload']['result']['data']:
            if x['SECUCODE']!=security:raise ValueError('Security mismatch')
            key=report_key(x,table)
            period,report=key
            checked=raw['checkedAt'][:10]
            notice=(x.get('NOTICE_DATE') or '')[:10]
            if period>checked or (notice and not period<=notice<=checked):raise ValueError((code,period,notice,checked))
            currency=x.get('CURRENCY_CODE') or x.get('CURRENCY_ABBR') or x.get('CURRENCY')
            if table=='hk':
                available={k[2] for k in by_key if k[:2]==key}
                if len(available)!=1:continue
                currency=available.pop()
            key=(*key,currency)
            if table=='us' and key not in by_key:continue
            if currency not in {'CNY','HKD','USD','GBP'}:raise ValueError((code,period,currency))
            basis='FY' if report.endswith('/FY') else 'Q' if report[5:] in ('Q2','Q3','Q4') else 'YTD'
            row=by_key.setdefault(key,dict(period=period,report=report,basis=basis,currency=currency))
            if row['currency']!=currency:raise ValueError((code,period,'currency conflict'))
            if x.get('START_DATE') and table not in ('hk','us'):
                start=x['START_DATE'][:10]
                if start>period or row.setdefault('start',start)!=start:raise ValueError((code,period,'start conflict',start,row.get('start')))
            if x.get('ACCOUNT_STANDARD'):
                row.setdefault('standard',x['ACCOUNT_STANDARD'])
            if notice:notices[key][table]=notice
            if table in DETAIL:
                values={reverse[x['STD_ITEM_CODE']]:x['AMOUNT']}
            else:
                values={k:x[field] for k,field in fields.items()}
            for k,v in values.items():
                if v is None:continue
                if not isinstance(v,(int,float)) or k in row:raise ValueError((code,key,k,'invalid or duplicate value'))
                row[k]=v
    rows=[]
    checks=defaultdict(int)
    for key,row in sorted(by_key.items()):
        if not row.keys() & LABELS.keys():continue
        dates=notices[key]
        row['disclosedAt']=max(dates.values(),default=None)
        if len(set(dates.values()))>1:row['noticeDates']=dates
        for name,total,a,b in [('balance','assets','liabilities','equity'),('profit','net_profit','parent_profit','minority_profit')]:
            if all(field in row for field in (total,a,b)):
                checks[name]+=1
                if abs(row[total]-row[a]-row[b])>max(1,abs(row[total])*1e-5):
                    checks[name+'Alert']+=1
                    row.setdefault('alerts',[]).append(name)
        rows.append(row)
    if not rows:raise ValueError(f'empty company: {code}')
    metadata=dict(id=HOTELS.get(code,code.lower().replace('.','-')),name=company['name'],code=code,
                  sector='酒店' if code in HOTELS else company['sector'],sourceCode=security,source=SOURCE,
                  firstPeriod=rows[0]['period'],lastPeriod=rows[-1]['period'],count=len(rows),
                  observations=sum(len(r.keys()&LABELS.keys()) for r in rows),
                  path=f'data/history/companies-{code}.json',updatedAt=max(s['checkedAt'] for s in sources.values()),
                  currencies=sorted({r['currency'] for r in rows}),checks=dict(checks))
    return metadata,dict(**metadata,sources=sources,rows=rows)

def dump(path,data):
    text=json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':'))+'\n'
    temp=path.with_suffix('.tmp')
    temp.write_text(text,encoding='utf8',newline='\n')
    os.replace(temp,path)

def build(cache,selected=None):
    OUT.mkdir(exist_ok=True,parents=True)
    index=OUT/'companies-index.json'
    previous={c['code']:c for c in json.loads(index.read_bytes())['rows']} if index.exists() else {}
    pending=[]
    for company in coverage():
        code=company['code']
        if selected and code not in selected:continue
        meta,shard=normalize(company,cache)
        if code in previous:
            old=json.loads((ROOT/previous[code]['path']).read_bytes())
            new_keys={(r['period'],r['report'],r['currency'],k) for r in shard['rows'] for k in r.keys() & LABELS.keys()}
            if any((r['period'],r['report'],r['currency'],k) not in new_keys for r in old['rows'] for k in r.keys() & LABELS.keys()):
                raise ValueError(f'{code} coverage shrank. Review source revisions before replacing history.')
        previous[code]=meta
        pending.append(shard)
    if not pending:raise ValueError('no matching companies')
    rows=[previous[c['code']] for c in coverage() if c['code'] in previous]
    for shard in pending:dump(ROOT/shard['path'],shard)
    payload=dict(source=SOURCE,scope='集团合并，按数据源标准化字段列示，含上市前及历史主体数据',status='vendor',
        updatedAt=max(c['updatedAt'] for c in rows),count=sum(c['count'] for c in rows),
        observations=sum(c['observations'] for c in rows),firstPeriod=min(c['firstPeriod'] for c in rows),
        lastPeriod=max(c['lastPeriod'] for c in rows),metrics=LABELS,percent=list(RATIOS),
        unit='原币元，每股收益为原币元/股，收益率等为 %。港股营运收入、股东应占溢利按集团口径展示。',
        notes=['Q1 同时属于单季和累计。Q6、Q9 分别为半年、前三季累计。资产负债表为期末值。',
               '直接披露的单季与累计独立留存。数据源未给出披露日期时留空。不同财年及币种分开比较。',
               '财务指标取自公开数据接口，未逐笔核对公告。上市前、重组前主体与当前经营范围可能不同。'],
        rows=rows)
    dump(index,payload)
    print(len(rows),'companies,',payload['count'],'reports,',payload['observations'],'observations')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache',required=True,type=Path,help='Private directory outside the website')
    parser.add_argument('--code',action='append',help='Refresh a single company by coverage code. Repeatable.')
    parser.add_argument('--fetch',action='store_true',help='Download missing raw API responses')
    parser.add_argument('--refresh',action='store_true',help='Revalidate all selected responses')
    args=parser.parse_args()
    if args.cache.resolve().is_relative_to(ROOT):parser.error('cache must stay outside the published site')
    if args.fetch or args.refresh:fetch(args.cache,args.code,args.refresh)
    build(args.cache,args.code)
