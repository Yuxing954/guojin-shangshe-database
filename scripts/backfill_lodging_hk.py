"""Merge Hong Kong Tourism Commission rolling monthly files and official archives."""
from __future__ import annotations

import argparse
import csv
import io
import json
import re
from datetime import date
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

FILES = {
    'occupancy_pct': ('hotelroomoccupancy/hotel_room_occupancy_rate_monthly_en.csv',
                      'Hotel_room_occupancy_rate(%)', ['20190226-1118', '20220902-1403', '20260918-1039']),
    'adr': ('hotelroomrate/average_achieved_hotel_room_rate_en.csv',
            'Average_achieved_hotel_room_rate(HKD)', ['20210116-1257', '20230804-1453', '20260918-1034']),
}
FIELDS = ('period_id,series_id,scope,region,occupancy_pct,adr,revpar,room_nights_supply_mn,'
          'room_nights_sold_mn,hotel_count,room_count_10k,revenue_cny_100m,currency,source,'
          'published_at,source_url,locator,checked_at,note,adr_source_url').split(',')
ARCHIVE = 'https://app.data.gov.hk/v1/historical-archive/'
BASE = 'https://www.tourism.gov.hk/datagovhk/'


def observations(payload: bytes, label: str, check_date: date) -> dict[str, str]:
    # Some archived CSVs use CR-CR-LF.
    reader = csv.reader(io.StringIO(payload.decode('utf-8-sig'), newline=None))
    if next(reader, []) != ['Year-Month', label]:
        raise ValueError('香港酒店月表标题不匹配')
    out = {}
    for fields in reader:
        if not fields:
            continue
        if len(fields) != 2 or not re.fullmatch(r'\d{4}(?:0[1-9]|1[0-2])', fields[0]):
            raise ValueError('香港酒店月份不合法')
        ym, value = fields
        key = ym[:4] + '-' + ym[4:]
        if key in out or key >= check_date.isoformat()[:7]:
            raise ValueError('重复月份或月份尚未完结')
        if not re.fullmatch(r'\d+(?:\.\d+)?', value) or ('%' in label and float(value) > 100):
            raise ValueError('香港酒店月度数据值无效')
        out[key] = value
    if not out:
        raise ValueError('香港酒店月度数据为空')
    return out


def build(cache: Path | None, checked_at: str, latest: bool) -> list[dict]:
    stamp = date.fromisoformat(checked_at)
    table = {}
    for metric, (path, label, fixed_versions) in FILES.items():
        versions = list(fixed_versions)
        if latest:
            param = urlencode(dict(url=BASE + path, start=versions[-1][:8], end=checked_at.replace('-', '')))
            with urlopen(ARCHIVE + 'list-file-versions?' + param, timeout=30) as response:
                timestamps = json.load(response)['timestamps']
            if timestamps and timestamps[-1] > versions[-1]:
                versions.append(timestamps[-1])
        link = 'source_url' if metric == 'occupancy_pct' else 'adr_source_url'
        for version in versions:
            if not re.fullmatch(r'\d{8}-\d{4}', version) or version[:8] > checked_at.replace('-', ''):
                raise ValueError('归档时间不合法')
            url = ARCHIVE + 'get-file?' + urlencode(dict(url=BASE + path, time=version))
            name = path.split('/')[0] + '_' + version + '.csv'
            if cache and (cache / name).is_file():
                payload = (cache / name).read_bytes()
            else:
                with urlopen(url, timeout=30) as response:
                    payload = response.read()
            series = observations(payload, label, stamp)
            if cache:
                cache.mkdir(exist_ok=True, parents=True)
                (cache / name).write_bytes(payload)
            for period, value in series.items():
                row = table.setdefault(period, dict(
                    period_id=period, series_id='hk_hotel', scope='香港酒店整体',
                    region='中国香港', currency='HKD', source='香港旅游事务署 / 香港旅游发展局',
                    locator='Year-Month=' + period.replace('-', ''), checked_at=checked_at, note=''))
                if metric in row and float(row[metric]) != float(value):
                    row['note'] += f"{metric} 由 {row[metric]} 修订为 {value}，旧版 {row[link]} "
                row.update({metric: value, link: url})
    out = sorted(table.values(), key=lambda r: r['period_id'])
    for a, b in zip(out, out[1:]):
        y, m = map(int, a['period_id'].split('-'))
        if b['period_id'] != f'{y + m // 12}-{m % 12 + 1:02d}':
            raise ValueError('归档有缺月，需增加中间版本')
    return out


def write(target: Path, rows: list[dict]) -> None:
    previous = {}
    if target.exists():
        with target.open(encoding='utf-8-sig') as f:
            previous = {r['period_id']: r for r in csv.DictReader(f)}
    for row in rows:
        old = previous.pop(row['period_id'], {})
        for metric in FILES:
            if old.get(metric) and not row.get(metric):
                raise ValueError('早期月份缺失，保留旧表')
        if old and all(row.get(k, '') == old.get(k, '') for k in FIELDS if k != 'checked_at'):
            row['checked_at'] = old['checked_at']
    if previous:
        raise ValueError('归档少于已有历史，保留旧表')
    target.parent.mkdir(parents=True, exist_ok=True)
    temp = target.with_suffix('.csv.tmp')
    with temp.open('w', encoding='utf-8-sig', newline='') as f:
        writer = csv.DictWriter(f, FIELDS, lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    temp.replace(target)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--cache', type=Path, help='Optional local directory for original official files')
    parser.add_argument('--checked-at', default='2026-12-11')
    parser.add_argument('--latest', action='store_true', help='Check official archive through --checked-at (yesterday or earlier)')
    args = parser.parse_args()
    data = build(args.cache, args.checked_at, args.latest)
    write(args.root / 'data/history/lodging-hk-monthly.csv', data)
    print(json.dumps(dict(first=data[0]['period_id'], last=data[-1]['period_id'],
                          months=len(data), revisions=sum(bool(r['note']) for r in data))))
