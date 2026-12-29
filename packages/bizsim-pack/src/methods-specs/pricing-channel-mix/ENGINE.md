---
id: pricing-channel-mix
version: 1
skill_name: sim-pricing-channel-mix
status: core
title_zh: 定价促销与渠道抽佣
title_en: Pricing, Promotions & Channel Mix
boss_question_zh: 上团购抽佣加满减还被洗走老客，销量得涨多少才保平不倒贴？
boss_question_en: After discounts, channel commissions, and cannibalization, how much incremental lift is needed to break even?
artifact_file: scenarios/pricing-mix.json
schema_tag: bizsim-pricing-mix/1
specimen_id: meituan-promo-mix
use_when:
  - 餐饮、美业或零售门店评估美团、抖音团购、满减券与多渠道多 SKU 抽佣阶梯
  - 核心担心“正价老客被低毛利团购洗走（分流侵蚀）”或保底抽佣导致卖得越多亏得越多
avoid_when:
  - 仅做单品稳态保本且无渠道分流或抽佣差异（改用 what-if）
  - 核心关注多期扩店 CapEx 与现金流谷底（改用 multi-period-cashflow）
  - 核心关注广告投流转化与跨月队列复购回本（改用 funnel-cohort）
  - 核心关注备货 MOQ、采购交期与压货清仓（改用 inventory-working-capital）
required_anchors:
  - 各 SKU × 渠道基准销量 base_units 与吊牌价 list_price
  - 折扣比例 discount_ratio、商家券与平台补贴口径
  - 渠道抽佣比例 commission_ratio、保底抽佣 min_commission_per_order 与计佣基数 (pocket|list)
  - 支付通道费率、履约成本与单位进货成本 unit_cogs
  - 有向老客分流迁移边 migrations[] (来源格 -> 去向格迁移量)
key_formulas:
  - pm.blended_net_margin.v1
  - pm.breakeven_volume_lift_ratio.v1
  - pm.cannibalization_drag.v1
  - pm.channel_fee_ratio.v1
  - pm.contribution_delta_vs_base.v1
  - pm.discount_leakage.v1
  - pm.negative_margin_cell_count.v1
  - pm.total_net_contribution.v1
---

# 定价促销与渠道抽佣推演流程（`pricing-channel-mix`）

## 1. 开算前依据核对（Basis 锚点）
1. 冻结明确 ISO 币种与单期时间标签（`day|week|month|quarter|year`），所有比例字段统一使用小数 `0..1` 避免百倍量级误用（`R-033`）。
2. 当拉新销量涨幅未知时可声明 `mode: "reverse_breakeven"` 并用 `solved_for_basis_ref` 指向 `status: "missing"` 的 `B-*` 项，直接读取闭式保本增量涨幅。

## 2. 编写 `scenarios/pricing-mix.json` 与 `scenarios/SCENARIOS.md`
1. 声明 `schema: "bizsim-pricing-mix/1"`、`period_label` 及至少包含 `base` 与 1 个促销对比策略的 `strategies[]`；每条 `migrations[]` 迁移出量不得超过来源格可用基准销量。
2. 在 `scenarios/SCENARIOS.md` 的 `## Scenario Matrix` 中 1-to-1 对齐每个策略的 `trigger` 与 `human_owner`。

## 3. 执行验算与门禁
1. 运行 `./bin/bsim calc <run> --project` 校验净到手价瀑布守恒、有向零和迁移、老客分流侵蚀额及与假设拉新无关的闭式保本增量涨幅（负边际贡献诚实输出 `unachievable_negative_margin` 与 `null`）。
2. 推进前必过 `./bin/bsim check <run> --gate scenario` 与 `--gate structure`，并在 `DECISION.json` 引用 `pm.*.v1`。
