# 国金商社研究工作台维护手册

## 页面和交互

工作台在 index.html。沿用行业数据、线上数据、宏观数据、重点公司、市场观点、实时行情六个栏目。产品菜单保留日报、日历、专题等入口。行业目录 boards.html?scope=industry 用关键词查板块和指标，点指标名进入专题，点折线进入工作台，点来源打开本地原表。关注和视图保存在本机浏览器，分享时复制页面链接，不会带出关注名单。

复用 site-shell.js 和 terminal.css。固定浅色，沿用系统中文字体及等宽数字。以标题、主数值、口径、来源时间分层，红涨绿跌配正负号。窄屏的长表格在内部滚动。一级导航在 760px 以下横排，上方保留产品和日报。打印产品保持原输出比例。

有期间和单位的序列优先调用 SiteCharts.drawPaired。保留 rows、period、value、change、unit、source、basis、changeUnit。自绘指标可向 SiteCharts.attach 传入包含 name、unit、rows 的 series，rows 为期间与读数对。chart-tools.js 取图表渲染前的数据，支持表格复制、两期差、历年同期与高清 PNG。仅有提示文本的老图只能还原图中读数。周、月、季度必须是同一频率才做历年同期。金额、客单价不跨币种相加。不同公司的原始报告期、币种与披露口径跟随记录。

## 实际来源和维护入口

|入口|原始依据和更新时点|处理方式|
|---|---|---|
|酒店|酒店之家周度、月末供给、假期及集团序列|周度导入使用 scripts/update_hotel_csv.py。总览客房数为 15 间以上含 15 间，OCC 同比为百分点。固定资产投资累计口径单列|
|免税|海南离岛、韩国免税月度、假期|scripts/update_dutyfree_monthly.py、import_korea_dutyfree.py、import_dutyfree_holidays.py。地区、币种、假期天数独立|
|旅游|国内旅游累计、出入境单季及目的地月度|scripts/update_domestic_tourism.py 和 import_tourism_workbooks.py。未披露季度断开|
|三峡游轮|月报、客流、船次及载客率|核录 data/tourism/three-gorges-cruises，CSV 与 JSON 同步，百分比和百分点分别保留|
|餐饮|国家统计局、品牌跟踪、协会及公司财报|需求来自行业和消费宏观底表。data/dining/observations.json 为品牌，supply.json 为协会和公司披露，data/history 为财务。期初加新开减关闭等于期末。定性同店保留原文，不转为点数。全国注册、注销、实际关店和独立租金仍缺可连续核验的全量序列|
|美团|商业分析家，按新证据追加|运行 python scripts/meituan_data.py --append revision.json。新版本只写变动月，每月字段必须完整，保留版本日、发布日期和原文。检查其他闪购加小象等于闪购。首页只收非预测月份，UE 区间不取均值|
|企业招聘|通联授权周度和自然月归集|scripts/update_recruitment.py，按周日归月。先检查重复周和缺周，再合并发布|
|黄金珠宝|上金所转引行情、限上零售与线上样本|update/gold_live.py 使用行情时点，休市保留最近有效值。限上金银珠宝与抖音分开列示|
|线上数据|抖音样本销售原表|按品牌和月份去重。总览只取全样本有效月，均价用总金额除以总销量，不平均各品牌均价|
|跨境电商|全国美元出口增速和样本公司年报|宏观背景与集团收入分列。全国出口不等同平台销售，年报仅相同币种比较|
|宏观、公司和研究|中美披露表、公司原始报表、市场观点和已发布日报|update/macro_due.py 管理窗口。工作台只引用正式日报和有效原文链接，完整内容与附件仍从业务页读取|

## 更新、检查及恢复

每项指标的编号、来源文件、历史期数、最近日期、更新方式、核验规则及计划路径见 refresh.html。以 data/refresh/status.json 的 rows、plans、files、changes 为准。文件提交日期不代表原始数据发布日期。公开站读取库内可发布的 CSV 和 JSON，不公开本机研究库或授权凭证。维护人员先按原数据通道完成取数与复核，再依次执行以下命令。

    python scripts/meituan_data.py --check
    python scripts/build_refresh_board.py
    python scripts/build_desk.py
    python scripts/check_desk.py
    python tests/test_refresh_board.py
    node --test tests/refresh-board.test.cjs tests/public-history.test.cjs tests/company-history.test.cjs
    node scripts/check-site.cjs

建表按指标与期间保留真实零，缺期空白，负数或零基期不计算相对增速。上期取自然相邻期。指标新增时登记生成逻辑、原表、单位和历史修订规则，先验证同口径再发布。改名需同步既有浏览器关注键。授权或人工来源未更新时保留旧值和原时点。

GitHub Actions 的 Build refresh board 在主分支数据变动、手动运行或北京时间每日 11:45 触发。校验通过才从最新主线重新生成两份索引，仅提交索引差异。若分支前进自动重建，最多三次。拒绝写入时核查权限，回退或重复时报错中止，修正来源或登记修订后重跑。成功后核对 Actions 中的检查和发布、主分支 SHA、Pages 实际内容与线上日期。该任务不代替 Wind、Choice、通联或用户工作簿授权采集。调度时间不是来源更新时间。

## 回归

静态服务从仓库根目录启动。tests/desk.browser.py、sector-pulse.browser.py、chart-tools.browser.py、meituan.browser.py 接受本地 URL。dining-research.browser.py 再传截图目录。更新看板测试 refresh-board.browser.py 自带静态服务，可通过 PLAYWRIGHT_CHANNEL 指定已安装的浏览器。新样本、版本和历史修订应保留旧数据并加入对应数值断言。
