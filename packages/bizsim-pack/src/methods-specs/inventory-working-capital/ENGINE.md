---
id: inventory-working-capital
version: 1
skill_name: sim-inventory-working-capital
status: core
title_zh: 备货周转与压款
title_en: Inventory Turnover & Working Capital
boss_question_zh: 旺季备货加上 MOQ、预付和交期，最多压死多少资金？滞销清仓后到底赚不赚？
boss_question_en: With MOQ, prepayments, lead times, and clearance risk, what is peak working capital tied and horizon GMROI?
artifact_file: scenarios/inventory-wc.json
schema_tag: bizsim-inventory-wc/1
specimen_id: seasonal-goods-inventory
use_when:
  - 贸易、批零、电商备货或小厂生产，存在起订量 MOQ、采购提前期与供应商预付/账期
  - 核心担心“账面盈利但钱全压在库存和预付款里”或旺季滞销清仓蚀穿全年利润
avoid_when:
  - 仅做单期静态单店保本测算（改用 what-if）
  - 核心关注多店 CapEx 与企业级固定开支总现金链（改用 multi-period-cashflow）
  - 核心关注投流获客成本、高退货率与分月复购留存（改用 funnel-cohort）
  - 核心关注单期团购满减抽佣与老客分流侵蚀（改用 pricing-channel-mix）
required_anchors:
  - 期初库存批次 opening_lots (数量、单位成本、期初账龄)
  - 采购起订量 moq_units、装箱倍数与交期 lead_time_periods
  - 预付比例 prepay_ratio、供应商账期 ap_credit_periods 与下游应收 ar_days (天)
  - 分期需求量、正价售价、下单量与清仓计划 (3..52 周或月)
  - 滞销账龄阈值 slow_moving_age_threshold_periods
key_formulas:
  - inv.ccc_days.v1
  - inv.dio_days.v1
  - inv.ending_slow_moving_value.v1
  - inv.horizon_gmroi.v1
  - inv.net_merchandise_profit.v1
  - inv.peak_capital_funding_need.v1
  - inv.peak_working_capital_tied.v1
  - inv.stockout_lost_margin.v1
---

# 备货周转与压款推演流程（`inventory-working-capital`）

## 1. 开算前依据核对（Basis 锚点）
1. 冻结明确 ISO 币种与周期粒度（`week` 按 7 天或 `month` 按 30 天），`ar_days` 等时长标量（`days`/`天`）可与周度模型共存，严禁无声单位换算（`R-033`）。
2. 每期下单量须严格满足 `order_units === 0` 或 `(order_units >= moq_units && (order_units - moq_units) % order_multiple_units === 0)`。

## 2. 编写 `scenarios/inventory-wc.json` 与 `scenarios/SCENARIOS.md`
1. 声明 `schema: "bizsim-inventory-wc/1"`、`horizon_periods`（3–52）、供应商条款及至少包含 `base` 与 1 个对比策略（如需求不及预期滞销或压账期）的 `strategies[]`。
2. 在 `scenarios/SCENARIOS.md` 的 `## Scenario Matrix` 中 1-to-1 对齐每个策略的 `trigger` 与 `human_owner`。

## 3. 执行验算与门禁
1. 运行 `./bin/bsim calc <run> --project` 校验实物守恒、FIFO 批次成本与账龄守恒、多期精确滞后应收、供应商资产负债递推及带符号净流动资金占用（`Horizon GMROI` 严禁季节性虚夸年化）。
2. 推进前必过 `./bin/bsim check <run> --gate scenario` 与 `--gate structure`，并在 `DECISION.json` 引用 `inv.*.v1`。
