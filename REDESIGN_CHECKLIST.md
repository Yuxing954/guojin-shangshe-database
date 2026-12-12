# 固定浅色发布版

2026-12-12，按发布指示固定为浅色，移除外观运行脚本及桌面、手机选择器。合入主分支 1c147e2 后沿用市场观点与旧链接回退，工作台和更新看板排除已下线文库。日报以正式索引和 onepage 稿为准。复验浏览器深色偏好下的浅色呈现、工作台、市场观点、宏观与酒店集团。下方是合并前预览记录，其中深色、旧入口、旧数据量和合并冲突仅描述原预览。

# 国金商社数据库 · PR 308 改版验收

## 范围与结论

2026-12-12，原版 b7a69fd，改版 7bce85a、f388510。目标仅为原草稿 PR 的预览分支。未更改生产站。
保留六个业务栏目。工作台通过品牌和独立入口访问。全站使用系统字体、等宽数字、低饱和蓝 #215d91、背景 #f5f7fb、独立深色变量与 15px 面板圆角。打印页保留原稿。脚本按用户外观和系统外观联动同源内嵌页，传统颜色适配依赖支持 light-dark 的浏览器。

- 41/41 顶层 HTML 入口（含重定向），共 123 组 URL。39 个入口文件有差异，companies 和 consumption-macro 透传到目标页。621 次最终渲染均无未捕获脚本异常、站内 HTTP 错误或文档横向超宽。并发加载曾报依赖未定义，串行重开问题页后通过。未做真实公网弱网保证。
- 桌面 1440×900 和手机 390×844 各跑明暗两种，前 43 组再跑 768×1024、1024×860、1920×1080 浅色。Edge 浏览器，默认缩放。截图按序号保存在本地交付目录，before 为上版，after 为改版。前 12 组另有桌面全页。截图不是每个按钮的验收凭据。
- 原版、改版分别跑 56 套浏览器脚本，均 38 套通过、18 套未通过。按脚本计算通过率 67.9%。个别失败位置发生变化。部分渲染超时已单独复跑。新增 desk.browser.py 单列通过，含失败重试、九类曲线、关注比较、导出、原文、手机、日历及 CAGR。
- 隔离检出后，按更新工作流先生成两份索引再跑测试。Node 178/178、更新看板 Python 5/5 通过。原始快照直接执行时，新旧版各有一次清单哈希断言失败，重建后消失。scripts/check-site.cjs 校验 41 个入口及资源顺序。data 子树 7fdd03b8d098c07041a761bed003e566efe50a8f 未改动。未逐条审计供应商原始披露。
- GitHub 主分支同期有下线纪要文库和检索的提交 a892150，与本任务保留功能的要求冲突。合并模拟显示 35 个冲突文件。保持草稿隔离，不发布，不恢复生产站的已下线入口。需要在确定研究功能的上线范围后解决冲突并重跑远端 CI。
- 未穷尽本地研究库全部原件、所有历史提交或全部筛选组合。尚不能给出全站产品验收通过的结论。

## 实测性能

独立无缓存 Edge 上下文，1440 宽，禁用外部请求，三轮中位数。FCP 单位 ms，资源含同源内嵌页，取 DOM 就绪后 1.7 秒累计 KiB，节点为同一时点。旧首页跳酒店，入口内容不同。目录增加期间读取，深色适配、搜索有额外成本，部分页面首绘变慢。

|页面|旧 FCP|新 FCP|旧 KiB|新 KiB|旧节点|新节点|
|---|---:|---:|---:|---:|---:|---:|
|index.html|164|92|9532|1017|12766|2599|
|research.html|88|92|20760|1535|232|341|
|company-history.html?mode=market|76|84|802|821|15686|931|
|macro.html?view=indicators|264|164|2622|2641|691|701|
|online.html|80|84|901|920|1375|1387|
|boards.html?scope=industry|60|100|212|352|169|181|
|quotes.html|88|124|565|584|1377|1388|

## 功能与数据核验

- 工作台索引由 scripts/build_desk.py 从 PR 快照提取，九组行业 36 条指标、79 家跟踪公司、247 条研究资料。行情区分报价和快照。行业涨跌为覆盖的 A 股样本等权表现，估值为正 PE 样本中位数及有效历史日期分位。缺少获准使用的正式行业指数，不能当作交易所或申万板块指数。
- 观点取自有国金商社署名的现有资料并关联原文。日报有空正文和缺档，含 2026-11-16 文件问题，工作台只列可读条目。航班、铁路、景区、调研预约及策略会等没有完整可核对的数据序列或日程，需取得有期间、单位和来源的记录后扩充。未自行编造结论、盈利预测或分红承诺。
- 专项实测覆盖首页 503 重试、空检索、九组指标、跨页导出、两家公司对比、原文返回、深色和手机、均价及 2022 到 2025 年复合增速复算。公司历史每组 60 期，筛选全量可导出。各表按自身数据提供适用频率，未全部扩展至四种频率、全部增速和排序。
- 314b89a 修复首次绘制后再替换宏观图的问题。复验 7 组宏观路径和 6 套关联脚本。site-charts 前 10 个入口的悬停、固定、关闭和手机边界通过，随后在旧消费宏观入口超时。其余 5 套通过。既有断言未调整。
- 只核验本地预览和隔离构建，未运行生产抓取、外部行情全时段、日报推送或 Pages 发布。上线需确定研究范围、处理冲突、更新数据和索引、复核外部源、远端 CI 和真机。未穷尽历史代码、依赖与旧样式清理。

## 未通过的浏览器脚本

两版失败脚本名称相同，失败阶段并非完全相同。保留原检查，需按现有入口复核后再迁移定位。

|脚本|阻塞和复验范围|
|---|---|
|chart-defaults、chart-period|OCC 标注文本及宏观默认月频与预期季度不符，需按频率核验。|
|company-empty、company-multiselect、company-workspace|原公司工作区及选中项定位失败，复核空态、增删对比对象。|
|consumption-macro、site-charts|旧消费宏观入口跳转，旧导航和图控件不存在，复验目标页筛选与导出。|
|gold-integration、industry-panels、sectors|原黄金标签、行业数及内容节点与目录不一致，黄金深链已打开。|
|hotel-weekly-product|原推荐入口超时，未恢复取消的快捷入口，产品页仍可打开。|
|quotes-workbench、quotes-loading|预期 74 与当前 75 不同，需复核名单变化和加载流程。|
|site-industry-design、site-macro-design、site-subnav、site-unification|旧间距和导航项数，需按最终架构复验。|
|site-install|应用安装控件断言失败，安装流程未通过验收。|

## 逐页记录

表中为打开的 URL，旧链接可能跳转或回到默认视图。编号对应交付包 after/编号-1440-light.png，before 同理。渲染覆盖 123/123。测试列按关联模块列出，不能推断该页全部操作通过。适配表示复用公共组件或原有功能，未逐页重写业务逻辑。

|一级模块|页面及原有功能|路由|问题|本轮处理|开发|关联功能测试|浏览器渲染|截图|遗留|
|---|---|---|---|---|---|---|---|---|---|
|工作台|研究工作台 · 刷新行情、行业表现与估值|`index.html`|旧入口直接进入酒店|市场、行业、署名原文、公司、日历与监控|已开发|desk 通过|7/7|000|样本非官方指数|
|行业数据|行业目录|`boards.html?scope=industry`|目录缺少期间|搜索和各板块期间，悬停显示统计来源|已开发|site-views 通过|7/7|001|行业及图表旧检查|
|线上数据|抖音品牌销售 · 月度、全部品类|`online.html`|查看均价须二次筛选|点击或按键切换趋势，均价及同比导出|已开发|desk 通过|7/7|002|仅覆盖样本|
|宏观数据|中国指标 · 重试读取、核心概览|`macro.html?view=indicators&country=CN`|数据点缺口径，重复重绘|中美卡片、逐点来源、频率、宽度变化重绘|已开发|macro-dashboard 通过|7/7|003|频率及旧消费入口|
|重点公司|公司目录|`boards.html?scope=companies`|目录缺少期间|搜索和各板块期间，悬停显示统计来源|已开发|site-views 通过|7/7|004|旧对比流程|
|观点纪要|观点纪要 · 观点摘要、板块观点|`research.html`|空摘要与纪要首次读取重|默认回到有内容的板块、按需读纪要、原文深链|已开发|research-minutes 通过|7/7|005|上线范围冲突|
|实时行情|股票行情 · 股票行情、黄金价格|`quotes.html`|跨页查公司困难|报价复用、公司财报、行业链接，保留报价时点|已开发|quotes-workbench 未通过|7/7|006|样本数与外部报价|
|行业数据|酒店经营概览 · 酒店、旅游|`industry.html?panelSector=hotel#hotel`|长页图表查找与口径分散|本页定位、同周与分档来源、主题联动|适配|industry-loading 通过|7/7|007|行业及图表旧检查|
|重点公司|国内酒店同业 · 切换公司 ▾、对比公司|`company-database.html`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|7/7|008|旧对比流程|
|数据管理|更新看板 · 刷新状态、导出清单|`refresh.html`|状态入口分散|工作台状态分流、更新历史、来源和主题|已开发|refresh-board 通过|7/7|009|未实跑生产任务|
|重点公司|公司历史库 · 历史财报、行情估值|`company-history.html`|长表一次生成全部列|60 期分组、跨页复制与导出、三年复合增速|已开发|desk 通过|7/7|010|旧对比流程|
|宏观数据|美国指标 · 重试读取、核心概览|`macro.html?view=indicators&country=US`|数据点缺口径，重复重绘|中美卡片、逐点来源、频率、宽度变化重绘|已开发|macro-dashboard 通过|7/7|011|频率及旧消费入口|
|实时行情|原公司入口 · 股票行情、黄金价格|`companies.html`|跨页查公司困难|报价复用、公司财报、行业链接，保留报价时点|沿用跳转|quotes-workbench 未通过|7/7|012|样本数与外部报价|
|宏观数据|原消费入口 · 核心概览、全部指标|`consumption-macro.html`|数据点缺口径，重复重绘|中美卡片、逐点来源、频率、宽度变化重绘|沿用跳转|macro-dashboard 通过|7/7|013|频率及旧消费入口|
|研究产品|消费月报 · 2026年10月、近1年|`consumption-monthly-product.html`|预览页与导航配色割裂|保留原导出纸面，导航、外观和页内定位|适配|retail-monthly 通过|7/7|014|印刷版另验|
|研究产品|CPI月报 · 2026年10月、近1年|`cpi-monthly-product.html`|预览页与导航配色割裂|保留原导出纸面，导航、外观和页内定位|适配|retail-monthly 通过|7/7|015|印刷版另验|
|行业数据|三峡游轮 · 导出当前、运行总览|`cruise-dashboard.html`|图表口径不易追溯|提示框携带来源与当月或累计范围|适配|cruise 通过|7/7|016|行业及图表旧检查|
|研究工具|日报 · 日报日期、复制正文|`daily.html`|跨页切换后定位困难|全文资源检索、页内定位、收藏与暗色|适配|site-views 通过|7/7|017|外部源另验|
|研究工具|数据浏览器 · 酒店板块跟踪数据、免税板块跟踪数据|`dashboard.html`|跨页切换后定位困难|全文资源检索、页内定位、收藏与暗色|适配|site-views 通过|7/7|018|外部源另验|
|研究工具|数据来源与说明 · 6条来源|`data-notes.html`|跨页切换后定位困难|全文资源检索、页内定位、收藏与暗色|适配|site-views 通过|7/7|019|外部源另验|
|研究工具|二维码 · 下载二维码|`database-qr.html`|返回路径不清|工作台返回、保留下载与扫码图对比度|适配|database-qr 通过|7/7|020|外部源另验|
|行业数据|连锁餐饮 · 导出当前 CSV、业态|`dining.html`|精确数值与定性混排|按业态及年份抽取同品牌同口径的单月数值绘图|已开发|dining 通过|7/7|021|行业及图表旧检查|
|研究产品|红利资产 · 2026-12-09、全部行业|`dividend-product.html`|操作和纸面阅读混杂|区分主题控件与打印、产品跳转|适配| 未单测|7/7|022|印刷版另验|
|重点公司|国内酒店旧链接 · 切换公司 ▾、对比公司|`domestic-hotel-comparison.html`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|沿用跳转|domestic-hotels 通过|7/7|023|旧对比流程|
|行业数据|海南免税|`dutyfree-dashboard.html`|地区与假期数据易混|入口期间、韩免来源、筛选后图表联动|适配|dutyfree-refresh 通过|7/7|024|行业及图表旧检查|
|研究日历|财报日历 · 财报、重要数据|`earnings.html`|事件入口分离|首页合并视图与日期跳转、保留完整日历|适配|earnings-calendar 通过|7/7|025|未披露事件缺失|
|研究产品|原PE产品 · 2026-12-09、全部行业|`forecast-pe-product.html`|操作和纸面阅读混杂|区分主题控件与打印、产品跳转|沿用跳转| 未单测|7/7|026|印刷版另验|
|行业数据|黄金珠宝 · 酒店、旅游|`gold-jewelry.html`|旧链接被送往酒店|恢复黄金面板、保留原深链与取数|已开发|gold-integration 未通过|7/7|027|行业及图表旧检查|
|行业数据|酒店周度 · 经营概览、月度数据|`hotel-dashboard.html`|长页图表查找与口径分散|本页定位、同周与分档来源、主题联动|适配|industry-loading 通过|7/7|028|行业及图表旧检查|
|行业数据|酒店集团 · 2026-11-30 — 2026-12-06、下载数据|`hotel-groups.html`|嵌套图表定位难|内嵌主题与快捷定位、保留来源及导出|适配|hotel-groups 通过|7/7|029|行业及图表旧检查|
|行业数据|假期数据 · 国庆、酒店档位|`hotel-holiday-dashboard.html`|节假日长页定位难|页内查找和内嵌主题同步|适配|industry-design-language 通过|7/7|030|行业及图表旧检查|
|研究产品|酒店周报 · 26W49 · 2026-12-06、近3个月|`hotel-weekly-product.html`|打印和浏览两种场景|主题切换、保留产品原印刷样式|适配|hotel-weekly-product 未通过|7/7|031|印刷版另验|
|行业数据|美团 · 测算及预测、26M10|`meituan.html`|测算与预测需区分|首页仅取非预测月份，原页保留预测|适配|industry-loading 通过|7/7|032|行业及图表旧检查|
|宏观数据|全国社零 · 2026年10月、当月|`national-retail.html`|长表在窄屏阅读困难|主题、表格滚动、联动专题产品|适配|regional-retail 通过|7/7|033|频率及旧消费入口|
|重点公司|海外酒店旧链接 · 切换公司 ▾、对比公司|`overseas-hotel-comparison.html`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|沿用跳转|overseas-hotels 通过|7/7|034|旧对比流程|
|重点公司|海外酒店同业 · 切换公司 ▾、对比公司|`overseas-hotels.html`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|7/7|035|旧对比流程|
|重点公司|原出海入口 · 历史财报、行情估值|`overseas.html`|长表一次生成全部列|60 期分组、跨页复制与导出、三年复合增速|沿用跳转|desk 通过|7/7|036|旧对比流程|
|行业数据|企业招聘 · 全部年份、近12个月|`recruitment.html`|口径不易追溯|图表来源与周频合并标签，目录期间|适配|recruitment-charts 通过|7/7|037|行业及图表旧检查|
|宏观数据|地方社零 · 城市分线、京沪拆解|`regional-retail.html`|长表在窄屏阅读困难|主题、表格滚动、联动专题产品|适配|regional-retail 通过|7/7|038|频率及旧消费入口|
|研究产品|社零月报 · 2026年10月、近1年|`retail-monthly-product.html`|预览页与导航配色割裂|保留原导出纸面，导航、外观和页内定位|适配|retail-monthly 通过|7/7|039|印刷版另验|
|研究工具|站内搜索 · 搜索、全部|`search.html`|跨页切换后定位困难|全文资源检索、页内定位、收藏与暗色|已开发|site-views 通过|7/7|040|外部源另验|
|研究工具|投研工具|`tools.html`|跨页切换后定位困难|全文资源检索、页内定位、收藏与暗色|适配|site-views 通过|7/7|041|外部源另验|
|行业数据|旅游数据 · 导出当前 CSV、国内游|`travel-dashboard.html`|入境和出境来源不同|按图显示来源，保留细项筛选和下载|适配|travel 通过|7/7|042|行业及图表旧检查|
|行业数据|国内旅游 · 酒店、旅游|`industry.html?panelSector=travel#travel`|入境和出境来源不同|按图显示来源，保留细项筛选和下载|适配|travel 通过|4/4|043|行业及图表旧检查|
|行业数据|三峡游轮·嵌入 · 酒店、旅游|`industry.html?panelSector=tourism#tourism`|图表口径不易追溯|提示框携带来源与当月或累计范围|适配|cruise 通过|4/4|044|行业及图表旧检查|
|行业数据|免税·嵌入 · 酒店、旅游|`industry.html?panelSector=dutyfree#dutyfree`|地区与假期数据易混|入口期间、韩免来源、筛选后图表联动|适配|dutyfree-refresh 通过|4/4|045|行业及图表旧检查|
|行业数据|餐饮·嵌入 · 酒店、旅游|`industry.html?panelSector=dining#dining`|精确数值与定性混排|按业态及年份抽取同品牌同口径的单月数值绘图|适配|dining 通过|4/4|046|行业及图表旧检查|
|行业数据|美团·嵌入 · 酒店、旅游|`industry.html?panelSector=meituan#meituan`|测算与预测需区分|首页仅取非预测月份，原页保留预测|适配|industry-loading 通过|4/4|047|行业及图表旧检查|
|行业数据|招聘·嵌入 · 酒店、旅游|`industry.html?panelSector=recruitment#recruitment`|口径不易追溯|图表来源与周频合并标签，目录期间|适配|recruitment-charts 通过|4/4|048|行业及图表旧检查|
|行业数据|酒店月度 · 经营概览、月度数据|`hotel-dashboard.html#view=monthly`|长页图表查找与口径分散|本页定位、同周与分档来源、主题联动|适配|industry-loading 通过|4/4|049|行业及图表旧检查|
|行业数据|酒店供给 · 经营概览、月度数据|`hotel-dashboard.html#view=structure`|多指标与长表切换|页内定位、统一配色与内嵌交互|适配|hotel-supply-breakdown 通过|4/4|050|行业及图表旧检查|
|行业数据|城市对比 · 经营概览、月度数据|`hotel-dashboard.html#view=cities`|多指标与长表切换|页内定位、统一配色与内嵌交互|适配|hotel-cities 通过|4/4|051|行业及图表旧检查|
|行业数据|饭店协会 · 经营概览、月度数据|`hotel-dashboard.html#view=annual`|多指标与长表切换|页内定位、统一配色与内嵌交互|适配|hotel-association 通过|4/4|052|行业及图表旧检查|
|行业数据|酒店集团·嵌入 · 酒店、旅游|`industry.html?panelSector=hotel&panelView=view%3Dgroups#hotel`|嵌套图表定位难|内嵌主题与快捷定位、保留来源及导出|适配|hotel-groups 通过|4/4|053|行业及图表旧检查|
|行业数据|假期·嵌入 · 酒店、旅游|`industry.html?panelSector=hotel&panelView=view%3Dholiday#hotel`|节假日长页定位难|页内查找和内嵌主题同步|适配|industry-design-language 通过|4/4|054|行业及图表旧检查|
|行业数据|节假日免税|`dutyfree-dashboard.html#holidays`|地区与假期数据易混|入口期间、韩免来源、筛选后图表联动|适配|dutyfree-refresh 通过|4/4|055|行业及图表旧检查|
|行业数据|韩国免税|`dutyfree-dashboard.html#korea`|地区与假期数据易混|入口期间、韩免来源、筛选后图表联动|适配|dutyfree-refresh 通过|4/4|056|行业及图表旧检查|
|行业数据|入境旅游 · 导出当前 CSV、国内游|`travel-dashboard.html#view=inbound`|入境和出境来源不同|按图显示来源，保留细项筛选和下载|适配|travel 通过|4/4|057|行业及图表旧检查|
|行业数据|出境旅游 · 导出当前 CSV、国内游|`travel-dashboard.html#view=outbound`|入境和出境来源不同|按图显示来源，保留细项筛选和下载|适配|travel 通过|4/4|058|行业及图表旧检查|
|重点公司|国内对比·财务报表 · 切换公司 ▾、对比公司|`company-database.html?tab=financial`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|059|旧对比流程|
|重点公司|国内对比·经营数据 · 切换公司 ▾、对比公司|`company-database.html?tab=operating`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|060|旧对比流程|
|重点公司|国内对比·分部拆解 · 切换公司 ▾、对比公司|`company-database.html?tab=segments`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|061|旧对比流程|
|重点公司|国内对比·开店与储备 · 切换公司 ▾、对比公司|`company-database.html?tab=expansion`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|062|旧对比流程|
|重点公司|国内对比·股东回报 · 切换公司 ▾、对比公司|`company-database.html?tab=returns`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|063|旧对比流程|
|重点公司|国内对比·研究明细 · 切换公司 ▾、对比公司|`company-database.html?tab=research-details`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|064|旧对比流程|
|重点公司|海外对比·财务报表 · 切换公司 ▾、对比公司|`overseas-hotels.html?tab=financial`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|065|旧对比流程|
|重点公司|海外对比·经营入口 · 切换公司 ▾、对比公司|`overseas-hotels.html?tab=operating`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|066|旧对比流程|
|重点公司|海外对比·分部拆解 · 切换公司 ▾、对比公司|`overseas-hotels.html?tab=segments`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|067|旧对比流程|
|重点公司|海外对比·股东回报 · 切换公司 ▾、对比公司|`overseas-hotels.html?tab=returns`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|068|旧对比流程|
|重点公司|海外对比·品牌储备 · 切换公司 ▾、对比公司|`overseas-hotels.html?tab=brands`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|069|旧对比流程|
|重点公司|海外对比·研究明细 · 切换公司 ▾、对比公司|`overseas-hotels.html?tab=details`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|070|旧对比流程|
|宏观数据|FedWatch · 2027-01-27、获取 2026-11-10|`macro.html?view=fedwatch`|数据点缺口径，重复重绘|中美卡片、逐点来源、频率、宽度变化重绘|适配|macro-dashboard 通过|4/4|071|频率及旧消费入口|
|宏观数据|重要预测 · 全部、央行利率|`macro.html?view=predictions`|数据点缺口径，重复重绘|中美卡片、逐点来源、频率、宽度变化重绘|适配|macro-dashboard 通过|4/4|072|频率及旧消费入口|
|观点纪要|纪要文库 · 观点摘要、板块观点|`research.html?kind=minutes`|空摘要与纪要首次读取重|默认回到有内容的板块、按需读纪要、原文深链|适配|research-minutes 通过|4/4|073|上线范围冲突|
|观点纪要|已归档纪要 · 观点摘要、板块观点|`research.html?kind=minutes&scope=archived`|空摘要与纪要首次读取重|默认回到有内容的板块、按需读纪要、原文深链|适配|research-minutes 通过|4/4|074|上线范围冲突|
|观点纪要|观点摘要 · 观点摘要、板块观点|`research.html?kind=digest`|空摘要与纪要首次读取重|默认回到有内容的板块、按需读纪要、原文深链|适配|research-minutes 通过|4/4|075|上线范围冲突|
|实时行情|黄金价格 · 股票行情、黄金价格|`quotes.html#gold`|跨页查公司困难|报价复用、公司财报、行业链接，保留报价时点|已开发|quotes-workbench 未通过|4/4|076|样本数与外部报价|
|重点公司|历史估值 · 历史财报、行情估值|`company-history.html?mode=market`|长表一次生成全部列|60 期分组、跨页复制与导出、三年复合增速|已开发|desk 通过|4/4|077|旧对比流程|
|重点公司|一致预期 · 历史财报、行情估值|`company-history.html?mode=consensus`|长表一次生成全部列|60 期分组、跨页复制与导出、三年复合增速|已开发|desk 通过|4/4|078|旧对比流程|
|线上数据|抖音日度 · 日度、全部品类|`online.html?frequency=day`|查看均价须二次筛选|点击或按键切换趋势，均价及同比导出|已开发|desk 通过|4/4|079|仅覆盖样本|
|线上数据|抖音季度 · 季度、全部品类|`online.html?frequency=quarter`|查看均价须二次筛选|点击或按键切换趋势，均价及同比导出|已开发|desk 通过|4/4|080|仅覆盖样本|
|研究日历|财报列表 · 财报、重要数据|`earnings.html?view=list`|事件入口分离|首页合并视图与日期跳转、保留完整日历|适配|earnings-calendar 通过|4/4|081|未披露事件缺失|
|研究日历|财报周历 · 财报、重要数据|`earnings.html?view=week`|事件入口分离|首页合并视图与日期跳转、保留完整日历|适配|earnings-calendar 通过|4/4|082|未披露事件缺失|
|数据管理|历史覆盖 · 刷新状态、导出清单|`refresh.html?tab=history`|状态入口分散|工作台状态分流、更新历史、来源和主题|适配|refresh-board 通过|4/4|083|未实跑生产任务|
|数据管理|更新记录 · 刷新状态、导出清单|`refresh.html?tab=log`|状态入口分散|工作台状态分流、更新历史、来源和主题|适配|refresh-board 通过|4/4|084|未实跑生产任务|
|数据管理|任务运行 · 刷新状态、已达预期 42|`refresh.html?tab=runs`|状态入口分散|工作台状态分流、更新历史、来源和主题|适配|refresh-board 通过|4/4|085|未实跑生产任务|
|重点公司|锦江酒店 · 切换公司 ▾、对比公司|`company-database.html?company=jinjiang`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|086|旧对比流程|
|重点公司|首旅酒店 · 切换公司 ▾、对比公司|`company-database.html?company=btg`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|087|旧对比流程|
|重点公司|亚朵集团 · 切换公司 ▾、对比公司|`company-database.html?company=atour`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|088|旧对比流程|
|重点公司|华住集团 · 切换公司 ▾、对比公司|`company-database.html?company=hworld`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|089|旧对比流程|
|重点公司|万豪 · 切换公司 ▾、对比公司|`overseas-hotels.html?company=marriott`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|090|旧对比流程|
|重点公司|希尔顿 · 切换公司 ▾、对比公司|`overseas-hotels.html?company=hilton`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|091|旧对比流程|
|重点公司|凯悦 · 切换公司 ▾、对比公司|`overseas-hotels.html?company=hyatt`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|092|旧对比流程|
|重点公司|洲际 · 切换公司 ▾、对比公司|`overseas-hotels.html?company=ihg`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|093|旧对比流程|
|行业数据|游轮客群 · 运行总览、客群与季节|`cruise-dashboard.html#view=audience`|图表口径不易追溯|提示框携带来源与当月或累计范围|适配|cruise 通过|4/4|094|行业及图表旧检查|
|行业数据|游轮运营商 · 运行总览、客群与季节|`cruise-dashboard.html#view=operators`|图表口径不易追溯|提示框携带来源与当月或累计范围|适配|cruise 通过|4/4|095|行业及图表旧检查|
|观点纪要|全部观点 · 观点摘要、板块观点|`research.html?kind=all_views`|空摘要与纪要首次读取重|默认回到有内容的板块、按需读纪要、原文深链|适配|research-minutes 通过|4/4|096|上线范围冲突|
|观点纪要|板块观点 · 观点摘要、板块观点|`research.html?kind=views`|空摘要与纪要首次读取重|默认回到有内容的板块、按需读纪要、原文深链|适配|research-minutes 通过|4/4|097|上线范围冲突|
|重点公司|锦江·财务报表 · 切换公司 ▾、对比公司|`company-database.html?company=jinjiang&tab=financial`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|098|旧对比流程|
|重点公司|锦江·经营数据 · 切换公司 ▾、对比公司|`company-database.html?company=jinjiang&tab=operating`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|099|旧对比流程|
|重点公司|锦江·分部拆解 · 切换公司 ▾、对比公司|`company-database.html?company=jinjiang&tab=segments`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|100|旧对比流程|
|重点公司|锦江·开店与储备 · 切换公司 ▾、对比公司|`company-database.html?company=jinjiang&tab=expansion`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|101|旧对比流程|
|重点公司|锦江·股东回报 · 切换公司 ▾、对比公司|`company-database.html?company=jinjiang&tab=returns`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|102|旧对比流程|
|重点公司|锦江·研究明细 · 切换公司 ▾、对比公司|`company-database.html?company=jinjiang&tab=research-details`|对比与单公司口径查找不便|目录期间、报表定位、主题与公司资料搜索|适配|domestic-hotels 通过|4/4|103|旧对比流程|
|重点公司|万豪·财务报表 · 切换公司 ▾、对比公司|`overseas-hotels.html?company=marriott&tab=financial`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|104|旧对比流程|
|重点公司|万豪·经营入口 · 切换公司 ▾、对比公司|`overseas-hotels.html?company=marriott&tab=operating`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|105|旧对比流程|
|重点公司|万豪·分部拆解 · 切换公司 ▾、对比公司|`overseas-hotels.html?company=marriott&tab=segments`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|106|旧对比流程|
|重点公司|万豪·股东回报 · 切换公司 ▾、对比公司|`overseas-hotels.html?company=marriott&tab=returns`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|107|旧对比流程|
|重点公司|万豪·品牌储备 · 切换公司 ▾、对比公司|`overseas-hotels.html?company=marriott&tab=brands`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|108|旧对比流程|
|重点公司|万豪·研究明细 · 切换公司 ▾、对比公司|`overseas-hotels.html?company=marriott&tab=details`|单公司与对比切换、币种风险|目录期间、页内定位、保留各自披露币种|适配|overseas-hotels 通过|4/4|109|旧对比流程|
|研究日历|数据日程 · 财报、重要数据|`earnings.html?tab=important`|事件入口分离|首页合并视图与日期跳转、保留完整日历|适配|earnings-calendar 通过|4/4|110|未披露事件缺失|
|研究日历|数据月历 · 财报、重要数据|`earnings.html?tab=important&iv=month`|事件入口分离|首页合并视图与日期跳转、保留完整日历|适配|earnings-calendar 通过|4/4|111|未披露事件缺失|
|研究日历|财报月历 · 财报、重要数据|`earnings.html?view=month`|事件入口分离|首页合并视图与日期跳转、保留完整日历|适配|earnings-calendar 通过|4/4|112|未披露事件缺失|
|实时行情|股票列表 · 股票行情、黄金价格|`quotes.html?view=list`|跨页查公司困难|报价复用、公司财报、行业链接，保留报价时点|适配|quotes-workbench 未通过|4/4|113|样本数与外部报价|
|实时行情|板块热力图 · 股票行情、黄金价格|`quotes.html?view=sector`|跨页查公司困难|报价复用、公司财报、行业链接，保留报价时点|适配|quotes-workbench 未通过|4/4|114|样本数与外部报价|
|行业数据|黄金需求 · 酒店、旅游|`industry.html?goldView=demand#gold`|旧链接被送往酒店|恢复黄金面板、保留原深链与取数|适配|gold-integration 未通过|4/4|115|行业及图表旧检查|
|行业数据|黄金公司 · 酒店、旅游|`industry.html?goldView=companies#gold`|旧链接被送往酒店|恢复黄金面板、保留原深链与取数|适配|gold-integration 未通过|4/4|116|行业及图表旧检查|
|行业数据|品牌金价 · 酒店、旅游|`industry.html?goldView=prices#gold`|旧链接被送往酒店|恢复黄金面板、保留原深链与取数|适配|gold-integration 未通过|4/4|117|行业及图表旧检查|
|行业数据|黄金来源 · 酒店、旅游|`industry.html?goldView=sources#gold`|旧链接被送往酒店|恢复黄金面板、保留原深链与取数|适配|gold-integration 未通过|4/4|118|行业及图表旧检查|
|宏观数据|美国指标检索 · 核心概览、全部指标|`macro.html?country=US&view=indicators&study=workspace`|数据点缺口径，重复重绘|中美卡片、逐点来源、频率、宽度变化重绘|适配|macro-dashboard 通过|4/4|119|频率及旧消费入口|
|观点纪要|全部纪要 · 观点摘要、板块观点|`research.html?kind=minutes&scope=all`|空摘要与纪要首次读取重|默认回到有内容的板块、按需读纪要、原文深链|适配|research-minutes 通过|4/4|120|上线范围冲突|
|导航|全部目录|`boards.html?scope=all`|目录缺少期间|搜索和各板块期间，悬停显示统计来源|适配|site-views 通过|4/4|121|跳转需复核|
|宏观数据|中国指标检索 · 核心概览、全部指标|`macro.html?country=CN&view=indicators&study=workspace`|数据点缺口径，重复重绘|中美卡片、逐点来源、频率、宽度变化重绘|适配|macro-dashboard 通过|4/4|122|频率及旧消费入口|

## 提交与修改文件

- 7bce85a、f388510 为工作台、统一交互、业务页及专项测试。
- 314b89a 为宏观图表首绘稳定性修正。
- 随后提交仅补充验收清单。相对 b7a69fd 的修改文件如下，含本文件。

- `.github/workflows/refresh-board.yml`
- `REDESIGN_CHECKLIST.md`
- `boards.html`
- `company-database.html`
- `company-history.html`
- `consumption-monthly-product.html`
- `cpi-monthly-product.html`
- `cruise-dashboard.html`
- `daily.html`
- `dashboard.html`
- `data-notes.html`
- `database-qr.html`
- `dining.html`
- `dividend-product.html`
- `domestic-hotel-comparison.html`
- `dutyfree-dashboard.html`
- `earnings.html`
- `forecast-pe-product.html`
- `gold-jewelry.html`
- `hotel-dashboard.html`
- `hotel-groups.html`
- `hotel-holiday-dashboard.html`
- `hotel-weekly-product.html`
- `index.html`
- `industry.html`
- `macro.html`
- `meituan.html`
- `national-retail.html`
- `online.html`
- `overseas-hotel-comparison.html`
- `overseas-hotels.html`
- `overseas.html`
- `quotes.html`
- `recruitment.html`
- `refresh.html`
- `regional-retail.html`
- `research.html`
- `retail-monthly-product.html`
- `scripts/appearance.js`
- `scripts/board-nav.js`
- `scripts/build_desk.py`
- `scripts/company-history.js`
- `scripts/desk-index.json`
- `scripts/desk.css`
- `scripts/desk.js`
- `scripts/dining.js`
- `scripts/dutyfree-korea.js`
- `scripts/hotel-dashboard.js`
- `scripts/index-redirect.js`
- `scripts/industry-panels.js`
- `scripts/industry.js`
- `scripts/macro.js`
- `scripts/online.js`
- `scripts/quotes/quotes-model.js`
- `scripts/quotes/quotes.js`
- `scripts/research-chart.js`
- `scripts/research.js`
- `scripts/site-charts.js`
- `scripts/site-shell.js`
- `scripts/site-ui.js`
- `scripts/terminal.css`
- `scripts/travel-dashboard.js`
- `search.html`
- `tests/desk.browser.py`
- `tools.html`
- `travel-dashboard.html`
