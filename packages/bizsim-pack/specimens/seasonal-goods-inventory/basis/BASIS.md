# 推演依据 — seasonal-goods-inventory

## Basis Items

| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | frame_ref | route_or_revisit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B-01 | constraint | SRC-1 | number | 600000 | CNY | season | decision_critical | base | usable | high | FC-1 | 核对公司旺季可用流动资金池 |
| B-02 | bp_number | SRC-1 | number | 180 | CNY/unit | season | decision_critical | base | usable | high |  | 核对工厂正式含税报价单 |
| B-03 | assumption | SRC-1 | number | 2750 | units | month 1-6 | decision_critical | sensitivity | conditional | low |  | 对照去年同期订货会实销数据核验 |
| B-04 | operating_rule | SRC-1 | number | 0.3 | ratio | per order | decision_critical | base | usable | high |  | 确认工厂合同定金与尾款账期 |
| B-05 | evidence_gap | SRC-1 | missing | missing | units | month 3 | decision_critical | blocked | missing | low |  | human_now: 向工厂索取第 3 月 1000 件追单交期书面确认 |
| B-06 | evidence_gap | SRC-1 | missing | missing | CNY/unit | month 6 | decision_critical | blocked | missing | low |  | human_now: 询价尾货渠道确认过季折价回收底价 |

## Readiness Summary

| readiness_class | basis_refs | safe_summary | route_or_revisit |
|---|---|---|---|
| decision_critical | B-01, B-02, B-03, B-04, B-05, B-06 | 核心经营账可确定性重算，缺失证据已显式标出 | 先补关键缺失协议或实测样本 |

## Sources

| source_id | kind | locator | owner | sha256 | readiness | sensitivity | note |
|---|---|---|---|---|---|---|---|
| SRC-1 | bp | input/BP.md | lead | 16db69ae8b5edc1c9c2a7e03c3981737d8f29dd857b69617e965a57f6ab338cf | evidence_ready | internal | 只读预置示例计划书账本 |

## Coverage

| item | requirement | state | route |
|---|---|---|---|
| 核心经营基准参数 | required | available | none |
| 工厂旺季追单产能锁单函 | required | missing | human_now |
| 尾货保底清仓价格协议 | required | missing | human_now |
