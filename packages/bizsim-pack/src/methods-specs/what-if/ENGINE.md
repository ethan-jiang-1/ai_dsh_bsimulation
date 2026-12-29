---
id: what-if
version: 1
skill_name: sim-what-if
status: core
title_zh: 单点经营与保本测算
title_en: Single-Point Unit Economics & Breakeven
boss_question_zh: 正常跑起来后，每天卖多少单不亏？静态多久能回本？
boss_question_en: At steady state, how many daily units break even and how many months to static payback?
artifact_file: scenarios/model.json
schema_tag: what-if/1
specimen_id: cafe-payback
use_when:
  - 静态单店保本测算、目标回本单量、单期毛利、人效或现金跑道测算
  - 核心问题聚焦稳态单位经济模型，无多期爬坡、跨月留存或采购提前期
avoid_when:
  - 涉及 3–60 期拓店爬坡、分期投入、账期滞后与中途资金断流（改用 multi-period-cashflow）
  - 涉及付费投流、高退货率与分月复购留存队列（改用 funnel-cohort）
  - 涉及起订量 MOQ、采购提前期、FIFO 批次账龄与压货清仓（改用 inventory-working-capital）
  - 涉及多 SKU 多渠道抽佣阶梯、团购满减与老客分流侵蚀（改用 pricing-channel-mix）
required_anchors:
  - 客单价或单杯售价 (货币/单)
  - 单位毛利率 (0..1)
  - 固定月支出 (货币/月)
  - 初始总投入或可用现金 (货币)
  - 目标回本周期或营业天数 (月 / 天)
key_formulas:
  - calc.breakeven_daily_units.v1
  - calc.cac.v1
  - calc.human_efficiency.v1
  - calc.ltv.v1
  - calc.revenue.v1
  - calc.runway.v1
  - calc.static_payback_months.v1
  - calc.target_payback_daily_units.v1
  - calc.unit_contribution_after_fixed.v1
---

# 单点经营与保本测算流程（`what-if`）

## 1. 开算前依据核对（Basis 锚点）
1. 在 `basis/basis.json` 冻结同一币种与基准量级的数值依据，严禁混用“万元”与“元”（遵循 `R-033`）。
2. 所有用于公式的参数必须对应 `usable` 或 `conditional` 状态的 `B-*` 编号，缺失或冲突项严禁带入算式。

## 2. 编写 `scenarios/model.json` 与 `scenarios/SCENARIOS.md`
1. 在 `derived[]` 中声明封闭公式 `calc.*.v1` 及 `inputs` 绑定关系，在 `drivers[]` 中声明合理滑块边界与步长。
2. 在 `scenarios[]` 中至少包含 `base` 与 1 个对比情景（覆写关键驱动项），并与 `scenarios/SCENARIOS.md` 的 `## Scenario Matrix` 行 1-to-1 对齐。

## 3. 执行验算与门禁
1. 运行 `./bin/bsim calc <run> --project` 生成确定性输出并同步回填 Markdown 表格，禁止手抄衍生数字。
2. 推进阶段前必过 `./bin/bsim check <run> --gate scenario` 与 `--gate structure`。
