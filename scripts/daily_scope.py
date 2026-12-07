"""Conservative candidate scope; editorial review is still required."""
import re
SECTORS={
 '酒店旅游':('酒店','旅游','文旅','游轮','邮轮','冰雪大世界','雪假','景区','免签','华住','锦江','首旅','亚朵','携程','同程','祥源','丽江股份','峨眉山','九华','冬航季','航季时刻','机场','客运航班','出入境'),
 '免税':('免税','中免','海旅'),
 '餐饮茶饮':('餐饮','茶饮','海底捞','九毛九','太二','小菜园','绿茶','百胜','蜜雪','古茗','茶百道','沪上阿姨','瑞幸','星巴克'),
 '黄金珠宝':('珠宝','老铺黄金','周大福','周大生','老凤祥','潮宏基','金六福'),
 '零售与消费出海':('零售','社零','社会消费品','商超','万辰集团','零食量贩','量贩零食','泡泡玛特','名创优品','永辉','东百','飞亚达','小商品城','布鲁可','潮玩动漫','拼搭玩具','乐高','LVMH','奢侈品','化妆品','美妆','美护','润本股份','珀莱雅','毛戈平','上美股份','上海家化','贝泰妮','巨子生物','爱美客','华熙生物','丸美生物','林清轩','水羊股份','福瑞达','锦波生物','思摩尔','中烟香港','烟草','电子烟','361度'),
 '教育人服':('教育','新东方','好未来','科德','传智','人力资源','人服','科锐','北京人力')}
EXCLUDE=re.compile(r'白酒|酒企|茅台|五粮液|乳制品|调味品|食品饮料|食饮周观点|食品周报|代糖需求|保龄宝|医药|医疗|药店|GPU|半导体|造纸|轻工.*周|消费建材|建材建筑')
ECOMMERCE=re.compile(r'东方甄选|美团|阿里巴巴|淘天|淘宝|天猫|京东|拼多多|唯品会|跨境电商|安克|赛维|华凯易佰|吉宏|致欧|SHEIN|Temu|Amazon|亚马逊',re.I)
RETAIL_CHANNEL_EXCEPTIONS=('泡泡玛特','名创优品','永辉','中免','老铺黄金','周大福')
def is_ecommerce_topic(title):
 # A beauty-brand/channel tracker is not a platform-industry investment view.
 subject=re.sub(r'【[^】]*】','',title).strip()
 if re.match(r'(?:美护|美妆|化妆品).*双11.*(?:抖音|天猫).*数据跟踪',subject):return False
 if re.search(r'美妆双(?:11|十一)\s*(?:淘天|天猫)数据复盘',subject):return False
 if '比音勒芬' in subject and '双十一' in subject:return False
 if re.match(r'周观点[:：]双11顺利收官，珀莱雅卫冕天猫GMV排名第一',subject):return False
 if re.match(r'2026年双11淘天美妆复盘',subject):return False
 if ECOMMERCE.search(title):return True
 return '电商' in title and not any(x in title for x in RETAIL_CHANNEL_EXCEPTIONS)

def title_for(title,body=''):
 # Incremental CSV titles may be shortened; the stored body's first line is intact.
 if re.search(r'(?:\.{3}|…)$',title.strip()):
  first=next((x.strip() for x in body.splitlines() if x.strip()),'')
  if '\n' in title and title.splitlines()[0].strip()==first:return first
  prefix=re.sub(r'(?:\.{3}|…)$','',title.strip())
  if first.startswith(prefix):return first
 return title

def published_for(row):return row.get('原始发布时间') or row.get('时间')

def substantive_segment(title,body):
 # A concise company event can carry more information than a long invitation.
 text=body.strip()
 # A short earnings-revision note can add a driver without repeating numbers.
 if len(text)>=40 and sector_for(title,body) and re.search(r'(?:暂不|维持|上调|下调|修改).{0,8}(?:盈利|利润|业绩).{0,4}(?:预期|预测)',text) and re.search(r'折扣|毛利|返利|同店|成本|收入|订单',text):return True
 return len(text)>=80 or (len(text)>=40 and bool(sector_for(title,body)) and bool(re.search(r'\d+(?:\.\d+)?\s*(?:%|亿|万|家|港元|美元|元)',text)) and bool(re.search(r'减持|增持|回购|经营|收入|利润|门店|GMV',text,re.I)))

def sector_for(title,body=''):
 if title=='观点更新' and all(x in body for x in ('航空','票价','燃油附加费')):return '酒店旅游'
 if '出行链' in title and '秋假' in title and all(x in body for x in ('出游','景区')):return '酒店旅游'
 if '珠免集团' in title and not EXCLUDE.search(title):return '免税'
 if re.search(r'高端商场|德基广场',title) and not EXCLUDE.search(title):return '零售与消费出海'
 if re.search(r'\bBOS{1,2}D?\s*直聘',title,re.I) and not EXCLUDE.search(title):return '教育人服'
 if '锦江航运' in title or re.search(r'集装箱|航线运价',title):return None  # Container shipping, not hotel/travel operations.
 if re.match(r'\d{1,2}月\d{1,2}日复盘笔记',title) and sum(x in body for x in ('AI','家电','电力设备','传媒','算力'))>=2:return None  # Broad market recap dominated by excluded sectors.
 if '西锐' in title and ('飞机' in body or '空中奢侈品' in title):return None  # Aircraft manufacturing, not passenger travel.
 if '汉朔科技' in title:return None  # Retail technology supplier, not retail operations.
 if re.search(r'Tapestry|Coach|明月镜片',title,re.I):return '零售与消费出海'
 if re.search(r'银河娱乐|永利澳门',title):return '酒店旅游'
 if re.search(r'重点推荐【毛戈平】【安克创新】【菜百股份】',title) and '线上双十一' in body:return '零售与消费出海'
 if '出口中宏观数据跟踪' in title and 'Costco零售额' in body:return '零售与消费出海'
 if title.startswith('自美伊冲突以来') and '航空淡季' in body and '春运' in body:return '酒店旅游'
 if re.search(r'Expedia|Ralph\s+Lauren|健身房模式解构|鸣鸣很忙',title,re.I):return '酒店旅游' if 'Expedia' in title else '零售与消费出海'
 if re.search(r'国金商社.*Q3业绩验证逻辑.*酒店',title):return '酒店旅游'
 if re.search(r'社服板块26Q3业绩表现|社服零售行业三季报综述',title) and sum(x in body for x in ('酒店','免税','教育','餐饮'))>=3:return '商社综合'
 if re.search(r'纺织服装行业2027年投资策略|三季报高端服饰表现亮眼',title):return '零售与消费出海'
 if '10月经济前瞻' in title and '预计10月社零' in body:return '商社综合'
 if '关注航空左侧机会' in title and '客座率' in body and '票价' in body:return '酒店旅游'
 if title.startswith('航空及跨境物流三季报总结') and '春秋航空' in body:return '酒店旅游'
 if re.match(r'航空三季报总结[:：]',title) and all(x in body for x in ('春秋航空','国内线票价','航油成本')):return '酒店旅游'
 if '兰生股份调研要点' in title and all(x in body for x in ('会展','马拉松')):return '酒店旅游'
 if re.match(r'\d{1,2}月美国CPI[:：]',title) and all(x in body for x in ('核心CPI','租金','居住服务')):return '消费宏观'
 if '恒科大涨' in title and '阿里巴巴' in body and '美团' in body:return None
 if '关注航空左侧机会' in title and '春秋' in body and '航油成本' in body:return '酒店旅游'
 # Research team names do not determine sector; remove bracketed broker headings.
 subject=re.sub(r'【[^】]*(?:食饮|传媒|轻工|商社|消费|纺织服装珠宝|纺服)[^】]*】','',title_for(title,body))
 if re.match(r'#?\s*双11总结\s*纺织服装行业',subject) and all(x in body for x in ('高端阵营','安踏','李宁','波司登')):return '零售与消费出海'
 if EXCLUDE.search(subject) or is_ecommerce_topic(subject) or re.search(r'航空照明|航空航天|航空发动机|航材制造',subject):return None
 if '飞亚达' in subject and re.search(r'灵巧手|机器人(?:精密结构件|减速器)|对标本体减速器',subject):return None
 if re.search(r'雅诗兰黛|登康口腔|新鲜零食（散装山姆）',subject):return '零售与消费出海'
 # Component/contract electronics manufacturing is outside consumer operations.
 if any(x in subject for x in ('盈趣科技','电子制造行业','祥源新材','海天味业','晨光股份')):return None
 if re.search(r'力盛体育|中青旅|京沪高铁|长白山',subject):return '酒店旅游'
 if re.search(r'滔搏|比音勒芬|地素时尚|歌力思|孩子王|朗姿股份|博士眼镜|SNOWPEAK|诺斯贝尔',subject,re.I):return '零售与消费出海'
 if '长江传媒' in subject and '教材教辅' in body:return '教育人服'
 if '消费板块基金重仓梳理' in subject:return '商社综合'
 if re.search(r'运动服饰行业|运动鞋服终端交流|\bOn\s+Running\b|潮玩观察员[:：].*海外潮玩',subject,re.I):return '零售与消费出海'
 if re.search(r'天目湖|三特索道|宋城演艺|李宁|报喜鸟|CTE(?:潮玩|玩具)展',subject):return '酒店旅游' if re.search(r'天目湖|三特索道|宋城演艺',subject) else '零售与消费出海'
 if re.search(r'航空[:：].*航司控班保价',subject):return '酒店旅游'
 if re.search(r'航空出行日度跟踪',subject) and all(x in body for x in ('旅客运输量','客运航班量','票价')):return '酒店旅游'
 if re.search(r'航空.*(?:油价下跌期权|油价回调.*看涨期权)',subject) and all(x in body for x in ('客座率','票价')):return '酒店旅游'
 # Geographic fieldwork can have a generic title; require explicit duty-free
 # business in the body rather than matching incidental sector mentions broadly.
 if re.search(r'海南.*(?:调研|渠道|反馈)',subject) and re.search(r'离岛免税|免税|中免',body):return '免税'
 if '商社板块' in subject and re.search(r'教育|酒店|免税|餐饮|零售',body):return '商社综合'
 if re.match(r'周末好.*推荐标的',subject) and sum(x in body for x in ('行动教育','百胜中国','周大福','名创优品','东百集团'))>=3:return '商社综合'
 if re.match(r'周末好.*关注商社高增长与高分红标的',subject) and sum(x in body for x in ('行动教育','百胜中国','周大福','名创优品','首旅酒店'))>=3:return '商社综合'
 if re.match(r'产业景气高频跟踪',re.sub(r'^【国金研究】','',subject)) and all(x in body for x in ('酒店：','RevPAR','酒店预订')):return '酒店旅游'
 if '左侧布局航空' in subject and all(x in body for x in ('国内线航班量','裸票价','春秋航空')):return '酒店旅游'
 if subject.strip()=='10月数据更新' and sum(x in body for x in ('【海澜之家】','【森马服饰】','【地素时尚】','【歌力思】'))>=3:return '零售与消费出海'
 if subject.startswith('周度更新：外销成本压力') and all(x in body for x in ('中烟香港公告重续','烟叶进口','卷烟出口')):return '零售与消费出海'

 if re.match(r'周观点[:：].*比音勒芬',subject) and re.search(r'安踏.*特步',body):return '零售与消费出海'
 if re.match(r'双11大促跟踪',subject) and sum(x in body for x in ('珀莱雅','毛戈平','上海家化','润本','玉泽','佰草集'))>=3:return '零售与消费出海'
 if re.search(r'航司.*(?:供需|经营数据|客座率|客运|运力)',subject):return '酒店旅游'
 if re.search(r'航空.*(?:经营数据|客座率|客运|运力)',subject):return '酒店旅游'
 if '六福集团' in subject:return '黄金珠宝'
 if re.search(r'IQOS|ZYN|菲利普莫里斯|安踏体育|特步|欧莱雅|阿迪达斯|Adidas',subject,re.I):return '零售与消费出海'
 for sector,terms in SECTORS.items():
  if any(t in subject for t in terms):return sector
 return None
