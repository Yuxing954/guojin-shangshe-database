"""World Bank WDI. All origin countries, separate from Chinese outbound visitors."""
import json, hashlib, math, time, urllib.request
from datetime import datetime, timezone, timedelta
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]/'data/history'
AREAS=dict(zip("CHN HKG MAC JPN KOR VNM THA SGP MYS USA GBR FRA DEU ITA ESP AUS IDN IND CAN CHE".split(),
               "中国 中国香港 中国澳门 日本 韩国 越南 泰国 新加坡 马来西亚 美国 英国 法国 德国 意大利 西班牙 澳大利亚 印度尼西亚 印度 加拿大 瑞士".split()))
METRICS={"ST.INT.ARVL":("国际旅游入境人次","人次"),"ST.INT.DPRT":("国际旅游出境人次","人次"),
         "ST.INT.RCPT.CD":("国际旅游收入","当年美元"),"ST.INT.XPND.CD":("国际旅游支出","当年美元")}
def collect(code):
    url="https://api.worldbank.org/v2/country/"+';'.join(AREAS)+"/indicator/"+code+"?source=2&format=json&per_page=20000"
    for attempt in range(2):
        try:
            with urllib.request.urlopen(url,timeout=55) as resp: raw=resp.read()
            meta,records=json.loads(raw)
            if meta['pages']!=1 or int(meta['total'])!=len(records):raise ValueError("Incomplete result")
            break
        except Exception:
            if attempt:raise
            time.sleep(2)
    out={}
    for r in records:
        iso=r['countryiso3code'];value=r['value'];year=r['date']
        if value is None:continue
        if iso not in AREAS or r['indicator']['id']!=code or not math.isfinite(value) or value<0 or not year.isdigit():raise ValueError(r)
        key=(iso,year)
        if key in out:raise ValueError(key)
        out[key]=value
    if not out:raise ValueError(code)
    return code,url,meta['lastupdated'],hashlib.sha256(raw).hexdigest(),out
def main():
    ROOT.mkdir(exist_ok=True)
    path=ROOT/'tourism-wdi.json'
    existing=json.loads(path.read_bytes()) if path.exists() else {'series':[]}
    prev={s['id']:s for s in existing['series']}
    result=[];now=datetime.now(timezone(timedelta(hours=8))).isoformat(timespec='seconds')
    with ThreadPoolExecutor(3) as pool:
        for code,url,release,sha,values in pool.map(collect,METRICS):
            for iso,area in AREAS.items():
                rows=sorted([[y,v] for (c,y),v in values.items() if c==iso])
                sid=iso+'-'+code
                if not rows:continue
                if sid in prev:
                    points=dict(rows)
                    if any(points.get(y)!=v for y,v in prev[sid]['observations']):raise ValueError('Revision or removal, review before writing: '+sid)
                    if prev[sid]['observations']==rows:result.append(prev[sid]);continue
                result.append(dict(id=sid,area=area,name=METRICS[code][0],unit=METRICS[code][1],code=code,iso=iso,sourceUrl=url,release=release,sha256=sha,checkedAt=now,observations=rows))
            print(code,len(values),min(y for _,y in values),max(y for _,y in values),flush=True)
    if set(prev)-{s['id'] for s in result}:raise ValueError('Missing series')
    doc={'provider':'世界银行 WDI · 联合国旅游组织','scope':'按报告经济体统计全部国际客源，非单一来源地客流。金额为当年美元。','series':result}
    text=json.dumps(doc,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n'
    path.with_suffix('.tmp').write_text(text,encoding='utf-8')
    path.with_suffix('.tmp').replace(path)
if __name__=='__main__':main()
