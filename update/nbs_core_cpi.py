"""Read the monthly core CPI year-over-year change from an NBS interpretation."""
import hashlib
import html
import re
from datetime import date, datetime, timedelta
from urllib.parse import urljoin
from urllib.request import build_opener

from gold_jewelry import NoRedirect

INDEX = 'https://www.stats.gov.cn/xxgk/jd/sjjd2020/'


def parse_release(raw, url, period, cutoff):
    document = raw.decode('utf-8')
    year, month = map(int, period.split('-'))
    title = re.search(r'<meta name="ArticleTitle" content="([^"]+)">', document)
    published = re.search(r'<meta name="PubDate" content="([^"]+)">', document)
    if not title or f'解读{year}年{month}月份CPI和PPI数据' not in title[1] or not published:
        raise ValueError('NBS release metadata mismatch')
    released = datetime.strptime(published[1], '%Y/%m/%d %H:%M').date().isoformat()
    if released[:7] <= period or released > cutoff:
        raise ValueError('NBS release date mismatch')
    prose = re.sub(r'\s+', '', html.unescape(re.sub(r'<[^>]+>', '', document)))
    values = set(re.findall(r'(?:扣除|剔除)食品和能源价格的核心CPI同比(上涨\d+(?:\.\d+)?%|下降\d+(?:\.\d+)?%|持平)', prose))
    if len(values) != 1:
        raise ValueError('No unique current-month core CPI change')
    value = values.pop()
    change = 0.0 if value == '持平' else float(value[2:-1]) * (-1 if value.startswith('下降') else 1)
    return {'period': period, 'value': change, 'releaseDate': released, 'sourceUrl': url,
            'provider': '国家统计局', 'receiptSha256': hashlib.sha256(raw).hexdigest()}


def latest_release(cutoff, receipts):
    period_end = date.fromisoformat(cutoff).replace(day=1) - timedelta(days=1)
    title = f'解读{period_end.year}年{period_end.month}月份CPI和PPI数据'
    opener = build_opener(NoRedirect())
    with opener.open(INDEX, timeout=20) as response:
        listing = response.read().decode('utf-8')
    candidates = {href for href, label in re.findall(r'<a\s+href="([^"]+)"[^>]*>([^<]*)</a>', listing)
                  if title in label and re.fullmatch(r'\./\d{6}/t\d{8}_\d+\.html', href)}
    if len(candidates) != 1:
        raise ValueError('No unique NBS release for expected period')
    url = urljoin(INDEX, candidates.pop())
    with opener.open(url, timeout=20) as response:
        raw = response.read()
    row = parse_release(raw, url, period_end.isoformat()[:7], cutoff)
    receipts.mkdir(parents=True, exist_ok=True)
    (receipts / (row['receiptSha256'] + '.html')).write_bytes(raw)
    return row
