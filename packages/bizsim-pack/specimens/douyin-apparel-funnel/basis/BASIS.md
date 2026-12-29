# 推演依据 — douyin-apparel-funnel

## Basis Items

| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | frame_ref | route_or_revisit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B-01 | bp_number | SRC-1 | number | 120000 | CNY/month | month 1-6 | decision_critical | base | usable | high |  | 对照千川投放账户月预算 |
| B-02 | assumption | SRC-1 | number | 0.42 | ratio | month 1-6 | decision_critical | sensitivity | conditional | medium |  | 以抖店近 30 天完结订单核验真实签收退货比 |
| B-03 | bp_number | SRC-1 | number | 199 | CNY/order | steady state | decision_critical | base | usable | high |  | 按店铺后台主推款成交均价核对 |
| B-04 | bp_number | SRC-1 | number | 68 | CNY/order | steady state | decision_critical | base | usable | high |  | 核对成衣工厂出厂价与包装费 |
| B-05 | evidence_gap | SRC-1 | missing | missing | ratio | 90 days | decision_critical | blocked | missing | low |  | human_now: 导出抖店老客 30/60/90 天复购留存表 |
| B-06 | evidence_gap | SRC-1 | missing | missing | ratio | monthly | decision_critical | blocked | missing | low |  | human_now: 抽样统计退回衣物不可再售与整烫成本 |

## Readiness Summary

| readiness_class | basis_refs | safe_summary | route_or_revisit |
|---|---|---|---|
| decision_critical | B-01, B-02, B-03, B-04, B-05, B-06 | 核心经营账可确定性重算，缺失证据已显式标出 | 先补关键缺失协议或实测样本 |

## Sources

| source_id | kind | locator | owner | sha256 | readiness | sensitivity | note |
|---|---|---|---|---|---|---|---|
| SRC-1 | bp | input/BP.md | lead | 0f0c16f235cc846cb5fc5ce7921a982bf1548401fa15c3bb0a36ce83b0544846 | evidence_ready | internal | 只读预置示例计划书账本 |

## Coverage

| item | requirement | state | route |
|---|---|---|---|
| 核心经营基准参数 | required | available | none |
| 90 天老客复购队列 | required | missing | human_now |
| 退货二次质检折损抽样 | required | missing | human_now |
