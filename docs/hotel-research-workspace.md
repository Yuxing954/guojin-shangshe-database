# 酒店研究工作台

入口沿用 `company-database.html`，新增模块为 `scripts/hotel-research-workspace*`，旧版 `hotel-research*` 文件保持原样。

## 数据更新

1. 原公告或真实查询回执保存至 `data/companies/research/`，每个输入记录保留 `companyId,metric,period,periodBasis,unit,currency,scope,region,mode,basis,status,sourceId,reportUrl,pages,disclosedAt,formula`。未获取披露日、页码时留空，不用查询时间替代。
2. 新增/修订记录写入 `verified-inputs.json`。必须按返回字段确认单季或累计，不按查询措辞猜测；美股接口美元换算值不拼接人民币原报表。
3. 运行 `python scripts/build_hotel_research.py`，再运行 `python scripts/check_hotel_research.py`、`node --test tests/hotel-research.test.cjs tests/domestic-hotels.test.cjs`。
4. `workspace.json` 为本地构建和核验产物，不提交重复大文件。网站加载 `index.json` 和各公司 `*-verified.json`；旧公开底稿按原分片延迟加载。全库 SQLite 构建器继续遍历公开 JSON，无须新增数据库更新流程。工作流 `hotel-research.yml` 检查新数据并运行全库构建。
5. 浏览器检查四公司、多选、期间、金额单位、同比、源记录、CSV及刷新后的URL状态。正式站部署与本地检查分别记录。

## 口径

- 缺失与零分开，负基数不输出普通同比百分比。利润率由当期金额复算。
- 原始流量可以按同币种、范围、定义的累计差分；资产负债表不能差分，经营均值不能差分。
- 利润桥从毛利润开始，不重复加入营业收入或营业利润，保留未分配差额。毛利润、税前利润、分部利润不混加。
- 旧库预测159条不输出到新历史实际数据；未提供公开来源的内部模型历史记录亦不重新发布。
- 首旅有公开报告链接的底稿转录保留 `transcribed`，不等于本次重新逐项核验。默认只展示本次取证记录，用户可切换历史转录。
- Choice回执保留其展示精度，“本次取证”表示取得真实回执，不表示逐页核验公告。缺失项与未完成验收见 `quality.json`。

## 增量与修订

运行 `python scripts/update_hotel_research.py --input 新披露.json`。相同ID和内容重复导入不产生变化，同ID不同内容拒绝。修订用新ID和 `supersedes:[旧ID]` 明确替代，原输入仍保留。构建或核验失败会恢复原输入并重建上一版。预测仅写入独立 `valuation.json`，不得写入历史实际。

网页来源弹窗包含链接、日期、页码/网页定位、公式和输入ID；跨来源计算保留各来源ID。覆盖CSV列出各公司各指标近12季、近5年缺失。金额默认亿元，导出保留原始百万元及精度。EPS沿用基本/摊薄普通股定义，不自动换算ADS。

## 覆盖与验收

- 本次整理6,382条输入，生成11,919条已取证/计算记录，复用7,610条既有酒店经营记录；另可切换9,239条历史转录。合计不代表独立披露数量。
- 四家收入、归母净利润、毛利率、经营现金流均覆盖23Q4—26Q3；锦江/首旅核心财务从2019年起，华住/亚朵年度从2021年起。单项缺失以coverage.csv为准。
- 七个页签、同报告期四公司比较、单季/累计/年度/TTM、历史矩阵、来源、分部增量、归母与扣非差额、瀑布图、复制Excel、CSV及URL恢复已实现。
- 原模型和新增模型15项测试、结构检查、本地Edge 12项浏览器检查通过；包含四宽度、剪贴板TSV回读、无历史期间替代、分部增量、TTM和分页。本地首屏0.687秒，不等同公网性能。
- 数据检查0错误、281提示：261条旧底稿特殊期间、20项开店范围/转筹建勾稽差额。保留差额，未人为修平。原始来源重述冲突保存在historical-conflicts.json。
- 复用现有SQLite构建函数对9个实际数据文件创建14个视图，行数与integrity_check通过。全库本地构建受本地未下载的纪要索引限制；全库CI结果单独记录。

## 明确缺口

锦江季度独立直营损益和减亏未取得，不将区域利润替代；首旅未披露退出不按净开倒推。会员、直销、中央预订、成熟/新店、收费率、季度租赁现金支出和部分季度资产负债仍不完整。海外四家原有页面保留，本次新增七板块尚未接入海外公司。预测表为已取得的一致预期，未建立研究员私有预测模型。上述缺口不能称为全部验收通过。

仓库AGENTS引用的research-workspace.js、registry和components.html在本次main中不存在（存在于未合并的旧改版PR），因此沿用当前main的SiteData、SiteCharts和CompanyWorkspace接口；未合并或覆盖旧改版PR。
