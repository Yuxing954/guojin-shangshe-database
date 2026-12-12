"""Incremental import of normalized public disclosure observations.
Usage: python scripts/update_hotel_research.py --input new-disclosure.json
Conflicting IDs are rejected; corrections need a distinct versioned ID.
"""
import argparse,json,pathlib,subprocess,sys
from build_hotel_research import read_inputs
root=pathlib.Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser();p.add_argument('--input',required=True);args=p.parse_args()
incoming=json.loads(pathlib.Path(args.input).read_text(encoding='utf-8-sig'))['observations']
target=root/'data/companies/research/verified-inputs.json';current=json.loads(target.read_text(encoding='utf8'));index={r['id']:r for r in read_inputs()};added=0
for row in incoming:
 for field in ['id','companyId','metric','period','periodBasis','value','unit','currency','scope','region','mode','basis','status']:
  if field not in row:raise ValueError('Missing '+field)
 if row['status']=='forecast':raise ValueError('Forecasts require a separate private/authorized dataset')
 if not (row.get('reportUrl','').startswith('https://') or row.get('sourceId')):raise ValueError('Public source required')
 if row['id'] in index:
  if index[row['id']]!=row:raise ValueError('Conflicting ID '+row['id'])
  continue
 index[row['id']]=row;added+=1
if added:
 originals={target:target.read_bytes(),**{root/p:(root/p).read_bytes() for p in current.get('parts',[])}}
 parts=[]
 for company in sorted(set(r['companyId'] for r in index.values())):
  path='data/companies/research/inputs/'+company+'.json';part=root/path;part.parent.mkdir(exist_ok=True);parts.append(path)
  if part not in originals:originals[part]=part.read_bytes() if part.exists() else None
  tmp=part.with_suffix('.tmp');tmp.write_text(json.dumps({'observations':[r for r in index.values() if r['companyId']==company]},ensure_ascii=False,separators=(',',':')),encoding='utf8');tmp.replace(part)
 tmp=target.with_suffix('.tmp');tmp.write_text(json.dumps({'parts':parts},indent=2),encoding='utf8');tmp.replace(target)
 try:
  subprocess.run([sys.executable,str(root/'scripts/build_hotel_research.py')],check=True)
  subprocess.run([sys.executable,str(root/'scripts/check_hotel_research.py')],check=True)
 except Exception:
  for path,original in originals.items():
   if original is None:path.unlink(missing_ok=True)
   else:path.write_bytes(original)
  subprocess.run([sys.executable,str(root/'scripts/build_hotel_research.py')],check=True)
  subprocess.run([sys.executable,str(root/'scripts/check_hotel_research.py')],check=True)
  raise
print(json.dumps({'added':added,'unchanged':len(incoming)-added}))
