import sys,json,unittest
from pathlib import Path
from datetime import date
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import build_refresh_board as board
from merge_recruitment_history import merge
class RefreshTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.base=board.load('data/refresh/status.json')
        cls.ref=date.fromisoformat(cls.base['asOf'])
        cls.commits={k:v['commits'] for k,v in cls.base['files'].items()}
    def test_idempotent(self):
        self.assertEqual(board.build(self.ref,self.commits,self.base),self.base)
    def test_reject_loss(self):
        old={**self.base,'rows':[dict(self.base['rows'][0],count=10**10)]}
        with self.assertRaisesRegex(ValueError,'Coverage decreased'):board.build(self.ref,self.commits,old)
    def test_recruitment(self):
        d=board.data('recruitment/observations')
        updates=dict(accessed=d['updatedAt'],weekly=d['weekly'])
        self.assertEqual(merge(d,updates),d)
        bad=dict(d['weekly'][0],value=d['weekly'][0]['value']+1)
        with self.assertRaisesRegex(ValueError,'Revision'):merge(d,dict(updates,weekly=[bad]))
        self.assertLess(d['rows'][-1]['month'],d['updatedAt'][:7])
        self.assertGreaterEqual(len(d['weekly']),1038)
    def test_tracking(self):
        rows={r['id']:r for r in self.base['rows']}
        for r in rows.values():
            plan=self.base['plans'][r['process']]
            self.assertTrue(plan['when'] and plan['method'] and plan['check'])
            self.assertTrue((ROOT/(plan['script'] or r['file'])).is_file(),r['id'])
        self.assertTrue(rows['meituan']['file'].endswith('versions.json'))
        self.assertEqual(rows['meituan']['latest'],board.estimates()[0][-1]['period'])
        d=board.data('recruitment/observations')
        for key,sid in [('jobs','posts'),('jobs-index','index'),('jobs-salary','salary'),('jobs-companies','companies')]:
            series=[r['date'] for r in d['weekly'] if r['indicator_id']==d['indicatorIds'][sid]]
            self.assertEqual((rows[key]['first'],rows[key]['latest'],rows[key]['count']),
                             (min(series),max(series),len(series)))
            self.assertFalse(rows[key]['missing'])
    def test_store_disclosure(self):
        src=board.data('dining/supply')
        board.validate_supply(src)
        src['stores'][0]['ending']+=1
        with self.assertRaisesRegex(ValueError,'reconciliation'):board.validate_supply(src)
    def test_scopes(self):
        rows={r['id']:r for r in self.base['rows']}
        self.assertEqual(rows['invest']['first'],'2011-02')
        self.assertEqual(rows['lodging-legacy']['latest'],'2010-12')
        self.assertFalse(rows['lodging-legacy']['missing'])
        self.assertEqual(rows['lodging-hworld_total']['first'],'2007')
        self.assertTrue(all(r['mode']=='历史归档' for r in rows.values() if r['group']=='国际旅游'))
        self.assertGreaterEqual(sum(r['group']=='公司估值' for r in rows.values()),46)
        self.assertGreaterEqual(sum(r['group']=='公司历史' for r in rows.values()),79)
    def test_wdi(self):
        d=board.data('history/tourism-wdi')
        self.assertGreaterEqual(sum(len(r['observations']) for r in d['series']),1726)
        for r in d['series']:
            points=r['observations']
            self.assertEqual(len(points),len(dict(points)))
            self.assertTrue(all(v is not None for p,v in points))
            self.assertTrue(r['sourceUrl'].startswith('https://api.worldbank.org/'))
if __name__=='__main__':unittest.main()
