# 情景推演 — AI / B2B SaaS 0→1 新产品立项（24 个月）

## Driver Tree

| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |
|---|---|---|---|---|---|---|
| D-CORE | unified causal what-if v2 DAG (subscription-cohort) | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | see Formula Ledger | mixed | 24 month | high |

## Derived Metrics

| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |
|---|---|---|---|---|---|---|
| min_cash | min(ending_cash) | calc.causal_eval.v2 | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | -1116712.0924 | CNY | 24 month |
| ending_mrr | ending(mrr) | calc.causal_eval.v2 | B-02, B-03, B-04, B-05, B-10 | 694409.1051 | CNY/month | 24 month |
| cash_breakeven_mo | first_period_gte(net_cash_flow) | calc.causal_eval.v2 | B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | unrecoverable | months | 24 month |

## Scenario Matrix

| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |
|---|---|---|---|---|---|---|---|
| base | PLG 低门槛拉新走量 | 月新增客户、客单价、月流失率 | min_cash=-1116712.0924; ending_mrr=694409.1051; cash_breakeven_mo=unrecoverable | 跨过 40/120 客阶梯触发固定团队费跃升 | 上线首季月增 < 12 家即切换大客户验证 | 创始人 |  |
| enterprise_pivot | 高客单低流失聚焦大客户 | 大客单 9,200/月、流失率 2% | min_cash=2243081.9338 (delta +3359794.0262); ending_mrr=841426.4868 (delta +147017.3817); cash_breakeven_mo=18 | 最低现金 +224.3 万元，第 18 月单月转正 | 首批 5 家大客户采购周期 <= 90 天 | 创始人 |  |

## Formula Ledger

| 节点 | 人话算式 | 单位 | 基准输出 | 依据来源 | 暂估标记 |
|---|---|---|---|---|---|
| 立项可用预算资金 | 输入(B-01) | CNY | 6000000 | B-01 | 无 |
| 初始付费客户数 | 输入(B-02) | customer | 0 | B-02 | 无 |
| 上线后月新增付费客户 | 输入(B-03) | customer/month | 16 | B-03 | B-03 |
| 月客户流失率 | 输入(B-04) | ratio/month | 0.05 | B-04 | B-04 |
| 单客户月订阅客单价 | 输入(B-05) | CNY/(customer*month) | 3600 | B-05 | B-05 |
| 单客户月算力成本 | 输入(B-06) | CNY/(customer*month) | 620 | B-06 | 无 |
| 精简期团队费(<=40客) | 输入(B-07) | CNY/month | 360000 | B-07 | 无 |
| 增长期团队费(<=120客) | 输入(B-08) | CNY/month | 520000 | B-08 | 无 |
| 规模化团队费(>120客) | 输入(B-09) | CNY/month | 760000 | B-09 | 无 |
| 研发期零新增 | 输入(B-10) | customer/month | 0 | B-10 | 无 |
| 月末在网客户池 | 上期值(初始=初始付费客户数) + 当月客户净增 | customer | 192.89 | B-02, B-03, B-04, B-10 | B-03, B-04 |
| 月初在网客户数 | 上期 月末在网客户池 | customer | 186.2 | B-02, B-03, B-04, B-10 | B-03, B-04 |
| 当月流失客户数 | 月初在网客户数 × 月客户流失率 | customer/month | 9.31 | B-02, B-03, B-04, B-10 | B-03, B-04 |
| 当月新增付费客户 | 第 7 期起取 上线后月新增付费客户，此前取 研发期零新增 | customer/month | 16 | B-03, B-10 | B-03 |
| 当月客户净增 | 当月新增付费客户 − 当月流失客户数 | customer/month | 6.69 | B-02, B-03, B-04, B-10 | B-03, B-04 |
| 月经常性收入(MRR) | 月末在网客户池 × 单客户月订阅客单价 | CNY/month | 694409.11 | B-02, B-03, B-04, B-05, B-10 | B-03, B-04, B-05 |
| 月算力可变总成本 | 月末在网客户池 × 单客户月算力成本 | CNY/month | 119592.68 | B-02, B-03, B-04, B-06, B-10 | B-03, B-04 |
| 月毛利额 | 月经常性收入(MRR) − 月算力可变总成本 | CNY/month | 574816.43 | B-02, B-03, B-04, B-05, B-06, B-10 | B-03, B-04, B-05 |
| 阶梯式团队固定开销 | 按 月末在网客户池 分档(≤40:精简期团队费(<=40客) / ≤120:增长期团队费(<=120客) / 以上:规模化团队费(>120客)) | CNY/month | 760000 | B-02, B-03, B-04, B-07, B-08, B-09, B-10 | B-03, B-04 |
| 当月净现金流 | 月毛利额 − 阶梯式团队固定开销 | CNY/month | -185183.57 | B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | B-03, B-04, B-05 |
| 月末账上现金 | 上期值(初始=立项可用预算资金) + 当月净现金流 | CNY | -1116712.09 | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | B-03, B-04, B-05 |
| 24个月最低现金水位 | min(月末账上现金) | CNY | -1116712.09 | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | B-03, B-04, B-05 |
| 第24个月MRR | ending(月经常性收入(MRR)) | CNY/month | 694409.11 | B-02, B-03, B-04, B-05, B-10 | B-03, B-04, B-05 |
| 单月转正期 | first_period_gte(当月净现金流) | months | 未达成/不适用 | B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | B-03, B-04, B-05 |
