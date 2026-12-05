"""Build the brand-month panel from Douyin sales-record workbooks passed on the command line."""
import calendar
import gzip
import json
import csv
import sys
from collections import defaultdict
from datetime import date
from decimal import Decimal
from pathlib import Path
from openpyxl import load_workbook

FIELDS = ['销量', '销售额', '品牌号销售额', '商家号销售额', '达人号销售额', '商品卡销售额']
GROUPS = {
    '黄金珠宝': 'CHOW TAI FOOK周大福|老凤祥|CHOWTAISENG周大生|CHJ潮宏基|Mclon曼卡龙|LUKFOOK六福珠宝|Chow Sang Sang周生生|China Gold中国黄金|ZHOU LIU FU周六福|老庙(laomiao)|TSL谢瑞麟|梦金园万纯|MOKINGRAN梦金园',
    '口腔护理': 'Colgate高露洁|NYSCPS参半|Crest佳洁士|SENSODYNE舒适达|冷酸灵|YUNNANBAIYAO云南白药|DARLIE好来|Saky舒客+',
    '眼镜镜片': '明月镜片|ZEISS蔡司|essilor依视路',
    '潮玩与零售': 'POP MART泡泡玛特|布鲁可|名创优品|奇梦岛|TOP TOY那是家大潮玩',
    '女性护理': 'freemore自由点|Ladycare洁婷|Nice Princess奈丝公主|whisper护舒宝|淘淘氧棉|Herlab她研社',
    '家居日用': '亚朵星球|LYCOCELLE绽家',
    '食品与营养': 'EastBuy东方甄选|SWISSE斯维诗|FineNutri斐萃|诺特兰德|WONDERLAB小胖瓶',
    '母婴': 'BIOSTIME合生元|dodie|newpage一页|崔玉涛|RUNBEN润本|WINONA Baby薇诺娜宝贝',
    '宠物食品': 'solid gold素力高',
    '美妆个护': 'SK-II|Olay玉兰油|Erno Laszlo奥伦纳素|Liushen六神|Dr.Yu玉泽|Herborist佰草集|可复美|COLLGENE可丽金|QuadHA夸迪|润百颜|Forest Cabin林清轩|Evidens de Beaute伊菲丹|RE VIVE瑞维斐|UNIFON御泥坊|WINONA薇诺娜|PROYA珀莱雅|Off&Relax|彩棠|flowerknows花知晓|Voolga敷尔佳|MAOGEPING毛戈平|LOREALPARIS巴黎欧莱雅|LANCOME兰蔻|HR赫莲娜|SKINCEUTICALS修丽可|YSL圣罗兰|KERASTASE卡诗|ESTEE LAUDER雅诗兰黛|LA MER海蓝之谜|KANS韩束'
}
CATEGORY = {brand:group for group, names in GROUPS.items() for brand in names.split('|')}

def aggregate(sheet, daily):
    sheet.reset_dimensions()  # These exports declare A1 as their used range.
    rows = iter(sheet.values)
    header = next(rows)
    columns = [header.index(name) for name in FIELDS]
    sums = defaultdict(lambda: [Decimal(0)] * len(columns))
    counts = defaultdict(lambda: [0] * len(columns))
    seen = set()
    for row in rows:
        if row[0] == '总计':
            continue
        day = date.fromisoformat(str(row[0]))
        if day in seen:
            raise ValueError(f'Duplicate date {day} in {sheet.title}')
        seen.add(day)
        month = day.isoformat()[:7]
        values = [row[col] if row[col] not in (None, "", "-") else None for col in columns]
        daily[day.isoformat()] = values
        for j, col in enumerate(columns):
            if row[col] not in (None, '', '-'):
                sums[month][j] += Decimal(str(row[col]))
                counts[month][j] += 1
    for month, totals in sorted(sums.items()):
        days = calendar.monthrange(*map(int,month.split('-')))[1]
        yield [month, *[v if n == days else '' for v,n in zip(totals,counts[month])]]

def build(files):
    result = []
    brands = set()
    quarters = defaultdict(lambda: defaultdict(dict))
    for path in files:
        wb = load_workbook(path,read_only=True,data_only=True)
        for sheet in wb:
            brand = sheet.title.split('_销售记录')[0].split('_')[0]
            if brand in brands:
                raise ValueError(f'Duplicate brand {brand}')
            brands.add(brand)
            daily = {}
            for row in aggregate(sheet, daily):
                result.append([CATEGORY[brand],brand,*row])
            for day, values in sorted(daily.items()):
                key = f'{day[:4]}Q{(int(day[5:7])-1)//3+1}'
                quarters[key][brand][day] = values
        wb.close()
    output = Path(__file__).resolve().parents[1]/'data/douyin-brand-monthly.csv'
    with output.open('w',encoding='utf-8',newline='') as stream:
        writer=csv.writer(stream,lineterminator='\n')
        writer.writerow(['品类','品牌','月份',*FIELDS])
        writer.writerows(sorted(result))
    daily_dir = output.parent / 'douyin-daily'
    daily_dir.mkdir(exist_ok=True)
    for quarter, records in quarters.items():
        raw = json.dumps(records, ensure_ascii=False, separators=(',', ':'), sort_keys=True).encode()
        (daily_dir / f'{quarter}.json.gz').write_bytes(gzip.compress(raw, mtime=0))
    print(f'{len(brands)} brands, {len(result)} brand-months')

if __name__ == '__main__':
    build(sys.argv[1:])
