"""Validate a Meituan series and atomically append one source-backed revision.

python scripts/meituan_data.py --check
python scripts/meituan_data.py --append revision.json
Each revision follows the shape of versions[0] in data/meituan/versions.json.
Include full fields for changed months only. Do not edit a previous revision.
"""
import argparse
import json
import math
import re
import tempfile
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

PATH = Path(__file__).resolve().parents[1] / 'data/meituan/versions.json'
ORDERS = ('food', 'flash', 'elephant', 'other')
UE = ('foodUE', 'flashUE')
FIELDS = {'period', 'forecast', *ORDERS, *UE}
META = {'source', 'version', 'published', 'title', 'url', 'document'}
UE_VALUE = re.compile(r'[−+\-]?\d+(?:\.\d+)?(?:～[−+\-]?\d+(?:\.\d+)?)?')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def obj(pairs):
    item = dict(pairs)
    require(len(item) == len(pairs), 'duplicate field')
    return item


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'), object_pairs_hook=obj)


def validate(data):
    require(isinstance(data, dict) and set(data) == {'schema', 'units', 'versions'}
            and data['schema'] == 1 and data['units'] == {'orders': '万单/日', 'ue': '元/单'},
            'invalid units or schema')
    require(isinstance(data['versions'], list) and data['versions'], 'missing revisions')
    series = {}
    previous = {}
    for revision in data['versions']:
        require(isinstance(revision, dict) and set(revision) == META | {'rows'}, 'bad revision')
        for key in META:
            require(isinstance(revision[key], str) and revision[key].strip(), key)
        version, published = revision['version'], revision['published']
        for value in (version, published):
            require(date.fromisoformat(value).isoformat() == value, 'invalid revision date')
        require(previous.get('version', '') < version <= published and
                previous.get('published', '') <= published, 'non-chronological revision')
        for key in ('url', 'document'):
            url = urlsplit(revision[key])
            require(url.scheme == 'https' and url.hostname and not url.username and not url.password,
                    'expected public https evidence link')
        require(isinstance(revision['rows'], list) and revision['rows'], 'missing rows')
        last = ''
        for row in revision['rows']:
            require(isinstance(row, dict) and set(row) == FIELDS, 'missing or unknown field')
            period = row['period']
            require(isinstance(period, str) and re.fullmatch(r'20\d\d-(0[1-9]|1[0-2])', period)
                    and period > last, 'duplicate, unordered or invalid period')
            last = period
            require(type(row['forecast']) is bool, 'missing forecast flag')
            require(row['forecast'] or period <= version[:7], 'future value is not an estimate')
            old = series.get(period)
            if old:
                require(old['forecast'] or not row['forecast'], 'estimates cannot revert to forecasts')
                require(all(row[k] is not None or old[k] is None for k in (*ORDERS, *UE)),
                        'revision must not silently erase previous values')
            for key in ORDERS:
                v = row[key]
                require(v is None or (type(v) in (int, float) and math.isfinite(v) and v >= 0),
                        period+' invalid '+key)
            for key in UE:
                v = row[key]
                require(v is None or (isinstance(v, str) and UE_VALUE.fullmatch(v)), period+' invalid UE')
            if all(row[k] is not None for k in ('flash', 'elephant', 'other')):
                require(math.isclose(row['flash'], row['elephant'] + row['other'], rel_tol=0,
                                     abs_tol=1e-8), period+' inconsistent flash breakdown')
            series[period] = row
        forecasts = False
        require(any(not row['forecast'] for row in series.values()), 'missing estimates')
        for period in sorted(series):
            forecasts |= series[period]['forecast']
            require(not forecasts or series[period]['forecast'], 'estimates after forecast')
        previous = revision
    return [series[k] for k in sorted(series)], {k: previous[k] for k in META}


def estimates(path=PATH):
    rows, meta = validate(read(path))
    return [r for r in rows if not r['forecast']], meta


def append(revision, path=PATH):
    data = read(path)
    validate(data)
    if revision == data['versions'][-1]:
        return False
    data['versions'].append(revision)
    validate(data)
    raw = (json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False)+'\n').encode()
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(raw)
    Path(tmp.name).replace(path)
    return True


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_mutually_exclusive_group(required=True)
    actions.add_argument('--check', action='store_true')
    actions.add_argument('--append', type=Path)
    args = parser.parse_args()
    if args.append:
        print('Updated' if append(read(args.append)) else 'Unchanged')
    records, info = validate(read(PATH))
    print('Meituan', info['version'], len(records), 'months,',
          sum(r['forecast'] for r in records), 'forecasts')
