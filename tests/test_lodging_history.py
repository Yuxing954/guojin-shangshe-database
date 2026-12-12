import csv
import json
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import backfill_lodging as investment
import backfill_lodging_hk as hk

DATA = ROOT / 'data'
HISTORY = DATA / 'history'


def read_rows(path):
    with path.open(encoding='utf-8-sig', newline='') as source:
        return list(csv.DictReader(source))


class LodgingHistory(unittest.TestCase):
    def test_investment_coverage_and_active_definition(self):
        old = read_rows(HISTORY / 'lodging-investment-legacy.csv')
        current = read_rows(DATA / 'hotel-investment-monthly.csv')
        self.assertEqual(len(old), 77)
        self.assertEqual(current[0]['period_id'], '2011-02')
        self.assertEqual([r['period_id'] for r in old + current[:174]], [
            f'{y}-{m:02d}' for y in range(2004, 2027) for m in range(2, 13)
            if y < 2026 or m <= 10])
        self.assertTrue(all(r['indicator_id'] == 'EMM01013000' for r in old + current))
        for row in old + current:
            year = int(row['period_id'][:4])
            if row['period_id'].endswith('-12') and year in investment.AMOUNTS:
                number, yoy, _, _, path = investment.AMOUNTS[year]
                self.assertEqual(float(row['amount_cny_100m']), number)
                self.assertEqual(float(row['yoy_pct']), yoy)
                self.assertTrue(row['amount_source_url'].endswith(path))

    def test_archive_replay_preserves_separate_amount_and_rejects_conflicts(self):
        saved = json.loads((DATA / 'hotel-investment-monthly.json').read_bytes())
        original = json.loads((HISTORY / 'lodging-investment-receipt.json').read_bytes())
        rows = investment.receipt_rows(original, '2026-12-11')
        self.assertEqual(len(rows), 251)
        with self.assertRaises(ValueError):
            investment.merge(saved, rows, '2026-12-11')
        with tempfile.TemporaryDirectory() as tmp:
            temp = Path(tmp)
            target = temp / 'data/hotel-investment-monthly.json'
            target.parent.mkdir()
            saved['observations'] = [r for r in rows if r['period_id'] >= '2017-02']
            first = saved['observations'][0]
            first['amount_cny_100m'] = 0
            target.write_text(json.dumps(saved), encoding='utf-8')
            receipt = HISTORY / 'lodging-investment-receipt.json'
            stats = investment.backfill(temp, receipt, '2026-12-11')
            self.assertEqual(stats, dict(added=66, matched=108, current=174, legacy=77))
            self.assertEqual(investment.backfill(temp, receipt, '2026-12-11')['added'], 0)
            updated = json.loads(target.read_bytes())
            self.assertEqual(updated['observations'][66]['amount_cny_100m'], 0)
            updated['observations'][0]['yoy_pct'] += 1
            target.write_text(json.dumps(updated), encoding='utf-8')
            before = target.read_bytes()
            with self.assertRaises(ValueError):
                investment.backfill(temp, receipt, '2026-12-11')
            self.assertEqual(before, target.read_bytes())

    def test_annual_samples_and_primary_sources(self):
        rows = read_rows(HISTORY / 'lodging-annual.csv')
        keys = {(r['series_id'], r['period_id']) for r in rows}
        self.assertEqual(len(keys), len(rows))
        china = {int(r['period_id']): r for r in rows if r['series_id'].startswith('cn_star_')}
        self.assertEqual(sorted(y for y in china if y <= 2025), list(range(2001, 2026)))
        self.assertTrue(all('mct.gov.cn/' in r['source_url'] for r in china.values()))
        self.assertEqual(china[2011]['revpar'], '190')
        self.assertEqual(china[2012]['revpar'], '200')
        self.assertEqual(china[2025]['revpar'], '')
        self.assertEqual(china[2023]['revenue_cny_100m'], '1608.95')
        pkf = [int(r['period_id']) for r in rows if r['series_id'] == 'us_pkf']
        self.assertEqual(pkf, list(range(1959, 2005)))
        for row in rows:
            self.assertTrue(row['scope'] and row['locator'] and row['source_url'].startswith('https://'))
            self.assertTrue(0 <= float(row['occupancy_pct']) <= 100)

    def test_hworld_annual_distribution(self):
        series = read_rows(HISTORY / 'lodging-groups-annual.csv')
        rows = [r for r in series if r['company_id'] == 'hworld']
        by_key = {(r['period_id'], r['series_id']): r for r in rows}
        self.assertEqual(len(rows), len(by_key))
        for year in range(2007, 2018):
            total = by_key[(str(year), 'hworld_total')]
            parts = [r for r in rows if r['period_id'] == str(year) and r != total]
            self.assertEqual(len(parts), 2 if year < 2012 else 3)
            for field in ('hotel_count', 'room_count', 'available_room_nights'):
                if year < 2009 and field == 'available_room_nights':
                    self.assertEqual(total[field], '')
                else:
                    self.assertEqual(int(total[field]), sum(int(r[field]) for r in parts))
            if 2012 <= year <= 2014:
                franchise = by_key[(str(year), 'hworld_franchised')]
                self.assertTrue(all(franchise[k] == '' for k in ('occupancy_pct', 'adr', 'revpar')))
            self.assertTrue(total['source_url'].startswith('https://www.sec.gov/Archives/edgar/data/1483994/'))
        self.assertEqual(by_key['2007', 'hworld_total']['hotel_count'], '67')
        self.assertEqual(by_key['2017', 'hworld_total']['revpar'], '180')

    def test_hk_archive_dates_and_revision(self):
        rows = read_rows(HISTORY / 'lodging-hk-monthly.csv')
        by_period = {r['period_id']: r for r in rows}
        self.assertEqual(len(by_period), len(rows))
        self.assertEqual(rows[0]['period_id'], '2014-01')
        self.assertEqual(next(r['period_id'] for r in rows if r['adr']), '2015-11')
        self.assertEqual(rows[150]['period_id'], '2026-07')
        self.assertEqual(by_period['2020-10']['adr'], '850')
        self.assertIn('847', by_period['2020-10']['note'])
        for r in rows:
            self.assertTrue(r['source_url'].startswith(hk.ARCHIVE))
            self.assertEqual(bool(r['adr_source_url']), bool(r['adr']))
            self.assertTrue(0 <= float(r['occupancy_pct']) <= 100)
            self.assertEqual(r['revpar'], '')

    def test_hk_rejects_wrong_field_duplicate_and_invalid_month(self):
        label = hk.FILES['occupancy_pct'][1]
        stamp = date(2026, 12, 11)
        header = f'Year-Month,{label}\r\r\n'
        self.assertEqual(hk.observations((header + '202402,0').encode(), label, stamp), {'2024-02': '0'})
        for bad in ('202401,100.1', '202413,10', '202612,85', '202001,1\n202001,2', '201602,--'):
            with self.assertRaises(ValueError):
                hk.observations((header + bad).encode(), label, stamp)
        with self.assertRaises(ValueError):
            hk.observations(b'Year-Month,Other\n201402,0', label, stamp)


if __name__ == '__main__':
    unittest.main()
