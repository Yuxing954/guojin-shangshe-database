"""Build public hotel research data; never read internal workbook files or credentials."""
import json, pathlib, re, hashlib, collections, argparse
ROOT=pathlib.Path(__file__).resolve().parents[1]
def read(p): return json.loads((ROOT/p).read_text(encoding='utf-8-sig'))
def write(p,d):
 p=ROOT/p;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def read_inputs():
 index=read('data/companies/research/verified-inputs.json')
 return index.get('observations',[]) + [r for p in index.get('parts',[]) for r in read(p)['observations']]
def build():
 catalog=read('data/companies/catalog.json'); rows=[]; forecasts=[]; issues=[]
 paths=[]
 for c in catalog['companies']:
  index=read(c['file']);paths.extend(index.get('parts',[c['file']]))
 for p in ['supplements','choice','workbook-disclosures']:
  index=read('data/companies/'+p+'.json');paths.extend(index.get('parts',[]))
 for p in dict.fromkeys(paths):
  for r in read(p).get('observations',[]):
   r=dict(r);r['datasetPath']=p
   if r.get('status')=='forecast': forecasts.append(r);continue
   if '模型' in r.get('basis','') or not r.get('reportUrl'):
    r['researchStatus']='pending'
   else:r['researchStatus']='transcribed'
   rows.append(r)
 extra=ROOT/'data/companies/research/verified-inputs.json'
 verified=read_inputs() if extra.exists() else []
 superseded={i for r in verified for i in r.get('supersedes',[])}
 verified=[r for r in verified if r['id'] not in superseded]
 for r in verified:
  if r.get('sourceId','').startswith('choice'):
   r['sourceType']='Choice标准化接口'
   if r.get('status')=='disclosed':r['status']='vendor'
  r['metric']={'parent_net_profit':'parent_profit','opened_hotels':'opened','pipeline_hotels':'pipeline'}.get(r['metric'],r['metric'])
  if r.get('scope')=='集团整体' and r.get('region') in ['全部','全球','集团整体']:r['scope']='全部';r['region']='集团整体'
  if r['periodBasis']=='期末' and r['period'].endswith('FY'):r['originalPeriod']=r['period'];r['period']=r['period'][:4]+'Q4'
  if r.get('periodBasis')=='年度':r['periodBasis']='全年累计'
  if re.fullmatch(r'20\d\dH1',r['period']) and r['periodBasis'] in ['年初至今累计','期末']:r['originalPeriod']=r['period'];r['period']=r['period'][:4]+'Q2'
  if re.fullmatch(r'20\d\d9M',r['period']):r['originalPeriod']=r['period'];r['period']=r['period'][:4]+'Q3'
  assert r.get('sourceId') or r.get('reportUrl'), 'source missing'
  assert r.get('periodBasis') in ['单季','期末','年初至今累计','全年累计']
  r['researchStatus']='verified'
 rows.extend(verified)
 seen={};unique=[]
 for r in rows:
  k=r.get('id')
  if k in seen:
   if r!=seen[k]:issues.append({'type':'duplicate-id','id':k})
   continue
  seen[k]=r;unique.append(r)
 rows=[r for r in unique if r.get('researchStatus')=='verified' or ((r.get('reportUrl') or '').startswith('https://') and '模型' not in r.get('basis',''))]
 metrics={m['id']:m for m in catalog['metrics']}
 extra_metrics={'cost':'营业成本','income_tax':'所得税费用','minority_profit':'少数股东损益','investment_income':'投资收益','fair_value_gain':'公允价值变动收益','rd_expense':'研发费用','retail_gross_profit':'零售毛利润','hotel_gross_profit':'酒店毛利润','fcf':'自由现金流','net_margin':'归母净利率','sales_ratio':'销售费用率','admin_ratio':'管理费用率','ebitda_margin':'EBITDA利润率','unallocated':'未分配差额'}
 extra_metrics.update({'upfront_franchise_revenue':'前期加盟服务费收入','ongoing_franchise_labor_revenue':'持续加盟及劳务派遣收入','pretax_profit':'利润总额','short_debt':'短期借款','long_debt':'长期借款','inventories':'存货','right_of_use_assets':'使用权资产','lease_liabilities':'租赁负债','receivables':'应收账款','fixed_assets':'固定资产','construction_in_progress':'在建工程','goodwill':'商誉','dividends':'现金分红','buybacks':'股票回购'})
 extra_metrics.update({'eps_diluted':'摊薄每股收益（普通股）','restricted_cash':'受限现金','total_equity':'净资产合计','intangible_assets':'无形资产','system_turnover':'系统酒店营业额','fixed_depreciation':'固定资产折旧','intangible_amortization':'无形资产摊销','longterm_amortization':'长期待摊费用摊销','rou_amortization':'使用权资产摊销','operating_lease_rou_assets':'经营租赁使用权资产','finance_lease_rou_assets':'融资租赁使用权资产','operating_lease_liabilities_current':'经营租赁负债流动部分','operating_lease_liabilities_noncurrent':'经营租赁负债非流动部分','finance_lease_liabilities_current':'融资租赁负债流动部分','finance_lease_liabilities_noncurrent':'融资租赁负债非流动部分'})
 extra_metrics.update({'rental_cost':'租金成本','personnel_cost':'人工成本','preopening_expense':'开业前费用','interest_expense':'利息费用','interest_income':'利息收入','net_profit':'净利润'})
 for k,v in extra_metrics.items():metrics.setdefault(k,{'id':k,'name':v,'unit':'%' if k.endswith(('margin','ratio')) else '百万元','category':'财务','aggregation':'average' if k.endswith(('margin','ratio')) else 'flow'})
 for k in ['short_debt','long_debt','inventories','right_of_use_assets','lease_liabilities','receivables','fixed_assets','construction_in_progress','goodwill']:
  metrics[k]['aggregation']='stock'
 for k in ['restricted_cash','total_equity','intangible_assets','operating_lease_rou_assets','finance_lease_rou_assets','operating_lease_liabilities_current','operating_lease_liabilities_noncurrent','finance_lease_liabilities_current','finance_lease_liabilities_noncurrent']:metrics[k]['aggregation']='stock'
 for k in ['eps','eps_diluted']:
  if k in metrics:metrics[k].update(aggregation='average',unit='元/股')
 # Derived values require exactly matching source, period and accounting scope.
 groups=collections.defaultdict(dict)
 for r in verified:
  k=tuple(r.get(x,'') for x in ['companyId','period','periodBasis','currency','scope','region','mode','basis','sourceId'])
  groups[k][r['metric']]=r
 for g in groups.values():
  def calc(metric,inputs,fn,unit='百万元'):
   if not all(i in g and isinstance(g[i].get('value'),(int,float)) for i in inputs):return
   try:value=fn(*[g[i]['value'] for i in inputs])
   except ZeroDivisionError:return
   r=dict(g[inputs[0]]);r.update(id=r['id']+'-'+metric,metric=metric,value=value,unit=unit,status='derived',inputs=[g[i]['id'] for i in inputs],formula=metric+'('+','.join(inputs)+')',researchStatus='verified');rows.append(r);g[metric]=r
  if 'cost' not in g:
   if 'retail_cost' in g:calc('cost',['hotel_cost','retail_cost','other_cost'],lambda a,b,c:a+b+c)
   else:calc('cost',['hotel_cost','other_cost'],lambda a,b:a+b)
  calc('gross_profit',['revenue','cost'],lambda a,b:a-b)
  calc('gross_margin',['gross_profit','revenue'],lambda a,b:a/b*100,'%')
  calc('net_margin',['parent_profit','revenue'],lambda a,b:a/b*100,'%')
  if 'net_profit' not in g:calc('net_profit',['parent_profit','minority_profit'],lambda a,b:a+b)
  calc('sales_ratio',['sales_expense','revenue'],lambda a,b:a/b*100,'%')
  calc('admin_ratio',['admin_expense','revenue'],lambda a,b:a/b*100,'%')
  calc('ebitda_margin',['ebitda','revenue'],lambda a,b:a/b*100,'%')
  calc('fcf',['operating_cf','capex'],lambda a,b:a-b)
  calc('retail_gross_profit',['retail_revenue','retail_cost'],lambda a,b:a-b)
  calc('hotel_revenue',['managed_revenue','leased_revenue'],lambda a,b:a+b)
  calc('hotel_gross_profit',['hotel_revenue','hotel_cost'],lambda a,b:a-b)
  calc('retail_gross_margin',['retail_gross_profit','retail_revenue'],lambda a,b:a/b*100,'%')
  calc('retail_revenue_ratio',['retail_revenue','revenue'],lambda a,b:a/b*100,'%')
  calc('managed_revenue_ratio',['managed_revenue','revenue'],lambda a,b:a/b*100,'%')
  calc('capex_ratio',['capex','revenue'],lambda a,b:a/b*100,'%')
  calc('fcf_margin',['fcf','revenue'],lambda a,b:a/b*100,'%')
  calc('adjusted_net_margin',['adjusted_profit','revenue'],lambda a,b:a/b*100,'%')
  calc('deducted_net_margin',['deducted_profit','revenue'],lambda a,b:a/b*100,'%')
  calc('leverage_ratio',['liabilities','assets'],lambda a,b:a/b*100,'%')
 for k,v in {'retail_gross_margin':'零售毛利率','retail_revenue_ratio':'零售收入占比','managed_revenue_ratio':'加盟管理收入占比','capex_ratio':'资本开支占收入','fcf_margin':'自由现金流率','adjusted_net_margin':'经调整净利率','deducted_net_margin':'扣非净利率','leverage_ratio':'资产负债率'}.items():
  metrics.setdefault(k,{'id':k,'name':v,'unit':'%','category':'财务','aggregation':'average'})
 # Cross-statement FCF uses unique consolidated cash flow inputs; source identity is not an accounting dimension.
 combos=collections.defaultdict(list)
 for r in rows:
  if r.get('researchStatus')=='verified':combos[tuple(r.get(k) for k in ['companyId','period','periodBasis','currency','scope','region','mode'])].append(r)
 for group in combos.values():
  get=lambda m:[r for r in group if r['metric']==m]
  oc,cap=get('operating_cf'),get('capex')
  if not get('fcf') and len(oc)==len(cap)==1:
   r=dict(oc[0]);r.update(id=r['id']+'-cross-fcf',metric='fcf',value=oc[0]['value']-cap[0]['value'],status='derived',inputs=[oc[0]['id'],cap[0]['id']],formula='operating_cf - capex',sourceIds=[oc[0]['sourceId'],cap[0]['sourceId']]);rows.append(r)
 stocks=[r for r in rows if r.get('researchStatus')=='verified' and r['metric']=='hotels' and r['periodBasis']=='期末']
 def previous_quarter(p):
  y,q=int(p[:4]),int(p[-1]);return str(y if q>1 else y-1)+'Q'+str(q-1 if q>1 else 4)
 for r in list(rows):
  if r.get('researchStatus')!='verified' or r['metric'] not in ['closed','opened'] or not re.fullmatch(r'20\d\dQ[1-4]',r['period']):continue
  start=previous_quarter(r['period']) if r['periodBasis']=='单季' else str(int(r['period'][:4])-1)+'Q4'
  opening=[s for s in stocks if s['period']==start and all(s.get(k)==r.get(k) for k in ['companyId','region','scope','mode'])]
  if len(opening)!=1 or opening[0]['value']<=0:continue
  m='exit_rate' if r['metric']=='closed' else 'opening_rate';derived=dict(r);derived.update(id=r['id']+'-rate',metric=m,value=r['value']/opening[0]['value']*100,unit='%',status='derived',formula=r['metric']+' / opening_hotels * 100',inputs=[r['id'],opening[0]['id']]);rows.append(derived)
 for k,v in {'exit_rate':'退出率（沿用关闭定义）','opening_rate':'开店率'}.items():metrics[k]={'id':k,'name':v,'unit':'%','category':'开店','aggregation':'average'}
 # Collapse identical same-definition observations while retaining all evidence IDs.
 canonical={};deduped=[]
 for r in rows:
  key=tuple(r.get(k) for k in ['companyId','metric','period','periodBasis','unit','currency','region','scope','mode','basis','researchStatus'])
  old=canonical.get(key)
  if old and old['value']==r['value']:
   old.setdefault('alternateEvidenceIds',[]).append(r['id']);continue
  if old:issues.append({'type':'source-conflict','ids':[old['id'],r['id']]})
  canonical[key]=r;deduped.append(r)
 rows=deduped
 # Rolling sums require four observed quarters, never ratios or stocks.
 quarter_groups=collections.defaultdict(dict)
 for r in rows:
  if r['researchStatus']=='verified' and r['periodBasis']=='单季' and metrics.get(r['metric'],{}).get('aggregation')=='flow':
   quarter_groups[tuple(r.get(k) for k in ['companyId','metric','unit','currency','scope','region','mode','basis'])][r['period']]=r
 for group in quarter_groups.values():
  for period,r in group.items():
   periods=[period]
   for i in range(3):periods.append(previous_quarter(periods[-1]))
   if not all(p in group for p in periods):continue
   points=[group[p] for p in periods];v=dict(r);v.update(id=r['id']+'-ttm',periodBasis='滚动12个月',frequency='TTM',value=sum(p['value'] for p in points),status='derived',formula='sum(four observed quarters)',inputs=[p['id'] for p in points]);rows.append(v)
 for r in list(rows):
  if r['researchStatus']!='verified' or r['metric']!='closed' or r['periodBasis'] not in ['滚动12个月','全年累计']:continue
  opening_period=str(int(r['period'][:4])-1)+(r['period'][4:] if r['periodBasis']=='滚动12个月' else 'Q4')
  opening=[s for s in stocks if s['period']==opening_period and all(s.get(k)==r.get(k) for k in ['companyId','region','scope','mode'])]
  if len(opening)!=1 or opening[0]['value']<=0:continue
  v=dict(r);v.update(id=r['id']+'-exit-rate',metric='exit_rate',value=r['value']/opening[0]['value']*100,unit='%',status='derived',formula='closed / opening_hotels * 100',inputs=[r['id'],opening[0]['id']]);rows.append(v)
 for r in stocks:
  if r['mode']!='全部':continue
  franchise=[s for s in stocks if s['mode']=='加盟' and all(s.get(k)==r.get(k) for k in ['companyId','period','scope','region'])]
  if len(franchise)!=1 or r['value']<=0:continue
  v=dict(r);v.update(id=r['id']+'-franchise-ratio',metric='franchise_ratio',value=franchise[0]['value']/r['value']*100,unit='%',status='derived',formula='franchise_hotels / total_hotels * 100',inputs=[franchise[0]['id'],r['id']]);rows.append(v)
 metrics['franchise_ratio']={'id':'franchise_ratio','name':'加盟酒店占比','unit':'%','category':'开店','aggregation':'average'}
 consolidated=collections.defaultdict(list)
 for r in rows:
  if r['researchStatus']=='verified' and r['scope']=='全部' and r['mode']=='全部' and r['region']=='集团整体':consolidated[(r['companyId'],r['period'],r['periodBasis'],r['currency'])].append(r)
 ratio_specs={'gross_margin':('gross_profit','revenue',100),'net_margin':('parent_profit','revenue',100),'sales_ratio':('sales_expense','revenue',100),'admin_ratio':('admin_expense','revenue',100),'ebitda_margin':('ebitda','revenue',100),'adjusted_net_margin':('adjusted_profit','revenue',100),'deducted_net_margin':('deducted_profit','revenue',100),'capex_ratio':('capex','revenue',100),'fcf_margin':('fcf','revenue',100),'ocf_to_profit':('operating_cf','net_profit',1)}
 ratio_specs.update(rd_ratio=('rd_expense','revenue',100),finance_ratio=('finance_expense','revenue',100))
 for k,v in {'rd_ratio':'研发费用率','finance_ratio':'财务费用率'}.items():metrics[k]={'id':k,'name':v,'unit':'%','category':'财务','aggregation':'average'}
 for group in consolidated.values():
  by=collections.defaultdict(list)
  for r in group:by[r['metric']].append(r)
  for metric,(a,b,multiplier) in ratio_specs.items():
   if metric in by or len(by[a])!=1 or len(by[b])!=1 or by[b][0]['value']==0:continue
   x,y=by[a][0],by[b][0];v=dict(x);v.update(id=x['id']+'-cross-'+metric,metric=metric,value=x['value']/y['value']*multiplier,unit='%' if multiplier==100 else '倍',status='derived',formula=a+' / '+b+(' * 100' if multiplier==100 else ''),inputs=[x['id'],y['id']]);rows.append(v)
  if not group or group[0]['periodBasis']!='滚动12个月':continue
  for metric,num,stock in [('roe_ttm','parent_profit','parent_equity'),('roa_ttm','net_profit','assets')]:
   ref=group[0];p=ref['period'];prev=str(int(p[:4])-1)+p[4:];ss=[s for s in rows if s['researchStatus']=='verified' and s['companyId']==ref['companyId'] and s['metric']==stock and s['period'] in [p,prev] and s['periodBasis']=='期末' and s['scope']=='全部' and s['region']=='集团整体' and s['mode']=='全部']
   if len(by[num])!=1 or len(ss)!=2 or len(set(s['period'] for s in ss))!=2 or sum(s['value'] for s in ss)<=0:continue
   v=dict(by[num][0]);v.update(id=v['id']+'-'+metric,metric=metric,value=v['value']/(sum(s['value'] for s in ss)/2)*100,unit='%',status='derived',formula=num+' TTM / mean(current and prior-year '+stock+') * 100',inputs=[v['id']]+[s['id'] for s in ss]);rows.append(v)
 for k,v in {'roe_ttm':'ROE（TTM/期初期末平均）','roa_ttm':'ROA（TTM/期初期末平均）','ocf_to_profit':'经营现金流/净利润'}.items():metrics[k]={'id':k,'name':v,'unit':'倍' if k=='ocf_to_profit' else '%','category':'财务','aggregation':'average'}
 coverage=[]
 for c in catalog['companies']:
  rs=[r for r in rows if r['companyId']==c['id']];valid=[r for r in rs if r['researchStatus']=='verified']
  coverage.append({'companyId':c['id'],'records':len(rs),'verified':len(valid),'periods':sorted(set(r['period'] for r in valid)),'pending':sum(r['researchStatus']=='pending' for r in rs)})
 # Internal forecasts are counted but deliberately never republished.
 write('data/companies/research/workspace.json',{'version':1,'companies':catalog['companies'],'metrics':list(metrics.values()),'observations':rows,'coverage':coverage,'issues':issues,'excludedForecastCount':len(forecasts)})
 # Compact per-company shards keep default page requests small; transcriptions load only on request.
 index={'version':2,'companies':catalog['companies'],'metrics':list(metrics.values()),'coverage':coverage,'parts':{}}
 for c in catalog['companies']:
  index['parts'][c['id']]={}
  for status in ['verified','transcribed']:
   selected=[r for r in rows if r['companyId']==c['id'] and r['researchStatus']==status]
   if status=='transcribed':
    index['parts'][c['id']][status]=sorted(set(r['datasetPath'] for r in selected));continue
   path='data/companies/research/'+c['id']+'-'+status+'.json'
   (ROOT/path).write_text(json.dumps({'observations':selected},ensure_ascii=False,separators=(',',':')),encoding='utf8')
   index['parts'][c['id']][status]=path
 write('data/companies/research/index.json',index)
 print(json.dumps({'coverage':coverage,'issues':len(issues),'excludedForecastCount':len(forecasts)},ensure_ascii=False))
if __name__=='__main__':build()

