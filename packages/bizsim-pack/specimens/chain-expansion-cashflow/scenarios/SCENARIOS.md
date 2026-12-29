# 情景推演 — chain-expansion-cashflow

## Driver Tree

| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |
|---|---|---|---|---|---|---|
| D-CF | ending_cash(t) = ending_cash(t-1) + ebitda(t) - capex(t) - wc_delta(t) | B-01, B-02, B-03, B-04, B-05 | 逐月现金守恒轨迹 | CNY | month 1-12 | high |
| D-TROUGH | min_t ending_cash(t) vs safety_buffer | B-01, B-02, B-03, B-04 | 峰值资金缺口与谷底月份 | CNY | month 1-12 | high |

## Derived Metrics

| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |
|---|---|---|---|---|---|---|

## Scenario Matrix

| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |
|---|---|---|---|---|---|---|---|
| base | 前 3 月一次性急扩 7 家新店至 10 家规模 | D-CF, D-TROUGH | min_cash=-1864200 CNY; trough_period=5 month; peak_funding=2164200 CNY; ending_cash=353200 CNY; tco=14035800 CNY; cumulative_net_cash=-1446800 CNY; payback=unrecovered | 45 天账期叠加集中 CapEx 放大谷底缺口 | 现金余额跌破 30 万元安全垫即暂停签约 | 创始人 |  |
| staged_pilot | 先开 3 家试点、第 6 月靠自有现金流再扩 4 家 | D-CF, D-TROUGH | min_cash=22600 CNY; trough_period=8 month; peak_funding=277400 CNY; ending_cash=1551933.33 CNY; tco=12840400 CNY; cumulative_net_cash=-248066.67 CNY; payback=unrecovered | 缩短账期至 20 天后全程守住安全垫 | 首期 3 店满 90 天现金流转正后放行二期 | 创始人 |  |
