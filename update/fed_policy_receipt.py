"""Extract review candidates from a saved official FOMC statement and SEP text receipt."""
import argparse
import hashlib
import json
import re
from datetime import date
from fractions import Fraction
from pathlib import Path


def percent(text):
    return float(sum(Fraction(part) for part in text.strip().split('-')))


def parse_receipt(raw, meeting, policy_only=False):
    text = raw.decode('utf-8-sig')
    stamp = meeting.strftime('%Y%m%d')
    root = 'https://www.federalreserve.gov/'
    statement = root + f'newsevents/pressreleases/monetary{stamp}a.htm'
    sep = root + f'monetarypolicy/fomcprojtabl{stamp}.htm'
    if statement not in text or (not policy_only and sep not in text):
        raise ValueError('Missing dated Federal Reserve source URL')
    decision, _, table = text.partition(sep)
    decision = decision[decision.index(statement):]
    number = r'(?:\d+-\d+/\d+|\d+/\d+|\d+(?:\.\d+)?)'
    match = re.search(r'The Committee decided to [^.\n]*?target range for the federal funds rate '
                      r'[^.\n]*?(?:to|at) ('+number+r') to ('+number+r') percent', decision)
    if not match:
        raise ValueError('No explicit target range in the statement')
    low, high = map(percent, match.groups())
    if not 0 <= low < high <= 25:
        raise ValueError('Invalid policy range')
    result = {'meeting': meeting.isoformat(), 'policyUrl': statement, 'range': [low, high],
              'receiptType': 'official_page_text_bundle', 'sha256': hashlib.sha256(raw).hexdigest()}
    if policy_only:
        return result
    table = table.split('#### Figure 1', 1)[0]
    if not re.search(r'Variable\s*\|\s*Median', table):
        raise ValueError('Invalid policy range or missing median header')
    header = re.search(r'\|\s*((?:20\d{2}\s*\|\s*)+)Longer run', table)
    funds = re.findall(r'Federal funds rate\s*\|([^\n]+)', table)
    if not header or len(funds) != 1:
        raise ValueError('Missing projection years or unique federal funds rate row')
    years = list(map(int, re.findall(r'20\d{2}', header[1])))
    if not years or years != list(range(meeting.year, meeting.year+len(years))):
        raise ValueError('Unexpected SEP projection years')
    cells = [cell.strip() for cell in funds[0].split('|')][:len(years)+1]
    if len(cells) != len(years)+1 or any(not re.fullmatch(r'\d+(?:\.\d+)?', cell) for cell in cells):
        raise ValueError('Missing SEP median or longer-run projection')
    return {**result, 'sepUrl': sep, 'points': [{'year': y, 'value': float(v)} for y, v in zip(years, cells)],
            'longerRun': float(cells[-1])}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--receipt', required=True, type=Path)
    parser.add_argument('--meeting', required=True, type=date.fromisoformat)
    parser.add_argument('--policy-only', action='store_true')
    args = parser.parse_args()
    print(json.dumps(parse_receipt(args.receipt.read_bytes(), args.meeting, args.policy_only), ensure_ascii=False))
