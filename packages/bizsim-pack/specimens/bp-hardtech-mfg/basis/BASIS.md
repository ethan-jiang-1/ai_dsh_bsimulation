# 推演依据 — 硬科技制造转型（自建智能产线 vs 外包试产）

## Basis Items

| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | route_or_revisit | frame_ref |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B-01 | bp_number | SRC-1 | number | 8000000 | CNY | opening | decision_critical | base | usable | high | 核对专项账户余额 |  |
| B-02 | bp_number | SRC-1 | number | 5500000 | CNY/month | months 1-2 | decision_critical | base | usable | high | 核对设备合同节点 |  |
| B-03 | assumption | SRC-1 | number | 6200 | unit/month | months 4-18 | decision_critical | sensitivity | conditional | low | 以具约束力 PO 订单校验 |  |
| B-04 | operating_rule | SRC-1 | number | 0 | unit/month | months 1-3 | supporting | base | usable | high | 核对设备安装周期 |  |
| B-05 | assumption | SRC-1 | number | 0.86 | ratio | months 4-18 | decision_critical | sensitivity | conditional | low | 用试产良率抽检记录核验 |  |
| B-06 | bp_number | SRC-1 | number | 340 | CNY/unit | per unit | decision_critical | sensitivity | usable | medium | 核对销售报价函 |  |
| B-07 | bp_number | SRC-1 | number | 215 | CNY/unit | tier 1 | supporting | base | usable | medium | 核对 BOM 表 |  |
| B-08 | bp_number | SRC-1 | number | 185 | CNY/unit | tier 2 | supporting | base | usable | medium | 核对 BOM 表 |  |
| B-09 | bp_number | SRC-1 | number | 165 | CNY/unit | tier 3 | supporting | base | usable | medium | 核对 BOM 表 |  |
| B-10 | bp_number | SRC-1 | number | 260000 | CNY/month | monthly | decision_critical | sensitivity | usable | high | 核对厂房租约与折旧表 |  |
| B-11 | evidence_gap | SRC-1 | missing | missing | months | contract | decision_critical | blocked | missing | low | human_now: 落实客户账期与预付款书面条款 |  |
| B-12 | evidence_gap | SRC-1 | missing | missing | CNY/unit | pilot phase | decision_critical | blocked | missing | low | human_now: 取得 2 家代工厂正式阶梯加工报价单 |  |

## Readiness Summary

| readiness_class | basis_refs | safe_summary | route_or_revisit |
|---|---|---|---|
| decision_critical | B-01, B-02, B-03, B-05, B-06, B-10, B-11, B-12 | 核心建线投入、阶梯物料成本与 2 月账期滞后已建模；订单量与良率暂估，客户付款条款与代工报价缺失。 | 暂停自建线定金支付，先签署外包试产订单 |

## Sources

| source_id | kind | locator | owner | sha256 | readiness | sensitivity | note |
|---|---|---|---|---|---|---|---|
| SRC-1 | bp | input/BP.md | lead | bc8eaad9aa27fc1681a7eab8c67e889b2b05d7a7554ac9dff5b03400cc0ec530 | evidence_ready | internal | 示意探索型计划书 |

## Coverage

| item | requirement | state | route |
|---|---|---|---|
| 建线预算与 BOM 成本 | required | available | none |
| 头部客户验收付款书面条款 | required | missing | human_now |
| 外包代工厂产能锁定报价 | required | missing | human_now |
