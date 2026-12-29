---
id: funnel-cohort
version: 1
skill_name: sim-funnel-cohort
status: core
title_zh: 投流获客与复购留存
title_en: Ad Funnel & Cohort Repurchase
boss_question_zh: 投流扣完退货到底赚不赚钱？靠复购第几个月能回本？
boss_question_en: After returns and platform fees, is paid acquisition truly profitable and when do cohorts pay back?
artifact_file: scenarios/funnel-cohort.json
schema_tag: bizsim-funnel-cohort/1
specimen_id: douyin-apparel-funnel
use_when:
  - 涉及抖音、小红书、美团或搜索等付费投流获客，且存在高退货率或平台扣点
  - 核心争论是“首单亏损靠后续复购或私域留存回本”是否成立，需要辨别虚胖 GMV 与真利润
avoid_when:
  - 仅做静态单店保本测算、无按月留存衰减（改用 what-if）
  - 核心瓶颈是扩店 CapEx、房租人工或 3–60 期企业总现金断流（改用 multi-period-cashflow）
  - 核心瓶颈是起订量 MOQ、采购提前期与压货清仓（改用 inventory-working-capital）
  - 核心瓶颈是单期促销折扣、多渠道抽佣阶梯与老客分流（改用 pricing-channel-mix）
required_anchors:
  - 客单价 AOV (货币/单)
  - 标称毛利率 gross_margin 或单位成本 unit_cogs
  - 首单退货率 return_rate (0..1) 与单次退货逆向损耗
  - 投流月预算及获客口径 (CPC+CVR 或毛 CAC 二选一)
  - 分月留存率序列 retention_rates[] (首项为 1) 与复购客单
key_formulas:
  - fc.blended_mer.v1
  - fc.breakeven_repeat_orders_per_buyer.v1
  - fc.cac_payback_month.v1
  - fc.cumulative_marketing_cash.v1
  - fc.first_order_net_profit.v1
  - fc.first_order_net_roas.v1
  - fc.ltv_cac_ratio.v1
  - fc.peak_marketing_cash_dip.v1
  - fc.true_net_cac.v1
---

# 投流获客与复购留存推演流程（`funnel-cohort`）

## 1. 开算前依据核对（Basis 锚点）
1. 冻结明确 ISO 币种与基准量级，每条渠道严格二选一提供 `(cpc + click_to_order_cvr)` 或 `gross_cac`，毛利口径严格二选一提供 `gross_margin` 或 `unit_cogs`。
2. 当复购次数未知时可声明 `mode: "reverse_breakeven"` 并用 `solved_for_basis_ref` 指向 `status: "missing"` 的 `B-*` 项（该 `B-*` 不得放入数值 `basis_refs`），倒推保本所需复购单数。

## 2. 编写 `scenarios/funnel-cohort.json` 与 `scenarios/SCENARIOS.md`
1. 声明 `schema: "bizsim-funnel-cohort/1"`、`horizon_months`（3–36）及至少包含 `base` 与 1 个压力对比策略（如高退货或私域提复购）的 `strategies[]`。
2. `retention_rates` 长度必须等于 `horizon_months` 且 `retention_rates[0] === 1`；在 `scenarios/SCENARIOS.md` 的 `## Scenario Matrix` 中 1-to-1 对齐每个策略。

## 3. 执行验算与门禁
1. 运行 `./bin/bsim calc <run> --project` 校验分渠道无辛普森坍缩、双轴回本（单位队列轴 vs 日历现金轴）及无上界倒推保本复购单数。
2. 推进前必过 `./bin/bsim check <run> --gate scenario` 与 `--gate structure`，并在 `DECISION.json` 引用 `fc.*.v1`。
