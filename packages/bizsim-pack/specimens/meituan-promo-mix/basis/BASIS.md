# 推演依据 — meituan-promo-mix

## Basis Items

| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | frame_ref | route_or_revisit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B-01 | bp_number | SRC-1 | number | 100 | CNY/unit | monthly | decision_critical | base | usable | high |  | 对照门店现行点餐菜单价格 |
| B-02 | bp_number | SRC-1 | number | 2000 | units/month | monthly | decision_critical | base | usable | high |  | 核对近 3 个月 POS 收银台月销 |
| B-03 | bp_number | SRC-1 | number | 38 | CNY/unit | monthly | decision_critical | base | usable | high |  | 核对后厨标准配方成本卡 |
| B-04 | assumption | SRC-1 | number | 0.45 | ratio | promo month | decision_critical | sensitivity | conditional | low |  | 上线前两周抽查核销桌号中老会员占比 |
| B-05 | evidence_gap | SRC-1 | missing | missing | ratio | promo month | decision_critical | blocked | missing | low |  | human_now: 统计团购核销中非会员新客占比 |
| B-06 | evidence_gap | SRC-1 | missing | missing | ratio | 60 days | decision_critical | blocked | missing | low |  | human_now: 追踪团购首单客 60 天内复购原价菜品记录 |

## Readiness Summary

| readiness_class | basis_refs | safe_summary | route_or_revisit |
|---|---|---|---|
| decision_critical | B-01, B-02, B-03, B-04, B-05, B-06 | 核心经营账可确定性重算，缺失证据已显式标出 | 先补关键缺失协议或实测样本 |

## Sources

| source_id | kind | locator | owner | sha256 | readiness | sensitivity | note |
|---|---|---|---|---|---|---|---|
| SRC-1 | bp | input/BP.md | lead | 14df611557ceaab21196413d92eb395d62b13a7237b04bbf212200a0e29fa3cc | evidence_ready | internal | 只读预置示例计划书账本 |

## Coverage

| item | requirement | state | route |
|---|---|---|---|
| 核心经营基准参数 | required | available | none |
| 美团团购真实新客拉新占比 | required | missing | human_now |
| 团购客二次原价堂食转化率 | required | missing | human_now |
