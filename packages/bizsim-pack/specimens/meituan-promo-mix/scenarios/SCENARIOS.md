# 情景推演 — meituan-promo-mix

## Driver Tree

| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |
|---|---|---|---|---|---|---|
| D-WATERFALL | unit_net_contribution = pocket_price - commission - payment_fee - cogs - fulfillment | B-01, B-03 | 单单净到手贡献与渠道费率 | CNY/unit | monthly | high |
| D-CANNIBAL | cannibalization_drag = migrated_units * (m_from - m_to); breakeven_lift = shortfall / (m_inc * base_units) | B-02, B-04 | 老客洗客侵蚀额与精确保本销量涨幅 | ratio | monthly | high |

## Derived Metrics

| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |
|---|---|---|---|---|---|---|

## Scenario Matrix

| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |
|---|---|---|---|---|---|---|---|
| base | 堂食 100 元原价月销 2000 份基准 | D-WATERFALL, D-CANNIBAL | total_net_contribution=122000 CNY; blended_net_margin=0.61; cannibalization_drag=0 CNY; breakeven_lift=0; delta_vs_base=0 CNY | 单份净贡献 61 元，作为全部促销对比标尺 | 堂食基准销量低于 1800 份时启动午市引流评估 | 老板 |  |
| meituan_75 | 上美团 75 折通兑券（18% 抽佣 + 45% 老客洗客） | D-WATERFALL, D-CANNIBAL | total_net_contribution=99350 CNY; blended_net_margin=0.4465; cannibalization_drag=35550 CNY; breakeven_lift=0.5267; delta_vs_base=-22650 CNY | 单份净贡献骤降至 21.5 元，洗客严重拖累总净利 | 若老客洗客超 20% 立即下架通兑券 | 老板 |  |
| combo_fenced | 85 折午市专属套餐（14% 抽佣 + 15% 低洗客） | D-WATERFALL, D-CANNIBAL | total_net_contribution=130580 CNY; blended_net_margin=0.5487; cannibalization_drag=8220 CNY; breakeven_lift=0; delta_vs_base=8580 CNY | 隔离晚市原价老客后，午市增量带来净贡献正增长 | 连续 14 天午市老客分流 <= 15% 且增量单 >= 350 份延续活动 | 老板 |  |
