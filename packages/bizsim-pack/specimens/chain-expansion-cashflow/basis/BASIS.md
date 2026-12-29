# 推演依据 — chain-expansion-cashflow

## Basis Items

| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | frame_ref | route_or_revisit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B-01 | bp_number | SRC-1 | number | 1800000 | CNY | opening | decision_critical | base | usable | high |  | 核对对公账户余额对账单 |
| B-02 | constraint | SRC-1 | number | 300000 | CNY | horizon | decision_critical | base | usable | high | FC-1 | 覆核两个月刚性工资与房租底线 |
| B-03 | bp_number | SRC-1 | number | 400000 | CNY | per store | decision_critical | base | usable | medium |  | 对照最新三家施工与设备报价 |
| B-04 | assumption | SRC-1 | number | 0.62 | ratio | month 1-12 | decision_critical | sensitivity | conditional | medium |  | 核对中央厨房食材损耗与包材成本 |
| B-05 | assumption | SRC-1 | number | 160000 | CNY/month | month 4-12 | decision_critical | sensitivity | conditional | low |  | 按现有 3 店淡季非促销流水核验 |
| B-06 | evidence_gap | SRC-1 | missing | missing | months | opening | decision_critical | blocked | missing | low |  | human_now: 取得拟签商场书面免租期与押金条款 |
| B-07 | evidence_gap | SRC-1 | missing | missing | CNY | month 1-6 | decision_critical | blocked | missing | low |  | human_now: 确认无过桥贷款前提下的自有流动资金底线 |

## Readiness Summary

| readiness_class | basis_refs | safe_summary | route_or_revisit |
|---|---|---|---|
| decision_critical | B-01, B-02, B-03, B-04, B-05, B-06, B-07 | 核心经营账可确定性重算，缺失证据已显式标出 | 先补关键缺失协议或实测样本 |

## Sources

| source_id | kind | locator | owner | sha256 | readiness | sensitivity | note |
|---|---|---|---|---|---|---|---|
| SRC-1 | bp | input/BP.md | lead | 811dc93c66b996f08e20cb0137069f20846b8c6a85b32a0927b403a5ebe3a9c6 | evidence_ready | internal | 只读预置示例计划书账本 |

## Coverage

| item | requirement | state | route |
|---|---|---|---|
| 核心经营基准参数 | required | available | none |
| 免租期书面补充协议 | required | missing | human_now |
| 银行授信批复额度 | required | missing | human_now |
