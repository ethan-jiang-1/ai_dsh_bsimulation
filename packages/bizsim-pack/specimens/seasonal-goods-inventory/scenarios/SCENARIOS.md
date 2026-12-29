# 情景推演 — seasonal-goods-inventory

## Driver Tree

| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |
|---|---|---|---|---|---|---|
| D-NWC | nwc(t) = inventory_value(t) + prepay(t) + ar(t) - ap(t) | B-01, B-02, B-03, B-04 | 峰值净流动资金占用与季末滞销货值 | CNY | month 1-6 | high |
| D-FIFO | ending_units(t) = begin + received - sold_normal - sold_clearance | B-02, B-03 | 实物与 FIFO 批次账龄守恒 | units | month 1-6 | high |

## Derived Metrics

| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |
|---|---|---|---|---|---|---|

## Scenario Matrix

| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |
|---|---|---|---|---|---|---|---|
| base | 第 1 月一次性重仓下足 3600 件备货 | D-NWC, D-FIFO | peak_working_capital_tied=622000 CNY; peak_capital_funding_need=622000 CNY; horizon_gmroi=1.34; dio_days=88.02 days; ending_slow_moving=225000 CNY; net_merchandise_profit=311500 CNY | 暖冬少卖直接抬高峰值压款与季末高龄滞销货值 | 峰值净流动资金占用超过 60 万元即否决一次性重仓 | 老板 |  |
| split_replenish | 首单减半 2000 件 + 第 3 月按动销追单 1000 件 | D-NWC, D-FIFO | peak_working_capital_tied=388000 CNY; peak_capital_funding_need=388000 CNY; horizon_gmroi=2.82; dio_days=43.82 days; ending_slow_moving=135000 CNY; net_merchandise_profit=315000 CNY | 峰值资金占用与季末滞销同步压降，区间商品净利更稳健 | 第 2 月实销达标且工厂书面锁产后再发 1000 件追单 | 老板 |  |
