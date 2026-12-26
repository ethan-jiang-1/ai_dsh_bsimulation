# 情景推演 — 社区咖啡店单店回本

## Driver Tree

| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |
|---|---|---|---|---|---|---|
| D-NET | daily_units * unit_price * operating_days * gross_margin - monthly_fixed_cost | B-02, B-03, B-04, B-07, B-08 | 44808 | CNY/month | monthly | high |
| D-PB | capex / D-NET | B-01, B-02, B-03, B-04, B-07, B-08 | 18.97 | months | per store | high |
| D-BE | ceil(monthly_fixed_cost / (unit_price * operating_days * gross_margin)) | B-03, B-04, B-07, B-08 | 151 | units/day | daily | medium |
| D-TGT | ceil((monthly_fixed_cost + capex / target_payback_months) / (unit_price * operating_days * gross_margin)) | B-01, B-03, B-04, B-07, B-08, B-09 | 272 | units/day | daily | high |

## Derived Metrics

| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |
|---|---|---|---|---|---|---|
| M-NET | daily_units * unit_price * operating_days * gross_margin - monthly_fixed_cost | calc.unit_contribution_after_fixed.v1 | B-02, B-03, B-07, B-04, B-08 | 44808 | CNY/month | monthly |
| M-PAYBACK | capex / (daily_units * unit_price * operating_days * gross_margin - monthly_fixed_cost) | calc.static_payback_months.v1 | B-01, B-02, B-03, B-07, B-04, B-08 | 18.97 | months | per store |
| M-BREAKEVEN | ceil(monthly_fixed_cost / (unit_price * operating_days * gross_margin)) | calc.breakeven_daily_units.v1 | B-08, B-03, B-07, B-04 | 151 | units/day | daily |
| M-TARGET | ceil((monthly_fixed_cost + capex / target_payback_months) / (unit_price * operating_days * gross_margin)) | calc.target_payback_daily_units.v1 | B-01, B-08, B-09, B-03, B-07, B-04 | 272 | units/day | daily |

## Scenario Matrix

| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |
|---|---|---|---|---|---|---|---|
| base | 按计划日均 240 杯测算单店回本 | D-NET, D-PB | M-NET=44,808 CNY/month; M-PAYBACK=18.97 months; M-BREAKEVEN=151 units/day; M-TARGET=272 units/day | 销量每跌 10 杯回本显著拉长 | 连续 30 天日均销量 < 240 杯 | 创始人 | |
| pilot_3_stores | 先开 3 家试点验证非促销销量与复购（达标 272 杯/天） | D-BE, D-TGT | M-NET=60,782.4 CNY/month; M-PAYBACK=13.98 months; M-BREAKEVEN=151 units/day; M-TARGET=272 units/day | 淡季低于 151 杯即亏损 | 试点 60 天复购达标且非促销日均 >= 272 杯 | 创始人 | |
| expand_10_stores | 同步开 10 家锁定采购量 | D-NET, D-PB | 未计周转金与批量报价前不得计入节省 | 10 家同步爬坡放大现金缺口 | 拿到批量书面报价并补足周转金 | 创始人 | |
