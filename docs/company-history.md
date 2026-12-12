# 公司历史库维护

页面入口为 `company-history.html?code=600754.SH`，估值页为 `company-history.html?mode=market&code=600754.SH`。财报沿用覆盖公司池，补充万豪、希尔顿、凯悦与洲际。公开接口按证券和报表取全部可得期间，查询上限由源站决定。公司历史包含重组前主体和部分上市前期间。

## 更新

安装 Python 3.10 或更新版本及 requests 后，在仓库根目录执行。原始回执目录应位于网站目录之外。

```sh
python scripts/backfill_companies.py --fetch --cache ../company-cache/reports
python scripts/backfill_company_market.py --fetch --cache ../company-cache/market
python scripts/backfill_companies.py --refresh --code 600754.SH --cache ../company-cache/reports
python scripts/backfill_company_market.py --refresh --code 600754.SH --cache ../company-cache/market
node --test tests/company-history.test.cjs
```

首次拉取使用 `--fetch`，刷新已有证券使用 `--refresh`。可重复传入 `--code`。去掉代码参数可刷新完整公司池。仅从本地回执重建时去掉网络参数。检查控制台错误及各分片查询时间。源站未返回完整数据、减少已保存报告期或交易日时，先核实公告更正及字段变化，再决定是否替换旧值。

## 数据口径

- `data/history/companies-index.json` 保存公司、口径、财报指标、百分比字段和来源。财报分片按期末日、财年报告标识和原币区分。港股财报金额取明细表原币列，华住采用同一集团 HTHT.O 报表。未按汇率换算。报告标识按所属财年，可能晚于实际截止日的自然年。
- `data/history/companies-market-index.json` 保存交易日序列列名和单位。各证券的 `rows` 按交易日升序，金额为人民币元。历史分位为区间内小于等于最新观测值的交易日数除以有效交易日数。长区间图仅显示月末点，导出保留日线。
- 同比、环比及单季流量在页面按可用基数计算。余额保留原值，收益率和 EPS 不差分。历史重述可能导致当前可比口径与原年报不一致。锦江 2021、2022 营收已按次年年报调整后口径核对，链接在页面来源中。
- 资产与负债加权益、净利润与归母加少数股东损益差额超过原币 1 元且相对差大于 0.001% 时标记，源值不覆盖。数据源标注的披露日期可能是后续更正日。供应商未返回时留空。
- 一致预期页只读项目原有 `data/companies/research/valuation.json` 的 forecast 记录。独立取得的授权预测回执、内部预测和认证信息不写入网站。
