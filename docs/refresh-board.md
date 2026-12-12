# 更新看板

入口为 `refresh.html`。桌面可由侧栏进入，手机从产品菜单进入。公司目录和产品菜单另有公司历史库入口。URL 保留页签、筛选、排序和详情。导出清单使用当前筛选，详情内导出全历史使用单项的全部可用观测。完整业务维度见对应数据页和原表。

## 时间与进度

- 清单日期取本次构建的北京时间。数据截至取有效观测，真实零值有效。最近刷新取可追溯的导入、查询、核对或抓取时间。只有日期时不补时分。文件提交时间独立展示，读取于仅表示浏览器重新获取清单。
- 到期进度分母为筛选后已到目标期的序列数。分子为同口径最新观测达到或超过该目标期且无来源错误的序列数。异常可以同时属于到期分母。只看数据期不能判定首发是否准时。无计划的披露跟踪、历史归档不计入进度。已知缺期只列源表规则能判定的空档。没有连续性规则的指标不显示缺期数。
- 宏观使用 `update/macro_due.py` 的窗口和目标期，按北京时间 08:20 的首个计划批次核对。公告指定日期优先，未来日历未发布时显示待排期。重试不重复计入分母。周度酒店和招聘按周日结束、次周一 23:59 估算，招聘月度按次月 7 日 23:59 估算，均为监控假设。周、月日期不代表公告承诺。交易日估值不推算节假日。
- 更新记录包含源表时间、最近文件提交及重建后发生的覆盖变化。初次建立清单不虚构过去的采集过程。任务运行在打开时读取 GitHub 的公开主分支任务，展示实际步骤和任务开始、结束后更新时间。访问失败不判定采集失败。手工导入与本机授权查询不在 GitHub 任务列表。刷新状态重读清单，不触发付费查询。页面空闲时约每 5 分钟重读一次。
- 日度黄金行情以独立源表为准，任务按原有频率运行。机器人写入可能不会触发后续 Actions，清单只反映最近构建快照。超过两天未重建会提示。按需从 Actions 手工运行 Build refresh board。

## 采集与重建

在工作分支先更新源表。公司按 [公司历史库](company-history.md) 单证券刷新。酒店周度沿用 [酒店更新](hotel-data-update.md)。住宿餐饮投资区分 2011 年前后统计范围。华住早期经营按 SEC 原件分列，全店不与组成部分相加。招聘输入见 [招聘](recruitment.md)。国际旅游覆盖所有客源，与目的地统计的中国游客分开。

```sh
python scripts/backfill_tourism_wdi.py
python scripts/merge_recruitment_history.py ../weekly-input.json
python scripts/build_refresh_board.py
node --test tests/refresh-board.test.cjs tests/company-history.test.cjs tests/public-history.test.cjs
python tests/test_refresh_board.py
python tests/refresh-board.browser.py
python scripts/build_full_sqlite.py ../database.sqlite
```

各采集命令互相独立，只运行发生变化的来源。浏览器测试需要 Playwright 和 Chromium，可用 PLAYWRIGHT_CHANNEL=msedge 选择 Edge。日常宏观沿用 [原有采集窗口](macro-scheduled-refresh.md)。完整回溯仅在首次扩充或补缺时运行，按下列顺序采集并复核。Choice 需要本机授权，不在云端保存凭据。

```sh
python scripts/backfill_public_fetch.py public
python scripts/backfill_public_fetch.py choice
python scripts/backfill_public_fetch.py followups
python scripts/backfill_public_history.py
python scripts/backfill_public_history.py --check
```

宏观早期同口径补录由 public-index 引用，public-latest 存近期尾部和有明确对照值的修订。基础表后续更新时优先用新基础表，按期间去重。独立历史系列保留原始调整口径。原始值、修订前值、原链接、口径和可用披露日随明细导出。

## 构建和部署

构建脚本只读源表，计算指纹后以临时文件原子替换 `data/refresh/status.json`。默认使用完整 Git 历史，离线可用 `--commits` 传入按仓库路径映射到时间与提交哈希对的 JSON。可用 `--date YYYY-MM-DD --output ../review.json` 独立复核。一旦发现遗漏旧序列、历史倒退或非滚动序列数量减少，先核对原始凭证及统计范围，保留上版索引。

合并后工作流在主分支数据或计划文件变化时重建，仅写回状态索引。PR 只运行只读验证。新数据源在构建脚本登记识别规则、日期字段、频率、来源、文件及跳转地址。所有分片继续由现有 SQLite 全库构建程序读取。
