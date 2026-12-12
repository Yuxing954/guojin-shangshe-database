"""Merge authorized weekly Datayes observations, then recheck all overlapping monthly totals."""
import argparse,csv,json,math
from datetime import date,timedelta
from collections import defaultdict
from pathlib import Path
from statistics import mean
ROOT=Path(__file__).resolve().parents[1]/'data/recruitment'

def merge(old,updates):
    ids=old['indicatorIds']; daily=defaultdict(dict)
    start=old['weekly']
    for r in start+updates['weekly']:
        day=date.fromisoformat(r['date']); k=r['indicator_id'];v=r['value']
        if k not in ids.values() or day.weekday()!=6 or not math.isfinite(v) or v<0 or day>date.fromisoformat(updates['accessed'][:10]):
            raise ValueError(f'Invalid observation {day} {k}')
        if k in daily[day] and v!=daily[day][k]['value']:raise ValueError(f'Revision requires review {day} {k}')
        daily[day].setdefault(k,r)
    days=sorted(daily)
    required={ids['posts'],ids['salary']}
    if not days or len(days)!=(days[-1]-days[0]).days//7+1 or any(not required.issubset(daily[d]) for d in days):
        raise ValueError('Missing week or metric')
    # Other weekly indicators have shorter histories and are never summed into a month.
    for k in set(ids.values())-required:
        first=next((d for d in days if k in daily[d]),None)
        if first is None or any(k not in daily[d] for d in days if d>=first):
            raise ValueError('Missing week or metric '+k)
    by_month=defaultdict(list)
    for d in days:by_month[d.isoformat()[:7]].append(d)
    totals={}
    for m,ds in by_month.items():
        if m>=updates['accessed'][:7] or ds[0].day>7 or (ds[-1]+timedelta(days=7)).month==ds[-1].month:continue
        totals[m]=dict(posts=sum(daily[d][ids['posts']]['value'] for d in ds),
                       salary=mean(daily[d][ids['salary']]['value'] for d in ds),weeks=len(ds))
    rows=[]
    for m,t in totals.items():
        prev=totals.get(str(int(m[:4])-1)+m[4:],{})
        row=dict(month=m,**t,prior_weeks=prev.get('weeks'))
        for key in ('posts','salary'):
            base=prev.get(key);row[key+'_prior']=base
            row[key+'_yoy']=(t[key]/base-1)*100 if base else None
        rows.append(row)
    # Keep original unrounded values for every previously published period.
    lookup={r['month']:r for r in old['rows']}
    if set(lookup)-set(totals):raise ValueError('Lost historical period')
    for i,row in enumerate(rows):
        before=lookup.get(row['month'])
        if before:
            for k,v in before.items():
                if k!='month' and v is not None and not math.isclose(v,row[k],abs_tol=1e-8):raise ValueError((row['month'],k))
            rows[i]={**row,**{k:v for k,v in before.items() if v is not None}}
    weekly=[daily[d][k] for k in ids.values() for d in reversed(days) if k in daily[d]]
    if len(weekly)==len(start) and rows==old['rows']:return old
    return {**old,'updatedAt':updates['accessed'],'rows':rows,'weekly':weekly,
            'notes':['全国周度数据按周截至日归属自然月。只汇总周次齐全的已结束月份，缺少上年同期时不显示同比。',*old['notes'][1:],
                     f'帖数与薪资各{len(days)}期，周度原值及来源更新时间见 weekly。'],
            'changes':old.get('changes',[])+[dict(at=updates['accessed'],added=len(weekly)-len(start),revised=0,monthsAdded=len(rows)-len(lookup),first=str(days[0]),last=str(days[-1]))]}
def main():
    parser=argparse.ArgumentParser();parser.add_argument('input',type=Path);args=parser.parse_args()
    f=ROOT/'observations.json';old=json.loads(f.read_bytes());updates=json.loads(args.input.read_bytes())
    result=merge(old,updates)
    if result==old:print('No change');return
    csvpath=ROOT/'monthly.csv'
    with csvpath.open(encoding='utf-8-sig') as stream:header=next(csv.reader(stream))
    with csvpath.with_suffix('.tmp').open('w',encoding='utf-8-sig',newline='') as w:
        writer=csv.writer(w);writer.writerow(header)
        for row in result['rows']:
            writer.writerow([round(row[k],4) if type(row[k]) is float else row[k] for k in
                ('month','posts','posts_yoy','salary','salary_yoy','weeks','prior_weeks','posts_prior','salary_prior')])
    f.with_suffix('.tmp').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n',encoding='utf8')
    f.with_suffix('.tmp').replace(f);csvpath.with_suffix('.tmp').replace(csvpath)
    print(result['changes'][-1],len(result['rows']),result['rows'][-1])
if __name__=='__main__':main()
