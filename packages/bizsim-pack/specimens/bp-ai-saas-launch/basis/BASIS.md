# 推演依据 — AI / B2B SaaS 0→1 新产品立项（24 个月）

## Basis Items

| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | route_or_revisit | frame_ref |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B-01 | bp_number | SRC-1 | number | 6000000 | CNY | opening | decision_critical | base | usable | high | 核对立项账户余额 |  |
| B-02 | bp_number | SRC-1 | number | 0 | customer | opening | supporting | base | usable | high | 新立项零基数 |  |
| B-03 | assumption | SRC-1 | number | 16 | customer/month | months 7-24 | decision_critical | sensitivity | conditional | low | 用首批上线漏斗核验 |  |
| B-04 | assumption | SRC-1 | number | 0.05 | ratio/month | monthly | decision_critical | sensitivity | conditional | low | 跟踪 3 个月留存队列 |  |
| B-05 | assumption | SRC-1 | number | 3600 | CNY/(customer*month) | monthly | decision_critical | sensitivity | conditional | low | 用真实付费合同校验 |  |
| B-06 | bp_number | SRC-1 | number | 620 | CNY/(customer*month) | monthly | decision_critical | sensitivity | usable | medium | 按实际模型调用账单复核 |  |
| B-07 | bp_number | SRC-1 | number | 360000 | CNY/month | tier 1 | decision_critical | base | usable | high | 核对薪酬表 |  |
| B-08 | bp_number | SRC-1 | number | 520000 | CNY/month | tier 2 | decision_critical | base | usable | high | 核对招聘计划 |  |
| B-09 | bp_number | SRC-1 | number | 760000 | CNY/month | tier 3 | decision_critical | base | usable | high | 核对组织架构规划 |  |
| B-10 | operating_rule | SRC-1 | number | 0 | customer/month | months 1-6 | supporting | base | usable | high | 按研发里程碑核对 |  |
| B-11 | evidence_gap | SRC-1 | missing | missing | ratio | post-launch | decision_critical | blocked | missing | low | human_now: 上线内测页记录真实付费转化 |  |
| B-12 | evidence_gap | SRC-1 | missing | missing | months | enterprise sales | decision_critical | blocked | missing | low | human_now: 访谈 10 家目标客户核实采购审批周期 |  |

## Readiness Summary

| readiness_class | basis_refs | safe_summary | route_or_revisit |
|---|---|---|---|
| decision_critical | B-01, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-11, B-12 | 预算、客单与阶梯团队费已建模，新增客户/流失率/客单价标为暂估；真实转化率与大客户账期缺失。 | 先签 5 家付费种子大客户验证续约与算力成本 |

## Sources

| source_id | kind | locator | owner | sha256 | readiness | sensitivity | note |
|---|---|---|---|---|---|---|---|
| SRC-1 | bp | input/BP.md | lead | ecbf73c6098050dbcd0021d8fe02cad2dc502231c23beeedd161f0770e337ae3 | evidence_ready | internal | 示意探索型计划书 |

## Coverage

| item | requirement | state | route |
|---|---|---|---|
| 研发预算与阶梯团队费 | required | available | none |
| 真实付费转化率试点数据 | required | missing | human_now |
| 大客户年度签约周期实测 | required | missing | human_now |
