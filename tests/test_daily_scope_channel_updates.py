import sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from daily_scope import sector_for,is_ecommerce_topic

class ChannelUpdates(unittest.TestCase):
 def test_tourism_toy_fair_and_passenger_airlines(self):
  for title in ['天目湖&三特索道：暑期经营承压','航空：航司控班保价，票价上升','宋城演艺2026年三季报简评']:
   self.assertEqual(sector_for(title),'酒店旅游')
  for title in ['从CTE玩具展看趋势','报喜鸟26Q3业绩','李宁20261026.pdf']:
   self.assertEqual(sector_for(title),'零售与消费出海')
 def test_generic_consumer_weekly(self):
  self.assertEqual(sector_for('周末好～更新一下我们的推荐标的：','行动教育 百胜中国 周大福 名创优品'), '商社综合')
  self.assertIsNone(sector_for('周末好～更新一下我们的推荐标的：','半导体 人工智能'))
  self.assertEqual(sector_for('周观点：26Q3比音勒芬业绩超预期，新澳利润高增','安踏 特步经营'), '零售与消费出海')
 def test_named_consumer_brands(self):
  self.assertEqual(sector_for('运动服饰行业-Neutral'),'零售与消费出海')
  self.assertEqual(sector_for('【天风商社】力盛体育：赛事收入增长'),'酒店旅游')
  self.assertIsNone(sector_for('盈趣科技：电子烟模组及智能控制部件增长'))
  self.assertEqual(sector_for('欧莱雅26Q3业绩'),'零售与消费出海')
  self.assertEqual(sector_for('特步26Q3运营数据电话会'),'零售与消费出海')
  self.assertEqual(sector_for('六福集团20261023.pdf'),'黄金珠宝')
 def test_social_retail(self):
  self.assertEqual(sector_for('【国金商社】9月社零：总量边际回暖，结构分化'),'零售与消费出海')
 def test_beauty_channel_not_platform(self):
  title='【国海商社】美护双11抖音&天猫数据跟踪261018'
  self.assertFalse(is_ecommerce_topic(title))
  self.assertEqual(sector_for(title),'零售与消费出海')
  self.assertIsNone(sector_for('【商社】天猫平台电商投资观点'))
 def test_brand_and_generic_beauty_tracker(self):
  self.assertEqual(sector_for('周观点：双11大促揭幕，珀莱雅销售更新'),'零售与消费出海')
  self.assertEqual(sector_for('双11大促跟踪：首日预售偏弱','珀莱雅 毛戈平 玉泽 佰草集'),'零售与消费出海')
  self.assertIsNone(sector_for('双11大促跟踪：平台经营','阿里巴巴 京东 拼多多'))
 def test_airline_not_manufacturing(self):
  self.assertEqual(sector_for('9月各航司供需持续恢复'),'酒店旅游')
  self.assertEqual(sector_for('航空：基本面向好，把握底部布局油价下跌期权','客座率与国内含油票价'), '酒店旅游')
  self.assertEqual(sector_for('航空出行日度跟踪','旅客运输量、客运航班量、票价'), '酒店旅游')
  self.assertIsNone(sector_for('飞亚达：人形机器人减速器与液冷','公司仍经营手表业务'))
  self.assertIsNone(sector_for('航空发动机经营数据'))

class SnackRetailScopeTests(unittest.TestCase):
    def test_snack_retail_is_not_food_manufacturing(self):
        self.assertEqual(sector_for('万辰集团跌超7%20261019', '量贩龙头同店和新店爬坡'), '零售与消费出海')
        self.assertIsNone(sector_for('保龄宝代糖需求更新', '餐饮客户订单增长'))

if __name__=='__main__':unittest.main()



class RetailCoverageRegressionTests(unittest.TestCase):
 def test_retail_operators_and_own_brand_channel_updates(self):
  for title in ('滔搏发布FY27财年中报','孩子王2026Q3经营更新','博士眼镜26Q3业绩点评','比音勒芬天猫双十一首阶段销售','SNOWPEAK前滩门店调研'):
   self.assertEqual(sector_for(title),'零售与消费出海')
  self.assertEqual(sector_for('中青旅2026年三季报点评'),'酒店旅游')
  self.assertIsNone(sector_for('天猫双十一平台竞争格局'))
  self.assertIsNone(sector_for('电子制造行业：零售客户拓展'))

class ManufacturingScopeRegressionTests(unittest.TestCase):
 def test_incidental_consumer_words_do_not_include_manufacturers(self):
  for title in ('【祥源新材】机器人材料与旅游客户','【国金食饮】海天味业：餐饮需求走弱','【方正轻工】晨光股份：零售大店延续增长'):
   self.assertIsNone(sector_for(title))

class SportsBrandScopeRegressionTests(unittest.TestCase):
 def test_adidas_brand_operations_are_consumer_retail(self):
  self.assertEqual(sector_for('阿迪达斯26Q3业绩：收入利润增长'),'零售与消费出海')
  self.assertIsNone(sector_for('机器人代工业务更新','阿迪达斯为其客户'))

class HistoricalBackfillScopeTests(unittest.TestCase):
 def test_brand_and_consumer_recovery(self):
  self.assertEqual(sector_for('【浙商轻工】潮玩观察员：海外潮玩龙头最新业绩一览'),'零售与消费出海')
  self.assertEqual(sector_for('On Running 3Q26 业绩后Callback要点'),'零售与消费出海')
  self.assertEqual(sector_for('周末好，本周时事多，再次推荐关注商社高增长与高分红标的。','行动教育 百胜中国 首旅酒店'),'商社综合')
  self.assertEqual(sector_for('周观点：双11顺利收官，珀莱雅卫冕天猫GMV排名第一20261115'),'零售与消费出海')
  self.assertIsNone(sector_for('10月数据更新','仓储自动化 海外家居代工'))
  self.assertIsNone(sector_for('【华鑫汽车&机器人】再call飞亚达：对标本体减速器龙头'))

 def test_attachment_scope_without_payload_inspection(self):
  from build_daily_resource_list import allowed_attachment
  for name in ('运动鞋服终端交流20261114.mp3','2026年双11淘天美妆复盘20261113.mp3','美国经济：能源价格冲击还有多少会传导至消费价格？.pdf'):
   self.assertTrue(allowed_attachment({'name':name,'sectors':[]}))
  self.assertFalse(allowed_attachment({'name':'爱美客：收入与利润承压.pdf','sectors':['retail']}))
