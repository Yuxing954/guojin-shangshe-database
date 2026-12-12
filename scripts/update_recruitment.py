"""Publish DataYes Indicsdetail observations from the read-only local research view."""
import argparse
import calendar
import datetime as dt
import json
import math
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "data" / "recruitment"
IDS = {"companies": "4140000003", "posts": "4140000004",
       "salary": "4140000005", "index": "4140000006"}
META = dict(zip(IDS.values(), [("新增招聘公司数量", "个"), ("新增招聘帖数", "个"),
                              ("招聘年均薪资", "元"), ("招聘指数", "2017年1月1日=100")]))
BJ = dt.timezone(dt.timedelta(hours=8))


def read_view(path, cutoff):
    with sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True) as db:
        rows = db.execute("""SELECT 指标ID,周截至日,指标,单位,数值,来源更新时间,取数时间,来源链接
                             FROM 企业招聘跟踪 WHERE 周截至日 <= ? ORDER BY 周截至日,指标ID""",
                          (cutoff.isoformat(),)).fetchall()
    batch = {}
    for code, day, name, unit, value, updated, fetched, source in rows:
        if code not in META:
            continue
        date = dt.date.fromisoformat(day)
        if (META[code] != (name, unit) or date.weekday() != 6 or
                not source.startswith("https://gw.datayes.com/aladdin_proxy/aladdin_adventure/web/dataCenter/indics?") or
                not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0 or
                (code in (IDS["companies"], IDS["posts"]) and not float(value).is_integer()) or
                not updated or dt.datetime.fromisoformat(updated).date() < date or (code, day) in batch):
            raise ValueError(f"Invalid DataYes observation {code} {day}")
        if (dt.datetime.fromisoformat(fetched).astimezone(BJ).date() > cutoff or
                dt.datetime.fromisoformat(updated).date() > cutoff):
            continue
        batch[code, day] = (value, updated, fetched)
    return batch


def sundays(year, month):
    return [dt.date(year, month, day).isoformat()
            for day in range(1, calendar.monthrange(year, month)[1] + 1)
            if dt.date(year, month, day).weekday() == 6]


def aggregate(points, days):
    posts = sum(points[IDS["posts"], d]["value"] for d in days)
    salary = math.fsum(points[IDS["salary"], d]["value"] for d in days) / len(days)
    return int(posts), salary


def growth(value, base):
    return (value / base - 1) * 100 if base else None


def update(folder, batch, cutoff):
    path, csv_path = folder / "observations.json", folder / "monthly.csv"
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    rows = data["rows"]
    points = {(p["indicator_id"], p["date"]): p for p in data["weekly"]}
    if len(points) != len(data["weekly"]) or data["api"] != "Indicsdetail":
        raise ValueError("Unexpected source or duplicate date")
    common = sorted(set.intersection(*[{d for k, d in batch if k == i} for i in META]))
    if not common or common[-1] < max(d for k, d in points):
        raise ValueError("Incomplete or stale local history")
    changes = []
    for (code, day), (value, updated, fetched) in batch.items():
        if day > common[-1]:
            continue
        old = points.get((code, day))
        if old:
            if old["value"] != value:
                raise ValueError(f"Revision needs review: {code} {day}")
            continue
        points[code, day] = dict(indicator_id=code, date=day, value=value, updated_at=updated)
        changes.append(fetched)

    start = max(min(d for k, d in points if k == i) for i in META)
    end = common[-1]
    day = dt.date.fromisoformat(start)
    while day.isoformat() <= end:
        if any((i, day.isoformat()) not in points for i in META):
            raise ValueError(f"Missing weekly observations: {day}")
        day += dt.timedelta(weeks=1)

    csv = csv_path.read_text(encoding="utf-8-sig")
    if [s.split(",")[0] for s in csv.splitlines()[1:]] != [r["month"] for r in rows]:
        raise ValueError("Monthly CSV and history disagree")
    added = []
    while True:
        year, month = map(int, rows[-1]["month"].split("-"))
        year, month = year + month // 12, month % 12 + 1
        period = f"{year:04d}-{month:02d}"
        current, prior = sundays(year, month), sundays(year - 1, month)
        if period >= cutoff.isoformat()[:7] or current[-1] > end:
            break
        posts, salary = aggregate(points, current)
        pp, ps = aggregate(points, prior)
        pg, sg = growth(posts, pp), growth(salary, ps)
        rows.append(dict(month=period, posts=posts, posts_prior=pp, posts_yoy=pg,
                         salary=salary, salary_prior=ps, salary_yoy=sg,
                         weeks=len(current), prior_weeks=len(prior)))
        def number(v):
            return "" if v is None else str(round(v, 4))
        added.append(",".join([period, str(float(posts)), number(pg), number(salary), number(sg),
                               str(len(current)), str(len(prior)), str(float(pp)), number(ps)]))
    if not changes and not added:
        return []
    data["updatedAt"] = max([data["updatedAt"], *changes], key=dt.datetime.fromisoformat)
    data["indicatorIds"] = IDS
    data["weekly"] = sorted(points.values(), key=lambda p: (p["indicator_id"], p["date"]), reverse=True)
    data["notes"][0] = f"全国 · 通联全市场监测样本。月度覆盖 {rows[0]['month']} 至 {rows[-1]['month']}，按周截至日归月，仅汇总完整月份。"
    data["notes"][6:] = [
        f"周度覆盖 {start} 至 {end}，周日截至。新增招聘公司数量（家）、新增招聘帖数（条）、招聘年均薪资（元/年）、招聘指数（2017年1月1日=100）。",
        "周环比对齐7天前，周同比对齐364天前（52周）。基期缺失或为零时留空。周度采用通联原值，未从月度拆算。",
        "来源为通联 DataYes Indicsdetail，指标依次为 4140000003、4140000004、4140000005、4140000006。"
    ]
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    path.write_bytes((payload + "\n").encode())
    if added:
        csv_path.write_bytes((csv.rstrip("\n") + "\n" + "\n".join(added) + "\n").encode("utf-8-sig"))
    return [path.name] + ([csv_path.name] if added else [])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--db", type=Path, required=True)
    parser.add_argument("--as-of", type=dt.date.fromisoformat, default=dt.datetime.now(BJ).date())
    args = parser.parse_args()
    changed = update(ROOT, read_view(args.db, args.as_of), args.as_of)
    print(json.dumps({"changedFiles": ["data/recruitment/" + f for f in changed]}))
