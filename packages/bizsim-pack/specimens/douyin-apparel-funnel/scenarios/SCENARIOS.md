# 情景推演 — douyin-apparel-funnel

## Driver Tree

| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |
|---|---|---|---|---|---|---|
| D-CAC | true_net_cac = gross_cac / (1 - return_rate_ratio) | B-01, B-02 | 真实净获客成本与净 ROAS | CNY/buyer | month 1-6 | high |
| D-COHORT | unit_cohort(age) = cm_first + sum repeat_contribution vs ad_spend | B-01, B-02, B-03, B-04 | 队列回本周期与保本复购单数 | CNY | month 1-6 | high |

## Derived Metrics

| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |
|---|---|---|---|---|---|---|

## Scenario Matrix

| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |
|---|---|---|---|---|---|---|---|
| base | 按 42% 高退货率直接放量投流 | D-CAC, D-COHORT | true_net_cac=141.38 CNY; first_order_net_roas=1.4076; first_order_net_profit=-218141.24 CNY; payback=unrecovered; breakeven_repeat_orders=0.438; cumulative_marketing_cash=-164517.76 CNY | 退货率每升 5 个百分点，真实净 CAC 急剧飙升 | 退货率高于 35% 立即限流停投 | 店主 |  |
| return_guard | 控退货至 28% 并配合会员复购运营后再放量 | D-CAC, D-COHORT | true_net_cac=113.89 CNY; first_order_net_roas=1.7473; first_order_net_profit=-53154.26 CNY; payback=2 month; breakeven_repeat_orders=0.0795; cumulative_marketing_cash=118663.87 CNY | 退货回落叠加复购可在 6 个月内实现正向回本 | 连续两周实测签收退货率 <= 30% 再放大月预算 | 店主 |  |
