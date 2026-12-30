# 推演依据 — 新消费连锁跨城扩张（3 店 → 10 店）

## Basis Items

| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | route_or_revisit | frame_ref |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B-01 | bp_number | SRC-1 | number | 4500000 | CNY | opening | decision_critical | base | usable | high | 核对银行对账单 |  |
| B-02 | bp_number | SRC-1 | number | 3 | store | opening | decision_critical | base | usable | high | 核对营业执照 |  |
| B-03 | bp_number | SRC-1 | number | 7 | store/month | months 1-4 | decision_critical | base | usable | medium | 按租约交付排期复核 |  |
| B-04 | bp_number | SRC-1 | number | 680000 | CNY/store | per store | decision_critical | sensitivity | usable | medium | 复核异地装修报价 |  |
| B-05 | assumption | SRC-1 | number | 200000 | CNY/(store*month) | steady state | decision_critical | sensitivity | conditional | low | 用新城市试点店非促销实绩核验 |  |
| B-06 | bp_number | SRC-1 | number | 0.62 | ratio | steady state | decision_critical | sensitivity | usable | medium | 核对原料损耗率 |  |
| B-07 | bp_number | SRC-1 | number | 82000 | CNY/(store*month) | monthly | decision_critical | sensitivity | usable | medium | 核对租约与排班预算 |  |
| B-08 | bp_number | SRC-1 | number | 90000 | CNY/month | monthly | supporting | base | usable | high | 核对总部编制预算 |  |
| B-09 | assumption | SRC-1 | number | 0.45 | ratio | months 1-2 post-open | decision_critical | sensitivity | conditional | low | 跟踪新店首两月营业曲线 |  |
| B-10 | evidence_gap | SRC-1 | missing | missing | customer/month | target cities | decision_critical | blocked | missing | low | human_now: 补充目标商圈工作日/周末踩点记录 |  |
| B-11 | evidence_gap | SRC-1 | missing | missing | ratio | steady state | decision_critical | blocked | missing | low | human_now: 向第三方冷链索取书面阶梯运费报价 |  |

## Readiness Summary

| readiness_class | basis_refs | safe_summary | route_or_revisit |
|---|---|---|---|
| decision_critical | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-09, B-10, B-11 | 核心扩张参数齐全且暂估项已标注（B-05、B-09），但跨城选址人流与冷链报价缺失（B-10、B-11）。 | 先试点 3 家验证新城市营收并补齐冷链书面报价 |

## Sources

| source_id | kind | locator | owner | sha256 | readiness | sensitivity | note |
|---|---|---|---|---|---|---|---|
| SRC-1 | bp | input/BP.md | lead | ccb8bd4651f106b9a2eb9aefa559d835385b2d9b4c07c29725664bf031eb88b7 | evidence_ready | internal | 示意探索型计划书 |

## Coverage

| item | requirement | state | route |
|---|---|---|---|
| 资金与门店参数 | required | available | none |
| 跨城选址人流实测 | required | missing | human_now |
| 异地冷链供应链报价 | required | missing | human_now |
