"""Refresh reviewed Choice series and official history; credentials never enter snapshots."""
import argparse, calendar, hashlib, io, json, math, os, re, sys, tomllib, time, tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from urllib.request import Request, build_opener
from urllib.error import HTTPError, URLError
from miaoxiang_mcp import Client, URL, configured_key
from gold_jewelry import NoRedirect, atomic_json
import macro_due as due

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data/macro'
class RateLimitError(ValueError):pass

class RequestPacer:
    """Keep provider starts four seconds apart, including time spent awaiting replies."""
    def __init__(self, interval=4):
        self.interval=interval
        self.last_started=None

    def wait(self):
        if self.last_started is not None:
            remaining=self.interval-(time.monotonic()-self.last_started)
            if remaining>0:time.sleep(remaining)
        self.last_started=time.monotonic()
# Exact official non-publication events, never a recurring missing-month rule.
BLS_CPI_SHUTDOWN='https://www.bls.gov/bls/2025-lapse-revised-release-dates.htm'
BLS_CPS_SHUTDOWN='https://www.bls.gov/cps/methods/2025-federal-government-shutdown-impact-cps.htm'
NON_PUBLICATION={
    'us-cpi':BLS_CPI_SHUTDOWN,'bls-CUUR0000SA0':BLS_CPI_SHUTDOWN,
    'us-core-cpi':BLS_CPI_SHUTDOWN,'bls-CUUR0000SA0L1E':BLS_CPI_SHUTDOWN,
    'us-unemployment':BLS_CPS_SHUTDOWN,'bls-LNS14000000':BLS_CPS_SHUTDOWN,
}



def choice_key(config_path=None):
    """Use the existing local Codex credential provider when no CLI path is supplied."""
    if config_path is None and not os.getenv('EM_API_KEY','').strip():
        candidate=Path(os.getenv('CODEX_HOME') or Path.home()/'.codex')/'config.toml'
        if candidate.is_file():config_path=candidate
    return configured_key(config_path)

def choice_query(spec, start, cutoff):
    if spec['id'] in ('cn-exports-monthly', 'cn-imports-monthly'):
        names='中国:出口金额(按美元):当月同比(%)、中国:进口金额(按美元):当月同比(%)'
        return f'仅查询海关总署两个原始月度指标：{names}。{start}至{cutoff}。不要返回金额当月值或累计值，不要返回人民币口径；如指标不存在明确说明。保留准确指标名、来源、单位、原始代码与链接。'
    frequency={'monthly':'月度','quarterly':'季度','daily':'日度'}[spec['frequency']]
    query=f"{spec['originalName']}，来源{spec['publisher']}，{frequency}，{start}至{cutoff}区间，保留原始名称、精度和来源链接。"
    if spec.get('queryHint'):query+=' '+spec['queryHint']
    return query


def failure_info(exc):
    """Only reviewed error labels may enter published data; never exception prose."""
    messages={
        'Choice credentials missing':('credentials_missing','本机未读取到Choice授权配置'),
        'Credential helper failed':('credentials_helper','本机Choice授权读取失败'),
        'Treasury source overlap conflict':('source_conflict','两份官方收益率来源存在冲突，待复核'),
        'Treasury source migration conflict':('source_conflict','官方收益率与原历史不一致，待复核'),
        'Treasury source migration incomplete':('source_incomplete','官方收益率尚未覆盖全部原历史'),
        'No exact reviewed indicator':('indicator_not_found','来源未返回完全匹配的指标'),
        'Indicator code mismatch':('indicator_code','来源指标代码与审定记录不符'),
        'Reviewed series definition changed':('definition_changed','指标定义或映射发生变化，待复核'),
        'Source dimensions differ':('source_shape','来源表格行列不一致'),
        'Conflicting observations':('conflicting_values','来源对同一期间返回冲突值'),
        'Observation outside reviewed bounds':('out_of_bounds','来源数值超出审定范围'),
        'Untrusted source URL':('source_url','来源链接未通过校验'),
        'Unknown numeric representation':('numeric_format','来源数值格式无法识别'),
        'Boolean numeric value':('numeric_format','来源数值类型不符'),
        'Nonfinite value':('numeric_format','来源返回非有限数值'),
        'Provider business error':('provider_error','Choice接口返回业务错误'),
        'MCP protocol error':('provider_protocol','Choice连接协议错误'),
        'Missing or ambiguous MCP response':('provider_protocol','Choice响应缺失或不完整'),
    }
    if isinstance(exc,RateLimitError):code,reason='rate_limit','Choice请求频率受限'
    elif isinstance(exc,TimeoutError):code,reason='timeout','数据源请求超时'
    elif isinstance(exc,HTTPError):code,reason='http_'+str(exc.code),'数据源HTTP '+str(exc.code)
    elif isinstance(exc,URLError):code,reason='network','数据源连接失败'
    else:code,reason=messages.get(str(exc),('refresh_failed','数据更新未完成，需检查来源或连接'))
    return {'errorCode':code,'reason':reason,'error':reason+'，保留已有历史。'}

def compact_json(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    fd,name=tempfile.mkstemp(prefix='.macro-',dir=path.parent)
    try:
        with os.fdopen(fd,'w',encoding='utf-8') as f:f.write(json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n')
        os.replace(name,path)
    finally:
        if os.path.exists(name):os.unlink(name)

def numeric(value):
    if value in (None,'','-','--','—'):return None
    if isinstance(value,bool):raise ValueError('Boolean numeric value')
    text=str(value).replace(',','').strip()
    match=re.fullmatch(r'(-?\d+(?:\.\d+)?)(万亿|亿|万)?',text)
    if not match:raise ValueError('Unknown numeric representation')
    result=float(match[1])*{None:1,'万':1e4,'亿':1e8,'万亿':1e12}[match[2]]
    if not math.isfinite(result):raise ValueError('Nonfinite value')
    return result, bool(match[2])

def body_of(receipt):
    if receipt.get('isError'):raise ValueError('Provider business error')
    if 'data' in receipt:return receipt
    tables=[]
    for item in receipt.get('content',[]):
        if item.get('type')=='text':
            body=json.loads(item['text'])
            if isinstance(body,dict) and ('操作过于频繁' in str(body.get('message','')) or 'rate limit' in str(body.get('message','')).lower()):raise RateLimitError('Provider rate limit')
            if isinstance(body,dict):tables.extend(body.get('data',[]))
    return {'data':tables}

def valid_period(period,frequency):
    if frequency=='monthly':return bool(re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])',period))
    if frequency=='quarterly':return bool(re.fullmatch(r'\d{4}-Q[1-4]',period))
    if frequency=='daily':
        try:return bool(re.fullmatch(r'\d{4}-\d{2}-\d{2}',period)) and bool(date.fromisoformat(period))
        except ValueError:return False
    return False

def end_of(period,frequency):
    if frequency=='daily':return period
    year=int(period[:4]);month=int(period[-1])*3 if frequency=='quarterly' else int(period[-2:])
    return date(year,month,calendar.monthrange(year,month)[1]).isoformat()

def coverage(observations,spec):
    periods=sorted(r['period'] for r in observations);missing=[];structural=[];unpublished=[]
    if periods and spec['frequency'] in ('monthly','quarterly'):
        step=1 if spec['frequency']=='monthly' else 3
        start=int(periods[0][:4])*12+(int(periods[0][-2:])-1 if step==1 else (int(periods[0][-1])-1)*3)
        stop=int(periods[-1][:4])*12+(int(periods[-1][-2:])-1 if step==1 else (int(periods[-1][-1])-1)*3)
        present=set(periods)
        for index in range(start,stop+1,step):
            year,month=divmod(index,12)
            period=f'{year}-{month+1:02}' if step==1 else f'{year}-Q{month//3+1}'
            if period not in present:
                if period=='2025-10' and NON_PUBLICATION.get(spec.get('id')):
                    structural.append(period)
                    unpublished.append({'period':period,'reason':'2025年联邦政府停摆，官方未发布','sourceUrl':NON_PUBLICATION[spec['id']]})
                else:(structural if month+1 in spec.get('expectedMissingMonths',[]) else missing).append(period)
    requested=spec.get('start')
    requested_period=(requested[:7] if spec['frequency']=='monthly' else requested[:4]+'-Q'+str((int(requested[5:7])-1)//3+1)) if requested and spec['frequency']!='daily' else None
    # Non-publication at the beginning of a year is not truncated history.
    earliest=next((p for p in periods if spec['frequency']!='monthly' or int(p[-2:]) not in spec.get('expectedMissingMonths',[])),None)
    expected=requested_period
    if expected and spec['frequency']=='monthly':
        while int(expected[-2:]) in spec.get('expectedMissingMonths',[]):
            y,m=int(expected[:4]),int(expected[-2:]);expected=f'{y+1 if m==12 else y}-{1 if m==12 else m+1:02}'
    short=bool(expected and earliest and earliest>expected)
    if requested and periods and spec['frequency']=='daily':short=(date.fromisoformat(periods[0])-date.fromisoformat(requested)).days>7
    return {'start':periods[0] if periods else None,'end':periods[-1] if periods else None,'count':len(periods),'requestedStart':requested,'historyShort':short,
            'missingPeriods':missing,'structuralPeriods':structural,'complete':bool(periods) and not missing and not short,
            'calendar': '交易日序列；不将周末及节假日算作缺失' if spec['frequency']=='daily' else '原始发布频率',**({'unpublishedPeriods':unpublished} if unpublished else {})}

def normalize(receipt,spec,cutoff):
    observations={};links=set();codes=set();matched=0
    for table in body_of(receipt).get('data',[]):
        columns=table.get('columns',[])
        # A semantic search may also return annual or otherwise incompatible tables.
        periods=columns[2:]
        if not periods or not all(valid_period(p,spec['frequency']) for p in periods):continue
        table_links=[x.get('choiceUrl','') for x in table.get('meta',{}).get('jumpUrlList',[])]
        table_codes=set()
        for link in table_links:
            u=urlparse(link)
            if u.scheme!='https' or u.hostname!='choicew2z.eastmoney.com':raise ValueError('Untrusted source URL')
            table_codes.update(parse_qs(u.fragment.split('?',1)[-1]).get('macroids',[''])[0].split(','))
        for row in table.get('items',[]):
            if len(row)<2 or row[0]!=spec['originalName'] or row[1]!=spec['publisher']:continue
            if len(row)!=len(columns):raise ValueError('Source dimensions differ')
            if spec.get('code') and spec['code'] not in table_codes:raise ValueError('Indicator code mismatch')
            if spec.get('codeCandidates') and not table_codes.intersection(spec['codeCandidates']):raise ValueError('Indicator code mismatch')
            matched+=1;links.update(table_links)
            # The jump URL describes the whole table, including unrelated forecast rows.
            if spec.get('id') in ('cn-cpi','consumer-cpi') and spec.get('code'):
                codes.add(spec['code'])
            else:
                codes.update(table_codes)
            for period,raw in zip(periods,row[2:]):
                if end_of(period,spec['frequency'])>cutoff or end_of(period,spec['frequency'])<spec['start']:continue
                parsed=numeric(raw)
                if parsed is None:continue
                value,rounded=parsed;value=round(value*spec.get('scale',1)+spec.get('offset',0),10)
                if not math.isfinite(value) or value < spec.get('minValue',-math.inf) or value > spec.get('maxValue',math.inf):raise ValueError('Observation outside reviewed bounds')
                if period in observations and observations[period]['value']!=value:raise ValueError('Conflicting observations')
                observations[period]={'period':period,'value':value,'releaseDate':None,'sourceUrl':next(iter(table_links),None),
                    **({'basis':'jan_feb'} if spec.get('combinedMonths') and int(period[-2:]) in spec['combinedMonths'] else {}),
                    'footnotes':['源接口金额已舍入，保留原精度'] if rounded else []}
    if not matched or not observations:raise ValueError('No exact reviewed indicator')
    result={'status':'ready','observations':sorted(observations.values(),key=lambda r:r['period']),
        'sourceOrganization':spec['publisher'],'provider':'东方财富 Choice / 妙想 MCP','providerCodes':sorted(codes),
        'sourceUrl':sorted(links)[0],'receiptSha256':hashlib.sha256(json.dumps(receipt,ensure_ascii=False,sort_keys=True).encode()).hexdigest(),
        'metric':spec.get('metric'), 'spec':{**{k:spec[k] for k in ('name','unit','kind','frequency','adjustment','combinedMonths','minValue','maxValue','staleDays') if k in spec},'definition':spec.get('adjustment',spec['originalName'])},
        'registryId':spec['id'],'coverage':coverage(list(observations.values()),spec)}
    if spec['id'] in ('cn-cpi','consumer-cpi'):
        result['receiptSha256']=hashlib.sha256(json.dumps(receipt,ensure_ascii=False).encode()).hexdigest()
    if spec.get('consumerId'):result.update(consumerId=spec['consumerId'],basis=spec['basis'],consumerMeasure=spec.get('consumerMeasure','value'))
    return result

def merge_history(previous,result,spec,now):
    # Same reviewed metric only: never join an old level with a newly selected growth rate.
    fingerprint=hashlib.sha256(json.dumps({k:spec.get(k) for k in ('id','originalName','publisher','unit','kind','frequency','code','scale','offset')},sort_keys=True).encode()).hexdigest()
    if previous.get('identitySha256') and previous['identitySha256']!=fingerprint:raise ValueError('Reviewed series definition changed')
    mapping=hashlib.sha256(json.dumps({k:spec.get(k) for k in ('consumerId','consumerMeasure','basis','combinedMonths','adjustment')},sort_keys=True).encode()).hexdigest()
    if previous.get('mappingSha256') and previous['mappingSha256']!=mapping:raise ValueError('Reviewed series definition changed')
    if previous.get('consumerId') and any(previous.get(k,'value' if k=='consumerMeasure' else None)!=spec.get(k,'value' if k=='consumerMeasure' else None) for k in ('consumerId','consumerMeasure','basis')):raise ValueError('Reviewed series definition changed')
    old=previous.get('observations',[]) if previous.get('registryId')==spec['id'] else []
    if spec['id']=='consumer-core-cpi' and previous.get('sourceUrl') and previous.get('sourceUrl')!=result.get('sourceUrl'):
        old=[{'sourceUrl':previous['sourceUrl'],'provider':previous.get('provider'),**r} for r in old]
    rows={r['period']:r for r in old};revisions=0
    for row in result['observations']:
        existing=rows.get(row['period'])
        if spec['id']=='consumer-core-cpi' and existing and existing['value']==row['value'] and existing.get('provider')=='国家统计局' and existing.get('receiptSha256'):
            row=existing
        if existing and existing['value']!=row['value']:revisions+=1
        if existing and existing['value']==row['value'] and existing.get('releaseDate'):row={**row,'releaseDate':existing['releaseDate']}
        rows[row['period']]=row
    result={**result,'identitySha256':fingerprint,'mappingSha256':mapping,'observations':sorted(rows.values(),key=lambda r:r['period']),'fetchedAt':now,'checkedAt':now,'revisedCount':revisions}
    result['coverage']=coverage(result['observations'],spec)
    return result

def preserve_release_dates(previous_rows,incoming_rows):
    """Keep a verified publication date when a later source response omits it."""
    previous={row.get('period'):row for row in previous_rows}
    preserved=[]
    for row in incoming_rows:
        prior=previous.get(row.get('period'))
        if row.get('releaseDate') is None and prior and prior.get('releaseDate'):
            row={**row,'releaseDate':prior['releaseDate']}
        preserved.append(row)
    return preserved

def fetch_bytes(url):
    with build_opener(NoRedirect()).open(Request(url,headers={'User-Agent':'GuojinMacro/2.0'}),timeout=60) as response:
        return response.read(12_000_001)

def bea_gdp(cutoff):
    from openpyxl import load_workbook
    url='https://apps.bea.gov/national/Release/XLS/Survey/Section1All_xls.xlsx'
    raw=fetch_bytes(url)
    if len(raw)>12_000_000:raise ValueError('Workbook too large')
    book=load_workbook(io.BytesIO(raw),read_only=True,data_only=True);rows=list(book['T10101-Q'].values)
    if not str(rows[0][0]).startswith('Table 1.1.1. Percent Change From Preceding Period in Real Gross Domestic Product'):raise ValueError('BEA table identity')
    header=next(r for r in rows if r[0]=='Line');target=next(r for r in rows if r[2]=='A191RL')
    observations=[]
    for period,value in zip(header[3:],target[3:]):
        if not isinstance(period,str) or not re.fullmatch(r'\d{4}Q[1-4]',period):continue
        period=period[:4]+'-'+period[4:]
        if period<'2016-Q1' or end_of(period,'quarterly')>cutoff or not isinstance(value,(int,float)):continue
        observations.append({'period':period,'value':float(value),'releaseDate':None,'sourceUrl':url})
    spec={'id':'us-gdp-quarter','frequency':'quarterly'}
    return {'status':'ready','registryId':'bea-real-gdp','observations':observations,'provider':'BEA 官方工作簿',
        'sourceOrganization':'美国经济分析局 BEA','sourceUrl':url,'receiptSha256':hashlib.sha256(raw).hexdigest(),
        'spec':{'name':'实际GDP季度增长（折年率）','unit':'%','kind':'rate','frequency':'quarterly','adjustment':'季调环比折年率'},'coverage':coverage(observations,spec)}

def bls_history(catalog,cutoff,series_ids=None):
    from macro_data import fetch,observation,period_end
    wanted=[s for s in catalog['series'] if s['adapter']=='bls' and (series_ids is None or s['id'] in series_ids)];out={s['id']:[] for s in wanted}
    for year in range(2016,int(cutoff[:4])+1,3):
        payload={'seriesid':[s['code'] for s in wanted],'startyear':str(year),'endyear':str(min(year+2,int(cutoff[:4])))}
        body,digest=fetch('https://api.bls.gov/publicAPI/v2/timeseries/data/',payload)
        if body.get('status')!='REQUEST_SUCCEEDED':raise ValueError('BLS rejected history')
        for series in body['Results']['series']:
            spec=next(s for s in wanted if s['code']==series['seriesID'])
            for row in series['data']:
                if not re.fullmatch(r'M(0[1-9]|1[0-2])',row['period']):continue
                period=row['year']+'-'+row['period'][1:]
                if period_end(period,'monthly').isoformat()>cutoff or row['value'] in ('-',None,''):continue
                out[spec['id']].append(observation(period,float(row['value'])))
    return {s['id']:{'status':'ready','registryId':'bls-'+s['code'],'observations':sorted(out[s['id']],key=lambda r:r['period']),
        'sourceOrganization':'美国劳工统计局 BLS','provider':'BLS 官方 API','sourceUrl':'https://data.bls.gov/timeseries/'+s['code'],
        'coverage':coverage(out[s['id']],s)} for s in wanted if out[s['id']]}

def census_housing(cutoff):
    from openpyxl import load_workbook
    url='https://www.census.gov/construction/nrc/xls/starts_cust.xlsx'
    request=Request(url,headers={'User-Agent':'Mozilla/5.0','Referer':'https://www.census.gov/construction/nrc/data/series.html'})
    with build_opener(NoRedirect()).open(request,timeout=60) as response:raw=response.read(12_000_001)
    if len(raw)>12_000_000:raise ValueError('Workbook too large')
    rows=list(load_workbook(io.BytesIO(raw),read_only=True,data_only=True)['Seasonally Adjusted'].values)
    if rows[0][0]!='New Privately-Owned Housing Units Started' or rows[3][0]!='Seasonally adjusted annual rate' or rows[4][1]!='United States' or rows[5][1]!='Total':raise ValueError('Census table identity')
    observations=[]
    for row in rows[6:]:
        if not isinstance(row[0],datetime) or not isinstance(row[1],(int,float)):continue
        period=row[0].strftime('%Y-%m')
        if period<'2016-01' or end_of(period,'monthly')>cutoff:continue
        observations.append({'period':period,'value':float(row[1]),'releaseDate':None,'sourceUrl':url})
    spec={'frequency':'monthly','start':'2016-01-01'}
    return {'status':'ready','registryId':'census-housing-saar','observations':observations,'provider':'Census 官方工作簿','sourceOrganization':'美国人口普查局 Census','sourceUrl':url,'receiptSha256':hashlib.sha256(raw).hexdigest(),
        'spec':{'name':'新屋开工','unit':'千套','kind':'level','frequency':'monthly','adjustment':'全国总量，季调折年率','definition':'新建私人住宅开工总量；美国人口普查局与HUD联合调查，季调折年率。'},'coverage':coverage(observations,spec)}

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--codex-config',type=Path);ap.add_argument('--receipts-dir',type=Path)
    ap.add_argument('--cutoff');ap.add_argument('--only',nargs='*');ap.add_argument('--skip-official',action='store_true');ap.add_argument('--consumer-only',action='store_true',help='Refresh mapped consumption series only; leave unrelated official series untouched');ap.add_argument('--official-only',nargs='+',choices=['bea-real-gdp','census-housing','bls-history','treasury-yields']);ap.add_argument('--due-only',action='store_true',help='Fetch only indicators inside their expected release windows');ap.add_argument('--full-history',action='store_true',help='Fetch the full registered history for a scheduled audit');args=ap.parse_args()
    if not args.cutoff:
        from zoneinfo import ZoneInfo
        args.cutoff=(datetime.now(ZoneInfo('Asia/Shanghai')).date() if args.due_only else date.today()).isoformat()
    date.fromisoformat(args.cutoff);registry=json.loads((DATA/'choice-registry.json').read_text(encoding='utf-8'))
    if registry.get('publicRedistributionApproved') is not True:raise ValueError('Publication authorization required')
    target=DATA/'automatic-series.json';now=datetime.now(timezone.utc).isoformat(timespec='seconds');errors=[]
    if args.only and set(args.only)-{s['id'] for s in registry['series']}:raise ValueError('Unknown registry ID')
    entries=[s for s in registry['series'] if (not args.only or s['id'] in args.only) and (not args.consumer_only or s.get('consumerId')) and s.get('adapter')!='treasury-public' and not args.official_only]
    plan=due.build_plan(date.fromisoformat(args.cutoff),registry,due.load_ledger()) if args.due_only else None
    if plan is not None:
        entries=[s for s in entries if s['id'] in plan['dueChoice']]
        if not entries and not plan['dueOfficial']:
            print(json.dumps({'noDataFetch':True,'dueScopes':plan['dueScopes']},ensure_ascii=False,separators=(',',':')));return 0
    previous=json.loads(target.read_text(encoding='utf-8')) if target.exists() else {'series':{}}
    values=dict(previous['series'])
    key=choice_key(args.codex_config) if entries else None
    receipts=[]
    if args.receipts_dir:
        for path in args.receipts_dir.glob('choice-*.json'):
            try:receipts.append(json.loads(path.read_text(encoding='utf-8')))
            except ValueError:pass
    remote={'client':None,'receipts':{}}
    pacer=RequestPacer()
    pending=[]
    def task(spec):
        if receipts:
            candidates=[]
            for r in receipts:
                try:candidates.append(normalize(r,spec,args.cutoff))
                except ValueError:pass
            if candidates:return max(candidates,key=lambda x:len(x['observations']))
        if not key:raise ValueError('Choice credentials missing')
        if remote['client'] is None:
            remote['client']=Client(key);remote['client'].initialize()
        client=remote['client']
        full_history=args.full_history or (args.due_only and args.cutoff[5:7]=='10' and spec['frequency']!='daily')
        start=due.incremental_start(spec,values.get(spec['id'],{}).get('observations',[]),full_history)
        if spec.get('lookbackYears') and (full_history or not values.get(spec['id'],{}).get('observations')):start=str(int(args.cutoff[:4])-spec['lookbackYears'])+'-01-01'
        query=choice_query(spec,start,args.cutoff)
        if query in remote['receipts']:return normalize(remote['receipts'][query],spec,args.cutoff)
        for attempt in range(4):
            if attempt:time.sleep(20*attempt)
            pacer.wait()
            result=client.rpc('tools/call',{'name':'mx_macro_data','arguments':{'query':query}})
            try:body_of(result);break
            except RateLimitError:
                if attempt==3:raise
        remote['receipts'][query]=result
        raw=json.dumps(result,ensure_ascii=False).encode();digest=hashlib.sha256(raw).hexdigest()
        receipt_dir=ROOT/'.cache/macro-receipts';receipt_dir.mkdir(parents=True,exist_ok=True)
        (receipt_dir/(digest[:16]+'.json')).write_bytes(raw)
        core_fallback=plan is not None and spec['id']=='consumer-core-cpi' and not full_history
        try:
            normalized=normalize(result,spec,args.cutoff)
        except ValueError as exc:
            if not core_fallback or str(exc)!='No exact reviewed indicator':
                raise
        else:
            if not core_fallback or due.has_expected_period(spec,normalized['observations'],date.fromisoformat(args.cutoff)):
                return normalized
        from nbs_core_cpi import latest_release
        row=latest_release(args.cutoff,receipt_dir)
        return {'registryId':spec['id'],'consumerId':spec['consumerId'],'consumerMeasure':'value',
                'basis':spec['basis'],'sourceOrganization':spec['publisher'],'status':'ready',
                'spec':{'unit':spec['unit'],'kind':spec['kind'],'frequency':spec['frequency'],'definition':spec['originalName']},
                'provider':row['provider'],'sourceUrl':row['sourceUrl'],'receiptSha256':row['receiptSha256'],
                'observations':[row]}
    # The provider rate-limits a shared key; serialize requests and reuse duplicate queries.
    with ThreadPoolExecutor(max_workers=1) as pool:
        futures={pool.submit(task,s):s for s in entries}
        for future in as_completed(futures):
            spec=futures[future]
            try:
                incoming=future.result()
                if plan is not None and not due.has_expected_period(spec,incoming.get('observations',[]),date.fromisoformat(args.cutoff)):
                    # The source has not published this period yet. Leave the window open for tomorrow's retry.
                    pending.append(spec['id'])
                    continue
                existing=values.get(spec['id'],{})
                merged=merge_history(existing,incoming,spec,now)
                values[spec['id']]=existing if due.semantic_payload(existing)==due.semantic_payload(merged) else merged
                if plan is not None:
                    d=date.fromisoformat(args.cutoff);ledger=due.load_ledger();ledger.setdefault('choice',{})[spec['id']]=due.window_key(d,due.group_for(spec));due.save_ledger(ledger)
            except Exception as exc:
                info=failure_info(exc)
                errors.append({'id':spec['id'],'errorType':type(exc).__name__,'errorCode':info['errorCode'],'reason':info['reason']})
                values[spec['id']]={**values.get(spec['id'],{}),'status':'error','checkedAt':now,'errorCode':info['errorCode'],'error':info['error']}

    if not args.skip_official and not args.consumer_only:
        from treasury_yields import refresh as treasury_refresh
        for name,fn in [('bea-real-gdp',lambda:{'us-gdp-quarter':bea_gdp(args.cutoff)}),('census-housing',lambda:{'us-housing-starts':census_housing(args.cutoff)}),('treasury-yields',lambda:{'us-treasury10':treasury_refresh(args.cutoff,values.get('us-treasury10',{}))}),('bls-history',lambda:bls_history(json.loads((DATA/'catalog.json').read_text(encoding='utf-8')),args.cutoff))]:
            if args.official_only and name not in args.official_only:continue
            due_sources=[]
            if plan is not None and name=='bls-history':
                due_sources=[x for x in plan['dueOfficial'] if x in ('bls-cpi','bls-employment')]
                if not due_sources:continue
                wanted=set()
                if 'bls-cpi' in due_sources:wanted.update(('us-cpi','us-core-cpi'))
                if 'bls-employment' in due_sources:wanted.update(('us-unemployment','us-payroll','us-earnings'))
                fn=lambda wanted=wanted:bls_history(json.loads((DATA/'catalog.json').read_text(encoding='utf-8')),args.cutoff,wanted)
            elif plan is not None and name not in plan['dueOfficial']:continue
            try:
                source_results=fn()
                if plan is not None and name=='bls-history' and not source_results:raise ValueError('BLS returned no scheduled series')
                ready_sources=set()
                for id,result in source_results.items():
                    # Authoritative BLS retains index/seasonal definitions, with full history.
                    frequency=result.get('spec',{}).get('frequency') or ('quarterly' if id=='us-gdp-quarter' else 'monthly')
                    spec={'id':result['registryId'],'frequency':frequency,'start':'2016-01-01'}
                    source=('bls-cpi' if id in ('us-cpi','us-core-cpi') else 'bls-employment' if id in ('us-unemployment','us-payroll','us-earnings') else name)
                    if plan is not None and not due.has_expected_period(spec,result.get('observations',[]),date.fromisoformat(args.cutoff)):
                        pending.append(id)
                        continue
                    if plan is not None:ready_sources.add(source)
                    prior=values.get(id,{})
                    if prior.get('registryId')==result['registryId']:
                        result['observations']=preserve_release_dates(prior.get('observations',[]),result.get('observations',[]))
                        rows={r['period']:r for r in prior.get('observations',[])};rows.update({r['period']:r for r in result['observations']})
                        result['observations']=sorted(rows.values(),key=lambda r:r['period']);result['coverage']=coverage(result['observations'],spec)
                    candidate={**result,'fetchedAt':now,'checkedAt':now}
                    values[id]=prior if due.semantic_payload(prior)==due.semantic_payload(candidate) else candidate
                if plan is not None:
                    d=date.fromisoformat(args.cutoff);ledger=due.load_ledger()
                    for source in ready_sources:ledger.setdefault('official',{})[source]=due.official_key(d,source)
                    due.save_ledger(ledger)
            except Exception as exc:
                info=failure_info(exc)
                errors.append({'id':name,'errorType':type(exc).__name__,'errorCode':info['errorCode'],'reason':info['reason']})
                ids=['us-gdp-quarter'] if name=='bea-real-gdp' else ['us-housing-starts'] if name=='census-housing' else ['us-treasury10'] if name=='treasury-yields' else (['us-cpi','us-core-cpi'] if 'bls-cpi' in due_sources else [])+(['us-unemployment','us-payroll','us-earnings'] if 'bls-employment' in due_sources else []) if plan is not None else [s['id'] for s in json.loads((DATA/'catalog.json').read_text(encoding='utf-8'))['series'] if s['adapter']=='bls']
                for id in ids:values[id]={**values.get(id,{}),'status':'error','checkedAt':now,'errorCode':info['errorCode'],'error':info['error']}
    if args.due_only and due.semantic_payload({'series':values,'errors':errors}) == due.semantic_payload({'series':previous.get('series',{}),'errors':previous.get('errors',[])}):
        print(json.dumps({'noChange':True,'series':len(values),'pending':pending,'failures':errors},ensure_ascii=False,separators=(',',':')))
        return 1 if errors else 0
    output={'version':1,'cutoff':args.cutoff,'checkedAt':now,'publicRedistributionApproved':True,'series':values,'errors':errors}
    for series in values.values():
        for row in series.get('observations',[]):
            if not row.get('sourceUrl') or row['sourceUrl']==series.get('sourceUrl'):row.pop('sourceUrl',None)
            if not row.get('footnotes'):row.pop('footnotes',None)
    compact_json(target,output)
    atomic_json(DATA/'coverage.json',{'version':1,'checkedAt':now,'series':{k:v.get('coverage',{}) for k,v in values.items()},'errors':errors})
    print(json.dumps({'series':len(values),'ready':sum(v.get('status')=='ready' and bool(v.get('observations')) for v in values.values()),'withHistory':sum(bool(v.get('observations')) for v in values.values()),'pending':pending,'failures':errors},ensure_ascii=False))
    return 1 if errors else 0

if __name__=='__main__':
    try:sys.exit(main())
    except Exception as exc:print(json.dumps({'ok':False,'errorType':type(exc).__name__}));sys.exit(2)
