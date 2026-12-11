"""Read-only receipts for a deliberate full-history run. Never scheduled with the morning refresh."""
import argparse, hashlib, json, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".cache" / "backfill-public"
FRED = {
    "us-cpi": ("CPIAUCNS", "美国劳工统计局 BLS"),
    "us-core-cpi": ("CPILFENS", "美国劳工统计局 BLS"),
    "us-unemployment": ("UNRATE", "美国劳工统计局 BLS"),
    "us-payroll": ("PAYEMS", "美国劳工统计局 BLS"),
    "us-earnings": ("CES0500000003", "美国劳工统计局 BLS"),
    "us-treasury10": ("DGS10", "美联储 H.15"),
    "us-housing-starts": ("HOUST", "美国人口普查局与住房和城市发展部"),
    "us-gdp-quarter": ("A191RL1Q225SBEA", "美国经济分析局 BEA"),
    "us-industrial-production": ("INDPRO", "美联储 G.17"),
    "us-personal-income": ("PI", "美国经济分析局 BEA"),
    "us-trade-balance": ("BOPGSTB", "美国人口普查局与经济分析局"),
    "us-fed-rate": ("FEDFUNDS", "美联储 H.15"),
    "us-durable-orders": ("DGORDER", "美国人口普查局"),
    "us-building-permits": ("PERMIT", "美国人口普查局与住房和城市发展部"),
    "us-m2": ("M2SL", "美联储 H.6"),
    "us-dollar-index": ("DTWEXBGS", "美联储 H.10"),
}


def inputs(name):
    return json.loads((ROOT / "data/macro" / (name + ".json")).read_bytes())


def receipt(name, url, raw):
    CACHE.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256(raw).hexdigest()
    (CACHE / (digest + ".raw")).write_bytes(raw)
    (CACHE / (name + ".json")).write_text(json.dumps({
        "url": url, "sha256": digest, "checkedAt": datetime.now(timezone.utc).isoformat(timespec="seconds")
    }), encoding="utf-8")


def read_cache(name):
    manifest = json.loads((CACHE / (name + ".json")).read_bytes())
    raw = (CACHE / (manifest["sha256"] + ".raw")).read_bytes()
    if hashlib.sha256(raw).hexdigest() != manifest["sha256"]:
        raise ValueError("receipt hash mismatch")
    return manifest, raw


def public_urls():
    codes = sorted({s["code"] for s in inputs("catalog")["series"] if s["adapter"] == "worldbank"})
    for code in codes:
        yield "wdi-" + code, "https://api.worldbank.org/v2/country/CHN;USA/indicator/" + code + "?format=json&per_page=500&source=2"
    yield "us-debt", ("https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/"
                      "debt_to_penny?fields=record_date,tot_pub_debt_out_amt&sort=record_date&page[size]=10000")
    for code, _ in FRED.values():
        yield "fred-" + code, "https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + code


def fetch_public(entry):
    key, url = entry
    try:
        request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; MacroHistory/1.0)"})
        with urllib.request.urlopen(request, timeout=35) as response:
            if not response.geturl().startswith("https://"):
                raise ValueError("HTTPS required")
            raw = response.read()
        if key.startswith("fred-"):
            if not raw.startswith(("observation_date," + key[5:]).encode()):
                raise ValueError("unexpected format")
        else:
            json.loads(raw)
        receipt(key, url, raw)
        print(key, "ok", len(raw), flush=True)
    except Exception as exc:
        print(key, type(exc).__name__, getattr(exc, "code", ""), flush=True)


def choice_queries():
    import macro_auto as ma
    registry = inputs("choice-registry")
    if not registry.get("publicRedistributionApproved"):
        raise ValueError("Review registry before retrieval")
    grouped = {}
    for spec in registry["series"]:
        if spec.get("adapter") == "treasury-public" or spec["frequency"] == "daily":
            continue
        query = ma.choice_query(spec, "1949-01-01", "2020-12-31")
        grouped.setdefault(query, []).append(spec)
    return grouped


def followups():
    """Older windows and exact names/codes omitted from the first provider response."""
    index = {s["id"]: s for s in inputs("choice-registry")["series"]}
    for key in ["us-pce","us-industrial-production","us-fed-rate","us-personal-income"]:
        row = index[key]
        yield "early-" + key, row["originalName"] + "，来源" + row["publisher"] + "，月度，1900-01-01至1977-12-31区间，保留原始名称、精度和来源链接。", row, "1900-01-01", "1977-12-31"
    for key, name in {
        "cn-industrial-growth": "中国工业增加值当月同比增速，规模以上工业增加值月度实际数据，排除预测值。",
        "cn-unemployment": "城镇调查失业率:全国(%)，国家统计局发布的全国城镇调查失业率。",
        "cn-usdcny": "中国外汇交易中心 平均汇率:美元兑人民币，时间序列的月度平均汇率。",
        "cn-property-sales": "商品房销售面积:当月值(平方米)，只取全国当月销售面积，不要累计值或年度数据。",
        "consumer-retail-amount": "中国:社会消费品零售总额(元)与中国:社会消费品零售总额:同比(%)，同时返回月度当月金额和月度同比两行。",
        "consumer-core-cpi": "中国:CPI:不包括食品和能源:同比(%)，国家统计局发布的核心 CPI 当月同比增速，不要非食品CPI。",
        "consumer-category-6": "中国:限额以上企业(单位)商品零售类值:日用品类(元)，全国限额以上日用品类商品零售额当月值。",
        "consumer-spending-urban": "中国:居民人均消费支出:城镇居民:累计值(元)，全国城镇居民人均消费支出季度累计数。",
    }.items():
        s=index[key]
        start="2013-01-01" if key=="consumer-spending-urban" else "1970-01-01"
        code="优先按代码"+s["code"]+"查询。" if s.get("code") else ""
        freq="季度" if s["frequency"]=="quarterly" else "月度"
        yield "exact-"+key,name+code+s["publisher"]+"，"+freq+"，"+start+"至2018-12-31，保留原始名称、精度、代码和来源链接。",s,start,"2018-12-31"
    for key in ("cn-unemployment", "cn-industrial-growth", "cn-usdcny", "cn-property-sales",
                "consumer-core-cpi", "consumer-category-6", "consumer-service"):
        s = index[key]
        start, end = ("2018-01-01", "2024-12-31") if key == "consumer-service" else ("1978-01-01", "2020-12-31")
        query = (s["originalName"] + "，" + start + "至" + end + "，月度，" + s["publisher"] +
                 "。仅查询这个完整名称对应的已公布历史值，排除预测和年度数据，保留原始名称和单位。")
        yield "literal-" + key, query, s, start, end


def query_choice(only, reuse, retry=False):
    import macro_auto as ma
    pacer = ma.RequestPacer()
    client = None
    entries = list(choice_queries().items())
    for key, query, specs, start, end in (
        [(k,q,[s],a,b) for k,q,s,a,b in followups()] if retry else
        [("choice-"+specs[0]["id"], query, specs, "1949-01-01", "2020-12-31") for query,specs in entries]
    ):
        if only and not any(s["id"] in only for s in specs):
            continue
        if reuse and (CACHE / (key + ".json")).exists():
            continue
        if client is None:
            token = ma.choice_key()
            if not token:
                raise RuntimeError("Choice unavailable")
            client = ma.Client(token)
            client.initialize()
        try:
            for attempt in range(4):
                if attempt:
                    time.sleep(20 * attempt)
                pacer.wait()
                result = client.rpc("tools/call", {"name":"mx_macro_data","arguments":{"query":query}})
                try:
                    ma.body_of(result)
                    break
                except ma.RateLimitError:
                    if attempt == 3:
                        raise
            receipt(key, query, json.dumps(result,ensure_ascii=False).encode("utf-8"))
            rows = ma.normalize(result, {**specs[0], "start": start}, end)["observations"]
            print(key, len(rows), rows[0]["period"], rows[-1]["period"], flush=True)
        except Exception as exc:
            print(key, ma.failure_info(exc)["errorCode"], flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("provider", choices=["public", "choice", "followups"])
    parser.add_argument("--only", nargs="+")
    parser.add_argument("--reuse", action="store_true", help="Skip already saved receipts in this batch")
    args = parser.parse_args()
    if args.provider in ("choice","followups"):
        sys.path.insert(0, str(ROOT / "update"))
        query_choice(args.only, args.reuse, args.provider == "followups")
    else:
        items = [(k,u) for k,u in public_urls() if (not args.only or k in args.only) and
                 (not args.reuse or not (CACHE / (k + ".json")).exists())]
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(fetch_public, items))


if __name__ == "__main__":
    main()
