"""Read-only validation; output all gaps without substituting prior periods."""
import pathlib,json,collections,math,re,csv
ROOT=pathlib.Path(__file__).resolve().parents[1]
d=json.loads((ROOT/'data/companies/research/workspace.json').read_text(encoding='utf8'));rs=d['observations'];errors=[];warnings=[]
errors.extend(d.get('issues',[]))
ids=collections.Counter(r['id'] for r in rs)
for k,n in ids.items():
 if n>1:errors.append({'check':'duplicate_id','id':k,'count':n})
for r in rs:
 if r.get('status')=='forecast':errors.append({'check':'forecast_in_actual','id':r['id']})
 if r.get('value') is not None and not math.isfinite(r['value']):errors.append({'check':'nonfinite','id':r['id']})
 if r.get('researchStatus')=='verified' and not (r.get('sourceId') or r.get('reportUrl')):errors.append({'check':'source_missing','id':r['id']})
 if r.get('periodBasis')=='期末' and r.get('formula') and ' - ' in r['formula']:errors.append({'check':'balance_differenced','id':r['id']})
 if not re.fullmatch(r'20\d\d(?:Q[1-4]|FY|H[12])',r['period']):warnings.append({'check':'period_format','id':r['id'],'period':r['period']})
 if r['researchStatus']=='verified' and r['metric'] in ['hotels','rooms','opened','closed','pipeline','net_opened'] and r['unit'] not in ['家','间']:errors.append({'check':'quantity_unit','id':r['id']})
g=collections.defaultdict(dict)
for r in rs:
 if r['researchStatus']!='verified':continue
 k=tuple(r.get(x) for x in ['companyId','period','periodBasis','currency','scope','region','mode','basis']);g[k][r['metric']]=r
for k,v in g.items():
 if all(m in v for m in ['revenue','cost','gross_profit']):
  delta=v['revenue']['value']-v['cost']['value']-v['gross_profit']['value']
  if abs(delta)>.01:errors.append({'check':'gross_profit','key':k,'delta':delta})
 if all(m in v for m in ['net_profit','parent_profit','minority_profit']):
  delta=v['net_profit']['value']-v['parent_profit']['value']-v['minority_profit']['value']
  if abs(delta)>.02:warnings.append({'check':'minority_reconciliation','key':k,'delta':delta})
 if all(m in v for m in ['assets','liabilities','total_equity']):
  delta=v['assets']['value']-v['liabilities']['value']-v['total_equity']['value']
  if abs(delta)>.02:errors.append({'check':'balance_sheet','key':k,'delta':delta})
 if all(m in v for m in ['opened','closed','net_opened']):
  delta=v['opened']['value']-v['closed']['value']-v.get('to_pipeline',{'value':0})['value']-v['net_opened']['value']
  if abs(delta)>.001:warnings.append({'check':'net_opening_scope_adjustment','key':k,'unallocated':delta,'note':'需核对转筹建、品牌/模式变更与合并范围，不回填退出数量'})
core=['revenue','cost','parent_profit','deducted_profit','adjusted_profit','gross_margin','net_margin','sales_expense','admin_expense','rd_expense','finance_expense','depreciation_amortization','impairment_loss','credit_loss','investment_income','fair_value_gain','operating_profit','pretax_profit','income_tax','minority_profit','ebitda','adjusted_ebitda','eps','assets','liabilities','parent_equity','monetary_funds','cash_equivalents','receivables','inventories','fixed_assets','construction_in_progress','right_of_use_assets','goodwill','short_debt','long_debt','lease_liabilities','operating_cf','investing_cf','financing_cf','capex','fcf','dividends','buybacks','hotels','rooms','opened','closed','net_opened','pipeline','exit_rate']
core += ['net_debt','lease_cash','roe_ttm','roa_ttm','ocf_to_profit','dividend_payout','sales_ratio','admin_ratio','rd_ratio','finance_ratio','managed_revenue','leased_revenue','retail_revenue','system_turnover','member_count','direct_channel_ratio','crs_ratio','new_signings','signed_hotels','franchise_ratio','midupscale_ratio','rental_cost','personnel_cost','renovation_capex']
coverage=[]
for c in d['companies']:
 for metric in core:
  relevant=[r for r in rs if r['companyId']==c['id'] and r['metric']==metric and r['researchStatus']=='verified' and r['scope']=='全部' and r['mode']=='全部' and r['region'] in (['HWC'] if c['id']=='hworld' and metric in ['hotels','rooms','opened','closed','net_opened','pipeline','exit_rate'] else ['集团整体','全部'])]
  points=[r for r in relevant if r['periodBasis'] in (['滚动12个月'] if metric in ['roe_ttm','roa_ttm'] else ['单季','期末'])]
  periods=sorted(set(r['period'] for r in points));expected=['2023Q4']+[str(y)+'Q'+str(q) for y in [2024,2025] for q in [1,2,3,4]]+['2026Q1','2026Q2','2026Q3'];annual=sorted(set(r['period'] if r['periodBasis']=='全年累计' else r['period'][:4]+'FY' for r in relevant if r['periodBasis']=='全年累计' or (r['periodBasis']=='期末' and r['period'].endswith('Q4'))))
  coverage.append({'company':c['name'],'metric':metric,'count':len(points),'periods':periods,'latest':periods[-1] if periods else None,'missing26Q3':'2026Q3' not in periods,'missing12Quarters':[p for p in expected if p not in periods],'missing5Years':[str(y)+'FY' for y in range(2021,2026) if str(y)+'FY' not in annual]})
result={'errors':errors,'warnings':warnings,'coverage':coverage,'records':len(rs),'verified':sum(r['researchStatus']=='verified' for r in rs),'note':'程序检查不等于所有原公告逐项核验，未披露及未补齐字段保留缺口。'}
(ROOT/'data/companies/research/quality.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
with (ROOT/'data/companies/research/coverage.csv').open('w',encoding='utf-8-sig',newline='') as f:
 writer=csv.DictWriter(f,fieldnames=['company','metric','count','latest','missing12Quarters','missing5Years']);writer.writeheader();writer.writerows({k:','.join(r[k]) if isinstance(r[k],list) else r[k] for k in writer.fieldnames} for r in coverage)
print(json.dumps({'errors':len(errors),'warnings':len(warnings),'records':len(rs),'verified':result['verified']},ensure_ascii=False))
raise SystemExit(bool(errors))
