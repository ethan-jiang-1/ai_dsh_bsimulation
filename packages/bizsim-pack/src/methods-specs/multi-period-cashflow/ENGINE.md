---
id: multi-period-cashflow
version: 1
skill_name: sim-multi-period-cashflow
status: core
title_zh: 多期现金流与资金谷底
title_en: Multi-Period Cashflow & TCO Trajectory
boss_question_zh: 扩店或爬坡未来 3–60 期现金最低跌到哪？会不会中途断流？总投入 TCO 是多少？
boss_question_en: Across 3–60 periods of ramp and CapEx, where is the cash trough, peak funding need, and TCO?
artifact_file: scenarios/timeseries.json
schema_tag: bizsim-timeseries/1
specimen_id: chain-expansion-cashflow
use_when:
  - 涉及 3–60 个月或季度的营收爬坡、分期 CapEx 拓店节奏与固定开支演进
  - 存在应收/应付账期滞后（AR/AP），核心担心“账面盈利但中途现金断流”或对比多策略 TCO
avoid_when:
  - 仅做单期静态单店保本测算（改用 what-if）
  - 核心拆解广告 CPC/CVR、退货损耗与月度老客队列复购（改用 funnel-cohort）
  - 核心拆解采购起订量 MOQ、交期与 FIFO 存货滞销清仓（改用 inventory-working-capital）
  - 核心拆解单期团购促销折扣、平台保底抽佣与老客分流（改用 pricing-channel-mix）
required_anchors:
  - 期初可用现金 opening_cash_basis_ref (货币)
  - 安全现金底线 safety_buffer_basis_ref (可选，货币)
  - 分期营收与毛利率或 COGS (3..60 期)
  - 分期固定支出与资本开支 CapEx (货币/期)
  - 应收账期 ar_days 与应付账期 ap_days (天)
key_formulas:
  - cf.cash_trough_period.v1
  - cf.cumulative_net_cash.v1
  - cf.ending_cash.v1
  - cf.min_cash.v1
  - cf.payback_period.v1
  - cf.peak_funding_need.v1
  - cf.tco_total.v1
---

# 多期现金流与资金谷底推演流程（`multi-period-cashflow`）

## 1. 开算前依据核对（Basis 锚点）
1. 冻结明确 ISO 币种（如 `CNY`/`USD`）与单一期粒度（`month` 或 `quarter`），确保 `opening_cash_basis_ref` 指向有效 `B-*` 现金锚点。
2. 所有期数现金流与成本口径须统一至基准单位，严禁无声单位换算（`R-033`）。

## 2. 编写 `scenarios/timeseries.json` 与 `scenarios/SCENARIOS.md`
1. 声明 `schema: "bizsim-timeseries/1"`、`horizon_periods`（3–60）、`opening_cash_basis_ref` 及至少包含 `base` 与 1 个对比策略的 `strategies[]`。
2. 每期严格二选一提供 `gross_margin`（0..1）或 `cogs`（>= 0），并在 `scenarios/SCENARIOS.md` 的 `## Scenario Matrix` 中 1-to-1 对齐每个策略的 `trigger` 与 `human_owner`。

## 3. 执行验算与门禁
1. 运行 `./bin/bsim calc <run> --project` 逐期计算现金守恒轨迹与 `payback_kind`（仅 `recovered` 时 `payback_period` 非空）。
2. 推进前必过 `./bin/bsim check <run> --gate scenario` 与 `--gate structure`，并在 `DECISION.json` 引用 `cf.*.v1`。
