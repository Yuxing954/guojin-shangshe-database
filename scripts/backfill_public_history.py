"""Build traceable history shards from checked receipts. Never replace active observations.

Run scripts/backfill_public_fetch.py public, then choice and followups (only in
the approved environment). Rebuild here offline. Only derived shards and this
index belong in source control. Never publish .cache, raw MCP or credentials.
"""
import argparse
import csv
import hashlib
import io
import json
import math
import re
import sys
from datetime import date
from pathlib import Path

import backfill_public_fetch as fetch

ROOT = fetch.ROOT
sys.path.insert(0, str(ROOT / "update"))
import macro_auto as ma

PARALLEL = {
    "us-industrial-production": ("指数（2017=100）", "季调，2017=100"),
    "us-fed-rate": ("%", "月平均有效利率，未季调，保留 FRED 两位小数"),
    "us-personal-income": ("十亿美元", "个人收入，季调折年率"),
    "us-trade-balance": ("百万美元", "季调，货物与服务贸易差额"),
}
NOTES = {
    "cn-ppi": "早期月份不完整，保留源表原有空档。",
    "cn-lpr": "2019年8月报价机制调整，改革前后应分段比较。",
    "cn-retail": "按源表当月口径，1—2月合并发布期间不拆月。",
    "consumer-retail-amount": "按源表当月口径，1—2月合并发布期间不拆月。",
    "consumer-category-0": "1月和2月均有独立记录时按当月，只有2月记录时按1—2月合计。",
    "consumer-income-urban": "2013年起实行城乡一体化住户调查，改革前后应分段比较。",
    "consumer-income-rural": "2013年起实行城乡一体化住户调查，改革前后应分段比较。",
    "us-dollar-index": "名义广义美元指数，2006年1月=100。",
}
ALIASES = {"cn-cpi": "consumer-cpi", "cn-retail": "consumer-retail"}
PERIOD = {"annual": r"\d{4}", "quarterly": r"\d{4}-Q[1-4]",
          "monthly": r"\d{4}-(?:0[1-9]|1[0-2])", "daily": r"\d{4}-\d{2}-\d{2}"}


def compact(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n"


def checked(rows, frequency, cutoff):
    result = {}
    for row in rows:
        period, value = row[:2]
        if not re.fullmatch(PERIOD[frequency], period) or period in result:
            raise ValueError(f"Bad or duplicate period: {period}")
        if frequency == "daily":
            date.fromisoformat(period)
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            raise ValueError(f"Invalid value: {period}")
        last = period if frequency == "daily" else period + "-12-31" if frequency == "annual" else ma.end_of(period, frequency)
        if last <= cutoff:
            result[period] = row
    return dict(sorted(result.items()))


def get_choice_receipts():
    windows = {"choice-" + specs[0]["id"]: ("1949-01-01", "2020-12-31")
               for specs in fetch.choice_queries().values()}
    windows.update({k: (a, b) for k, _, _, a, b in fetch.followups()})
    found = []
    for key, (start, end) in windows.items():
        if not (fetch.CACHE / (key + ".json")).exists():
            continue
        meta, raw = fetch.read_cache(key)
        response = json.loads(raw)
        try:
            tables = ma.body_of(response)["data"]
        except (KeyError, ValueError, RuntimeError):
            continue
        found.append((meta, response, tables, start, end))
    return found


def choice_rows(spec, receipts):
    """Require the same full row name, publisher, code and frequency as the live updater."""
    candidates = []
    for meta, response, tables, start, end in receipts:
        raw = {}
        for table in tables:
            periods = table["columns"][2:]
            if not periods or not all(ma.valid_period(p, spec["frequency"]) for p in periods):
                continue
            for row in table["items"]:
                if row[:2] == [spec["originalName"], spec["publisher"]]:
                    raw.update(zip(periods, row[2:]))
        if not raw:
            continue
        try:
            result = ma.normalize(response, {**spec, "start": start}, end)
        except (ValueError, KeyError, IndexError):
            continue
        periods = {r["period"] for r in result["observations"]}
        rows = []
        for r in result["observations"]:
            p = r["period"]
            row = [p, r["value"], raw[p]]
            if r.get("basis") == "jan_feb" and p[:4] + "-01" not in periods:
                row.append("jan_feb")
            rows.append(row)
        candidates.append((meta, result, rows))
    return sorted(candidates, key=lambda x: (x[2][0][0], -len(x[2])))


class Builder:
    def __init__(self):
        self.specs = {s["id"]: s for s in fetch.inputs("catalog")["series"]}
        self.active = {**fetch.inputs("snapshot")["series"], **fetch.inputs("automatic-series")["series"]}
        registry = fetch.inputs("choice-registry")
        if not registry["publicRedistributionApproved"]:
            raise ValueError("Choice public distribution is not approved")
        self.registry = {s["id"]: s for s in registry["series"]}
        self.files = {}
        self.latest = {}
        self.index = {"version": 1, "series": [], "gaps": [],
                      "columns": ["period", "value", "rawValue", "basis"],
                      "policy": "只补早期实际值。原库优先。独立序列不跨来源拼接。未提供逐期发布日期时为 null。"}

    def skip(self, key, reason):
        self.index["gaps"].append({"id": key, "reason": reason})

    def add(self, key, spec, meta, rows, source, parallel=False):
        current = [] if parallel else self.active.get(key, {}).get("observations", [])
        existing = {r["period"]: r["value"] for r in current}
        values = checked(rows, spec["frequency"], meta["checkedAt"][:10])
        shared = sorted(existing.keys() & values.keys())
        revisions = [[p, existing[p], values[p][1]] for p in shared if existing[p] != values[p][1]]
        if existing and not shared:
            raise ValueError(f"No verifiable overlap: {key}")
        if shared and revisions and revisions[0][0] == shared[0]:
            raise ValueError(f"Series boundary conflict: {key}")
        start = min(existing, default=None)
        older = [r for p, r in values.items() if not start or p < start]
        if not older:
            self.skip(key, "原库已覆盖该来源的最早有效期" if values else "来源无有效记录")
            return
        item = {
            "id": key, "country": spec.get("country", "CN"), "name": spec.get("name") or spec["originalName"],
            "unit": spec["unit"], "frequency": spec["frequency"], "kind": spec["kind"],
            "adjustment": spec.get("adjustment") or spec.get("originalName"), "note": NOTES.get(key),
            "mode": "separate" if parallel else ("extend" if existing else "new"),
            "start": older[0][0], "end": older[-1][0], "count": len(older), "currentStart": start,
            "currentEnd": max(existing, default=None), "currentCount": len(existing),
            "overlapCount": len(shared), "revisionCount": len(revisions),
            "path": f"data/history/public-{key}.json",
            "checkedAt": meta["checkedAt"], "receiptSha256": meta["sha256"], "releaseDate": None,
            **source,
        }
        if not parallel and key in self.active:
            for field in ("registryId", "identitySha256", "mappingSha256"):
                if self.active[key].get(field):
                    item[field] = self.active[key][field]
        item = {k: v for k, v in item.items() if v is not None or k in ("releaseDate", "currentStart", "currentEnd")}
        if existing and (key in fetch.FRED or key == "us-debt"):
            # Use a consistent current vintage for month-on-month comparisons, retaining both inputs.
            end = max(existing)
            recent = sorted(existing)[-2:]
            tail = []
            for p, row in values.items():
                revision = (key in ("us-payroll", "us-earnings", "us-housing-starts") and
                            p in recent and existing[p] != row[1])
                if p > end or revision:
                    tail.append(dict(period=p, value=row[1], releaseDate=None, sourceUrl=source["sourceUrl"],
                                     **({"previousValue": existing[p]} if revision else {}),
                                     **({"rawValue": row[2]} if len(row) > 2 else {})))
            if tail and tail[-1]["period"] > end:
                self.add_tail(item, tail)
        self.index["series"].append(item)
        self.files[item["path"]] = compact({**item, "columns": self.index["columns"], "observations": older,
                                          "overlapRevisionColumns": ["period", "currentValue", "sourceValue"],
                                          "overlapRevisions": revisions})

    def add_tail(self, item, observations, source=None):
        current = {k: item[k] for k in ("id", "name", "country", "unit", "frequency", "kind", "currentEnd",
                   "registryId", "identitySha256", "agency", "code", "provider", "sourceUrl", "checkedAt",
                   "receiptSha256") if k in item}
        count = sum("previousValue" not in row for row in observations)
        current.update(source or {})
        current.update(observations=observations, count=count, end=observations[-1]["period"])
        item.update(updatedThrough=current["end"], tailCount=count)
        self.latest[item["id"]] = current

    def official_retail(self):
        raw = (ROOT / "data/consumption-macro/observations.json").read_bytes()
        feed = json.loads(raw)
        sources = {s["id"]: s for s in feed["sources"]}
        item = next(x for x in self.index["series"] if x["id"] == "cn-retail")
        if (item["code"], item["unit"], item["kind"]) != ("EMI00135323", "%", "rate"):
            raise ValueError("Unexpected retail definition")
        additions = []
        for r in feed["observations"]:
            if (r["indicatorId"] != "retail" or r["frequency"] != "monthly" or r["basis"] != "month"
                    or r["period"] <= item["currentEnd"] or r.get("quality") == "estimate" or r.get("yoy") is None):
                continue
            s = sources[r["sourceId"]]
            if (s.get("quality") != "official" or s["publisher"] != "国家统计局"
                    or not re.fullmatch(r"https://(?:www\.)?stats\.gov\.cn/.+", s["url"])
                    or not r["endDate"] <= s["publishedAt"] <= feed["checkedAt"]):
                raise ValueError("Unverified retail disclosure")
            additions.append(dict(period=r["period"], value=r["yoy"], releaseDate=s["publishedAt"],
                                  sourceUrl=s["url"], originalSourceUrl=s["url"], sourceId=r["sourceId"]))
        if additions:
            additions.sort(key=lambda r: r["period"])
            checked([[r["period"], r["value"]] for r in additions], "monthly", feed["checkedAt"])
            self.add_tail(item, additions, {"agency":"国家统计局","provider":"国家统计局原始披露",
                  "checkedAt":feed["checkedAt"], "sourceUrl":additions[-1]["sourceUrl"],
                  "receiptSha256":hashlib.sha256(raw).hexdigest(),"code":"retail.month.yoy",
                  "reusedFrom":"data/consumption-macro/observations.json"})
            self.files[item["path"]] = compact({**json.loads(self.files[item["path"]]), **item})

    def wdi(self):
        for key, spec in self.specs.items():
            if spec["adapter"] != "worldbank":
                continue
            code = spec["code"]
            meta, raw = fetch.read_cache("wdi-" + code)
            header, records = json.loads(raw)
            if int(header["pages"]) != 1 or str(header["sourceid"]) != "2" or len(records) != int(header["total"]):
                raise ValueError("Incomplete WDI response")
            iso = {"CN": "CHN", "US": "USA"}[spec["country"]]
            if any(r["indicator"]["id"] != code or r["countryiso3code"] not in ("CHN", "USA") for r in records):
                raise ValueError("Unexpected WDI response")
            rows = [[r["date"], r["value"]] for r in records if r["countryiso3code"] == iso and r["value"] is not None]
            active = self.active[key]
            self.add(key, spec, meta, rows, {
                "code": code, "provider": "世界银行 WDI", "sourceUrl": meta["url"],
                "agency": active.get("sourceOrganization", "世界银行"), "datasetUpdatedAt": header["lastupdated"],
                "metadataUrl": active.get("metadataUrl"), "metadataSha256": active.get("metadataSha256")})

    def treasury(self):
        meta, raw = fetch.read_cache("us-debt")
        res = json.loads(raw)
        if res["meta"]["total-pages"] != 1 or res["meta"]["count"] != len(res["data"]):
            raise ValueError("Incomplete Treasury response")
        rows = [[r["record_date"], float(r["tot_pub_debt_out_amt"]), r["tot_pub_debt_out_amt"]] for r in res["data"]]
        self.add("us-debt", self.specs["us-debt"], meta, rows, {
            "code": "tot_pub_debt_out_amt", "provider": "美国财政部 Fiscal Data",
            "agency": "美国财政部", "sourceUrl": meta["url"]})

    def fred(self):
        for key, (code, agency) in fetch.FRED.items():
            meta, raw = fetch.read_cache("fred-" + code)
            source = csv.reader(io.StringIO(raw.decode("utf-8-sig")))
            if next(source) != ["observation_date", code]:
                raise ValueError("Unexpected FRED header")
            spec = {**self.specs[key], **self.active.get(key, {}).get("spec", {})}
            rows = []
            for day, raw_value in source:
                if raw_value in ("", "."):
                    continue
                stamp = date.fromisoformat(day)
                p = day
                if spec["frequency"] == "monthly":
                    if stamp.day != 1:
                        raise ValueError("Monthly frequency mismatch")
                    p = day[:7]
                if spec["frequency"] == "quarterly":
                    if stamp.month not in (1, 4, 7, 10) or stamp.day != 1:
                        raise ValueError("Quarterly frequency mismatch")
                    p = day[:4] + "-Q" + str((stamp.month - 1) // 3 + 1)
                rows.append([p, float(raw_value)])
            independent = key in PARALLEL
            if independent:
                spec["unit"], spec["adjustment"] = PARALLEL[key]
                spec["name"] += " · FRED 独立序列"
                key = "fred-" + key
            self.add(key, spec, meta, rows, {"code": code, "provider": "圣路易斯联储 FRED",
                     "agency": agency, "sourceUrl": "https://fred.stlouisfed.org/series/" + code,
                     "downloadUrl": meta["url"]}, independent)

    def choice(self):
        receipts = get_choice_receipts()
        for key, spec in self.registry.items():
            if spec["frequency"] == "daily" or key in ALIASES.values():
                continue
            active = self.active[key]
            options = choice_rows(spec, receipts)
            if not options:
                self.skip(key, "未取得名称、频率、来源和指标代码均符合登记口径的更早回执")
                continue
            selected = None
            existing = {r["period"]: r["value"] for r in active["observations"]}
            for meta, result, rows in options:
                shared = [r for r in rows if r[0] in existing]
                if shared and all(existing[r[0]] == r[1] for r in shared):
                    selected = meta, result, rows
                    break
            if not selected:
                self.skip(key, "未通过原库交叉期逐值校验，保留现有序列")
                continue
            meta, result, rows = selected
            # Validate the registered name, publisher, unit and transformations against the live snapshot.
            ma.merge_history(active, result.copy(), spec, meta["checkedAt"])
            source = {"code": spec.get("code"), "providerCodes": result["providerCodes"],
                      "provider": "东方财富 Choice", "sourceUrl": result["sourceUrl"],
                      "agency": spec["publisher"], "originalName": spec["originalName"],
                      "scale": spec.get("scale", 1), "offset": spec.get("offset", 0),
                      "publicRedistributionApproved": True}
            consumer = self.registry[ALIASES.get(key, key)]
            if consumer.get("consumerId"):
                target = self.active[consumer["id"]]
                source.update(consumerId=consumer["consumerId"], consumerRegistryId=consumer["id"],
                              consumerMeasure=consumer.get("consumerMeasure", "value"), basis=consumer["basis"],
                              consumerIdentity=target.get("identitySha256"), consumerMapping=target.get("mappingSha256"))
                if consumer["id"] != key:
                    assert all(spec.get(k) == consumer.get(k) for k in ("originalName","publisher","unit","kind","code","frequency","scale","offset"))
                    assert existing == {r["period"]: r["value"] for r in target["observations"]}
            self.add(key, {**self.specs.get(key, {}), **spec}, meta, rows, source)

    def build(self):
        self.wdi()
        self.treasury()
        self.fred()
        self.choice()
        self.official_retail()
        series = self.index["series"]
        self.index.update(count=sum(i["count"] for i in series), seriesCount=len(series),
                          checkedAt=max(i["checkedAt"] for i in series),
                          latestPath="data/history/public-latest.json",
                          latestCount=sum(s["count"] for s in self.latest.values()))
        self.files[self.index["latestPath"]] = compact({"version":1,"count":self.index["latestCount"],"series":self.latest})
        self.files["data/history/public-index.json"] = compact(self.index)
        return self.files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Compare with committed shards without writing")
    args = parser.parse_args()
    builder = Builder()
    files = builder.build()
    for path, content in files.items():
        target = ROOT / path
        if args.check:
            if target.read_bytes() != content.encode("utf-8"):
                raise ValueError("History differs: " + path)
        else:
            target.parent.mkdir(exist_ok=True, parents=True)
            target.write_bytes(content.encode("utf-8"))
    print(builder.index["seriesCount"], "series,", builder.index["count"], "observations")
    for gap in builder.index["gaps"]:
        print(gap["id"], gap["reason"])


if __name__ == "__main__":
    main()
