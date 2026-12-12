"""Restore lodging investment observations from the archived Choice payload.

Only the series after the 2011 sample revision belongs in the operating dashboard.
Existing revisions and independently disclosed amounts always take precedence.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from import_hotel_investment import csv_text, merge, receipt_rows

# National statistical communiqués. Keep the actual publication dates of these
# annual amounts distinct from the release dates of the monthly YoY series.
# Year: (amount in CNY 100m, disclosed YoY %, publication date, table, permalink)
AMOUNTS = {
    2006: (929, 37.4, '2007-02-28', 6, 'sj/tjgb/ndtjgb/qgndtjgb/202302/t20230206_1901950.html'),
    2007: (1326, 41.2, '2008-02-28', 4, 'sj/tjgb/ndtjgb/qgndtjgb/202302/t20230206_1901951.html'),
    2008: (1735, 30.5, '2009-02-26', 4, 'sj/tjgb/ndtjgb/qgndtjgb/202302/t20230206_1901952.html'),
    2009: (2333, 34.4, '2010-02-25', 4, 'sj/tjgb/ndtjgb/qgndtjgb/202302/t20230206_1901953.html'),
    2010: (2971, 27.6, '2011-02-28', 4, 'sj/tjgb/ndtjgb/qgndtjgb/202302/t20230206_1901954.html'),
    2011: (3916, 34.3, '2012-02-22', 4, 'sj/tjgb/ndtjgb/qgndtjgb/202302/t20230206_1901955.html'),
    2012: (5102, 30.2, '2013-02-22', 3, 'sj/tjgb/ndtjgb/qgndtjgb/202302/t20230206_1901956.html'),
    2013: (6001, 17.5, '2014-02-24', 4, 'sj/zxfb/202302/t20230203_1898455.html'),
    2014: (6237, 4.2, '2015-02-26', 4, 'sj/zxfb/202302/t20230203_1898704.html'),
    2015: (6504, 5.1, '2016-02-29', 4, 'sj/zxfb/202302/t20230203_1899041.html'),
    2016: (5947, -8.6, '2017-02-28', 4, 'sj/zxfb/202302/t20230203_1899428.html'),
}


def apply_amounts(rows: list[dict]) -> None:
    for row in rows:
        year = int(row['period_id'][:4])
        if not row['period_id'].endswith('-12') or year not in AMOUNTS:
            continue
        amount, yoy, _, _, path = AMOUNTS[year]
        url = 'https://www.stats.gov.cn/' + path
        if (row['yoy_pct'] != yoy or row.get('amount_cny_100m') not in (None, amount)
                or row.get('amount_source_url') not in (None, url)):
            raise ValueError(f'{year} 年度公报金额或同比存在差异，需复核')
        row.update(amount_cny_100m=amount, amount_source_url=url)


def backfill(root: Path, receipt_path: Path, checked_at: str) -> dict:
    data = root / 'data'
    history = data / 'history'
    target = data / 'hotel-investment-monthly.json'
    original = json.loads(target.read_text(encoding='utf-8-sig'))
    receipt = json.loads(receipt_path.read_text(encoding='utf-8-sig'))
    rows = receipt_rows(receipt, checked_at)
    early = [r for r in rows if r['period_id'] < '2011-02']
    required = [f'{year}-{month:02d}' for year in range(2004, 2011) for month in range(2, 13)]
    if [r['period_id'] for r in early] != required:
        raise ValueError('旧口径未覆盖 2004-02 至 2010-12 全部已核验月份，拒绝覆盖')
    known = {r['period_id']: r['yoy_pct'] for r in original['observations']}
    if any(p < '2011-02' for p in known):
        raise ValueError('现行序列混入旧口径，请先核对')
    additions, conflicts = [], []
    for r in rows[len(early):]:
        period = r['period_id']
        if period not in known:
            additions.append(r)
        elif known[period] != r['yoy_pct']:
            conflicts.append(period)
    if conflicts:
        raise ValueError('回执与已存同比冲突，保留两个来源，请人工复核 ' + ', '.join(conflicts))
    latest_check = max(checked_at, original.get('retrieved_date', ''))
    current = merge(original, additions, latest_check)
    apply_amounts(early)
    apply_amounts(current['observations'])
    current['amount_status'] = '2011—2017年全年完成额见各年国家统计局公报，其他期间仅列已核验金额，不由增速倒推'
    files = {target: json.dumps(current, ensure_ascii=False, indent=2) + '\n',
             target.with_suffix('.csv'): csv_text(current),
             history / 'lodging-investment-legacy.csv': csv_text({**current, 'observations': early})}
    history.mkdir(parents=True, exist_ok=True)
    for path, content in files.items():
        if not path.exists() or path.read_bytes() != content.encode('utf-8'):
            tmp = path.with_suffix(path.suffix + '.tmp')
            tmp.write_text(content, encoding='utf-8', newline='\n')
            tmp.replace(path)
    return dict(added=len(additions), matched=len(rows)-len(early)-len(additions),
                current=len(current['observations']), legacy=len(early))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--receipt', type=Path)
    parser.add_argument('--checked-at', default='2026-12-11')
    args = parser.parse_args()
    source = args.receipt or args.root / 'data/history/lodging-investment-receipt.json'
    print(json.dumps(backfill(args.root, source, args.checked_at), ensure_ascii=False))
