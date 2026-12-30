# 情景推演 — 新消费连锁跨城扩张（3 店 → 10 店）

## Driver Tree

| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |
|---|---|---|---|---|---|---|
| D-CORE | unified causal what-if v2 DAG (growth-ramp-cashflow) | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09 | see Formula Ledger | mixed | 24 month | high |

## Derived Metrics

| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |
|---|---|---|---|---|---|---|
| min_cash | min(ending_cash) | calc.causal_eval.v2 | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09 | -204600 | CNY | 24 month |
| ending_cash_24m | ending(ending_cash) | calc.causal_eval.v2 | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09 | 6327200 | CNY | 24 month |
| payback_months | payback(net_cash_flow) | calc.causal_eval.v2 | B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09 | 19 | months | 24 month |

## Scenario Matrix

| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |
|---|---|---|---|---|---|---|---|
| base | 4 个月激进铺满 10 店抢点位 | 开店排期、装修投入、成熟单店月营收 | min_cash=-204600; ending_cash_24m=6327200; payback_months=19 | 成熟单店月营收波动影响最大 | 新店首 2 月低于预期营收 80% 立即缓开 | 创始人 |  |
| staged_pilot | 先开 3 家试点验证客流再开后 4 家 | 分批排期、爬坡折算系数 | min_cash=913600 (delta +1118200); ending_cash_24m=5067200 (delta -1260000); payback_months=23 (delta +4) | 安全缓冲显著高于激进方案 | 试点满 6 个月稳定达到 21.4 万/月再批二期 | 创始人 |  |

## Formula Ledger

| 节点 | 人话算式 | 单位 | 基准输出 | 依据来源 | 暂估标记 |
|---|---|---|---|---|---|
| 期初账上可用资金 | 输入(B-01) | CNY | 4500000 | B-01 | 无 |
| 现有成熟门店数 | 输入(B-02) | store | 3 | B-02 | 无 |
| 每月新开门店排期 | 分期排期输入 | store/month | 0 | B-03 | 无 |
| 单店装修与设备投入 | 输入(B-04) | CNY/store | 680000 | B-04 | 无 |
| 成熟单店月营收 | 输入(B-05) | CNY/(store*month) | 200000 | B-05 | B-05 |
| 门店综合毛利率 | 输入(B-06) | ratio | 0.62 | B-06 | 无 |
| 单店月固定房租人工 | 输入(B-07) | CNY/(store*month) | 82000 | B-07 | 无 |
| 总部督导月开销 | 输入(B-08) | CNY/month | 90000 | B-08 | 无 |
| 爬坡期门店折算系数 | 输入(B-09) | ratio | 0.45 | B-09 | B-09 |
| 在营总门店数 | 上期值(初始=现有成熟门店数) + 每月新开门店排期 | store | 10 | B-02, B-03 | 无 |
| 爬坡2个月转成熟店数 | 2 期前的 每月新开门店排期 | store/month | 0 | B-03 | 无 |
| 已成熟门店数 | 上期值(初始=现有成熟门店数) + 爬坡2个月转成熟店数 | store | 10 | B-02, B-03 | 无 |
| 爬坡期门店数 | 在营总门店数 − 已成熟门店数 | store | 0 | B-02, B-03 | 无 |
| 爬坡折算有效店数 | 爬坡期门店数 × 爬坡期门店折算系数 | store | 0 | B-02, B-03, B-09 | B-09 |
| 折算总产出店数 | 已成熟门店数 + 爬坡折算有效店数 | store | 10 | B-02, B-03, B-09 | B-09 |
| 月总营业额 | 折算总产出店数 × 成熟单店月营收 | CNY/month | 2000000 | B-02, B-03, B-05, B-09 | B-05, B-09 |
| 月毛利额 | 月总营业额 × 门店综合毛利率 | CNY/month | 1240000 | B-02, B-03, B-05, B-06, B-09 | B-05, B-09 |
| 全店月房租人工 | 在营总门店数 × 单店月固定房租人工 | CNY/month | 820000 | B-02, B-03, B-07 | 无 |
| 月经营现金流 | 月毛利额 − 全店月房租人工 | CNY/month | 420000 | B-02, B-03, B-05, B-06, B-07, B-09 | B-05, B-09 |
| 扣总部后月经营净额 | 月经营现金流 − 总部督导月开销 | CNY/month | 330000 | B-02, B-03, B-05, B-06, B-07, B-08, B-09 | B-05, B-09 |
| 当月开店建店投入 | 每月新开门店排期 × 单店装修与设备投入 | CNY/month | 0 | B-03, B-04 | 无 |
| 当月净现金变动 | 扣总部后月经营净额 − 当月开店建店投入 | CNY/month | 330000 | B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09 | B-05, B-09 |
| 月末可用现金余额 | 上期值(初始=期初账上可用资金) + 当月净现金变动 | CNY | 6327200 | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09 | B-05, B-09 |
| 24个月最低现金水位 | min(月末可用现金余额) | CNY | -204600 | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09 | B-05, B-09 |
| 第24个月期末现金 | ending(月末可用现金余额) | CNY | 6327200 | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09 | B-05, B-09 |
| 扩店累计净流回本月 | payback(当月净现金变动) | months | 19 | B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09 | B-05, B-09 |
