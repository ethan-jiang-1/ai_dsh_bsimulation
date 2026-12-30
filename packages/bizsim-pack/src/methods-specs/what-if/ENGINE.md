---
id: what-if
version: 2
skill_name: sim-what-if
status: core
title_zh: 统一因果 What-If 推演引擎
title_en: Unified Causal What-If Engine
boss_question_zh: 这个探索型计划最靠哪几个前提支撑？最坏情况会不会中途断流？保底底线在哪里？
boss_question_en: Which assumptions make or break this exploratory plan, where is the cash trough, and what threshold keeps it viable?
artifact_file: scenarios/model.json
schema_tag: bizsim-causal-what-if/2
specimen_id: bp-chain-expansion
use_when:
  - 探索型 Business Plan（新消费扩张、AI/B2B SaaS 0→1、硬科技研发/产线转型、新渠道/新模式）统一因果推演
  - 同时支持单期（T=1）与 1..60 期动态存量-流量递推、敏感性排行、未知假设反向保底求解与固定种子不确定性区间
  - 兼容历史 what-if/1 静态单点单元经济公式（calc.*.v1）
avoid_when:
  - 需要多阶段投资/放弃/转向实物期权树（留待 T-039 decision-tree 触发）
  - 需要多方竞争对手动态博弈均衡推演（留待 T-040 wargame 触发）
required_anchors:
  - 可用资金/预算起点与固定支出 (ISO 币种 / 币种每期)
  - 关键驱动变量及其低/中/高不确定区间（WWHTBT 最致命 ≤3 个前提）
  - 时间粒度与推演跨度 (week / month / quarter / year, 1..60 期)
  - 跨期滞后或爬坡参数（如回款账期、爬坡月数、流失率 ratio/month）
  - 待反算的未知保底项（允许 missing 状态走 Goal-Seek，禁入正向计算）
key_formulas:
  - calc.breakeven_daily_units.v1
  - calc.cac.v1
  - calc.causal_eval.v2
  - calc.causal_goalseek.v2
  - calc.causal_mc.v2
  - calc.causal_tornado.v2
  - calc.human_efficiency.v1
  - calc.ltv.v1
  - calc.revenue.v1
  - calc.runway.v1
  - calc.static_payback_months.v1
  - calc.target_payback_daily_units.v1
  - calc.unit_contribution_after_fixed.v1
---

# 统一因果 What-If 推演引擎流程（`what-if` v2 / `bizsim-causal-what-if/2`）

BizSim 以单一强核 **统一因果 What-If v2** 辅助面向未来的探索型 Business Plan（遵循双面架构：后台严谨量纲/无环/概率核验，前台零黑话中文算式与白话决策视角）。同时保留 `what-if/1`（9 条 `calc.*.v1` 单点公式）向后只读兼容。

## 1. 开算前问数（WWHTBT / 发现驱动）
1. 不逼用户猜 20 个单点精准数字：先抓决定成败最致命的 **≤3 个未知前提**，鼓励给「最差 / 正常 / 最好」区间（对应 `dist: { kind: "triangular", low, mode, high }`）。
2. 在 `basis/basis.json` 冻结统一 ISO 币种（`CNY`/`USD`/`EUR` 等，严禁 `万元`/`¥`/`kCNY`，遵循 `R-033`）与一致时间粒度（如 `ratio/month` 流失率、`CNY/(customer*month)` 客单价）。
3. `status: "usable" | "conditional"` 可入正向计算（`conditional` 沿因果链自动透传 `conditional_refs`）；`status: "missing"` **严禁进入正向计算**，只可作为 `goal_seeks[].input_id` 反算保底底线。

## 2. 4 套探索型 BP 参考蓝图骨架（挂在 `what-if` 底下）
- `growth-ramp-cashflow`（扩店/扩张爬坡与资金谷底）：必查分期建店/设备投入、爬坡期折算（`lag`）、固定房租人工与总部开销、最低现金水位（`min_cash`）。
- `subscription-cohort`（订阅/SaaS 客户留存与阶梯成本）：必查客户存量池递推（`stock` + `prev()`）、客户流失率（`ratio/month`）、单客可变算力/交付成本、阶梯固定团队开销（`step_tier`）、最低现金水位。
- `rd-milestone-runway`（研发里程碑与零收入跑道）：必查前期零收入研发烧钱期（`if_period_gte`）、回款/验收账期滞后（`lag`）、固定人力/折旧、最低现金水位。
- `unit-econ-channel`（单店/渠道单元经济与保本反算）：必查结算单价、毛利率/变动成本、固定月支出。

## 3. 编写 `scenarios/model.json`（`bizsim-causal-what-if/2`）
1. 必填顶层字段：`schema: "bizsim-causal-what-if/2"`、`blueprint`（可选）、`title_zh`、`period_unit`（`week | month | quarter | year`）、`horizon`（`1..60`）、`nodes[]`、`scenarios[]`（至少含 `base` 与 1 个对比方案）。
2. 4 类受控节点（硬护栏：`nodes <= 60`、`vital_lever <= 12`、当期拓扑无环）：
   - `input`：`id`, `label_zh`, `basis_ref`（`B-*`）, `unit`, 可选 `schedule`（`{ "1": 2, "2": 1 }` + `default_value`）、`vital_lever: true`、`range: { min, max, step }`、`dist`、`red_team_note`。
   - `formula`：限 14 个纯算子 `add | sub | mul | div | min | max | clamp | ceil | floor | if_gt | if_period_gte | step_tier | prev | lag`；跨期反馈**必须**用 `prev()`（引用 `stock`）或 `lag()`（`lag_periods >= 1`）。
   - `stock`：`init_input` 或 `init_value`、`delta`（量纲须为 `stock/period`）、`floor`（资金余额常设 `null` 允许负值显露缺口）。
   - `summary`：`agg`（`sum | min | max | avg | ending | first_period_gte | payback`）、`target`、可选 `threshold`、`is_headline: true`。
3. 4 大内置分析视角（对应 4 个闭式 `formula_ref`，严格通过 `DECISION.json` 校验）：
   - `calc.causal_eval.v2`：正向多方案对比与滑块求值
   - `calc.causal_tornado.v2`：`tornado: { summary_id, perturbation_pct }` 敏感性排行
   - `calc.causal_goalseek.v2`：`goal_seeks: [{ input_id, summary_id, comparator, target_value, lo, hi }]` 反向保底求解（无解诚实返 `unachievable_in_bounds`）
   - `calc.causal_mc.v2`：`monte_carlo: { seed, trials, headline_id, success_comparator, success_threshold, trajectory_node_id? }` 固定种子区间把握（`trials <= 5000`，逐比特可复现）

## 4. 确定性投影与红蓝/盲审闭环
1. 运行 `./bin/bsim calc <run> --project` 自动计算 `computed` 并将 `## Derived Metrics`、`## Formula Ledger`（中文人话算式表）与 `## Scenario Matrix` 投影进 `scenarios/SCENARIOS.md`。
2. **红队事前验尸（`critic`）**：直接攻击 `## Formula Ledger` 检查蓝图漏项（流失、账期、爬坡延迟、阶梯固定费跃升），提出可回填为压力情景的定量攻击参数与硬止损线。
3. **独立盲审（`validator`）**：不读 `EXECUTE.md`，对照中文算式表与 `model.json` 核查血缘透传、`missing` 未入正向计算、以及红队 `CRITICAL` 风险未被 `DECISION.json` 抹平。
4. 推进阶段前必过 `./bin/bsim check <run> --gate scenario` 与 `--gate structure`。
