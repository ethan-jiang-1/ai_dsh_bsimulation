# 推演依据 — 社区咖啡店扩张示例

## Basis Items

| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | route_or_revisit | frame_ref |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B-01 | bp_number | SRC-1 | number | 850000 | CNY | opening | decision_critical | base | usable | medium | 核对装修报价与设备清单 |  |
| B-02 | assumption | SRC-1 | number | 240 | cups/day | month 1-12 | decision_critical | sensitivity | conditional | low | 用试点门店非促销日收银记录核验 |  |
| B-03 | bp_number | SRC-1 | number | 26 | CNY/unit | steady state | decision_critical | base | usable | medium | 对照同商圈竞品菜单均价 |  |
| B-04 | bp_number | SRC-1 | number | 0.64 | ratio | steady state | decision_critical | base | usable | medium | 复核原料损耗与包材成本 |  |
| B-05 | evidence_gap | SRC-1 | missing | missing | ratio | 60 days post-open | decision_critical | blocked | missing | low | human_now: 采集试点店开业 60 天会员复购队列数据 |  |
| B-06 | evidence_gap | SRC-1 | missing | missing | CNY | months 1-3 ramp | decision_critical | blocked | missing | low | human_now: 补齐开业前 3 个月工资租金周转金与批量采购报价单 |  |
| B-07 | operating_rule | SRC-1 | number | 30 | days | monthly average | supporting | base | usable | high | 按实际法定节假日与排班核对 |  |
| B-08 | bp_number | SRC-1 | number | 75000 | CNY/month | steady state | decision_critical | base | usable | medium | 核对租约递增条款与排班人工预算 |  |
| B-09 | constraint | SRC-1 | number | 14 | months | per store | decision_critical | base | usable | high | 由创始人审定是否调整 | FC-1 |

## Readiness Summary

| readiness_class | basis_refs | safe_summary | route_or_revisit |
|---|---|---|---|
| decision_critical | B-01, B-02, B-03, B-04, B-05, B-06, B-08, B-09 | 单店静态账可算，但复购率与周转金缺失 | 先补试点收银与周转金报价 |

## Sources

| source_id | kind | locator | owner | sha256 | readiness | sensitivity | note |
|---|---|---|---|---|---|---|---|
| SRC-1 | bp | input/BP.md | lead | bd210be39a9174bae2aa81f99fa86ddc56a9805c272346f20f23a79457021848 | evidence_ready | internal | 示意社区咖啡店扩张计划书 |

## Coverage

| item | requirement | state | route |
|---|---|---|---|
| 单店投入与售价 | required | available | none |
| 60 天复购率 | required | missing | human_now |
| 开业前 3 个月周转金 | required | missing | human_now |
