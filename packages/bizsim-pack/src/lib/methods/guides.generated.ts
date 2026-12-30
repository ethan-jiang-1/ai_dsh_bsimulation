/**
 * Auto-generated Node-only modeling SOP guides derived from
 * `packages/bizsim-pack/src/methods-specs/<id>/ENGINE.md` Markdown bodies.
 * Do not hand-edit; run `pnpm manifests:gen`.
 */

/** Modeling SOP Markdown bodies keyed by registered simulation method ID. */
export const SIMULATION_METHOD_GUIDES: Readonly<Record<string, string>> = {
  'what-if': '# 统一因果 What-If 推演引擎流程（`what-if` v2 / `bizsim-causal-what-if/2`）\n\nBizSim 以单一强核 **统一因果 What-If v2** 辅助面向未来的探索型 Business Plan（遵循双面架构：后台严谨量纲/无环/概率核验，前台零黑话中文算式与白话决策视角）。同时保留 `what-if/1`（9 条 `calc.*.v1` 单点公式）向后只读兼容。\n\n## 1. 开算前问数（WWHTBT / 发现驱动）\n1. 不逼用户猜 20 个单点精准数字：先抓决定成败最致命的 **≤3 个未知前提**，鼓励给「最差 / 正常 / 最好」区间（对应 `dist: { kind: "triangular", low, mode, high }`）。\n2. 在 `basis/basis.json` 冻结统一 ISO 币种（`CNY`/`USD`/`EUR` 等，严禁 `万元`/`¥`/`kCNY`，遵循 `R-033`）与一致时间粒度（如 `ratio/month` 流失率、`CNY/(customer*month)` 客单价）。\n3. `status: "usable" | "conditional"` 可入正向计算（`conditional` 沿因果链自动透传 `conditional_refs`）；`status: "missing"` **严禁进入正向计算**，只可作为 `goal_seeks[].input_id` 反算保底底线。\n\n## 2. 4 套探索型 BP 参考蓝图骨架（挂在 `what-if` 底下）\n- `growth-ramp-cashflow`（扩店/扩张爬坡与资金谷底）：必查分期建店/设备投入、爬坡期折算（`lag`）、固定房租人工与总部开销、最低现金水位（`min_cash`）。\n- `subscription-cohort`（订阅/SaaS 客户留存与阶梯成本）：必查客户存量池递推（`stock` + `prev()`）、客户流失率（`ratio/month`）、单客可变算力/交付成本、阶梯固定团队开销（`step_tier`）、最低现金水位。\n- `rd-milestone-runway`（研发里程碑与零收入跑道）：必查前期零收入研发烧钱期（`if_period_gte`）、回款/验收账期滞后（`lag`）、固定人力/折旧、最低现金水位。\n- `unit-econ-channel`（单店/渠道单元经济与保本反算）：必查结算单价、毛利率/变动成本、固定月支出。\n\n## 3. 编写 `scenarios/model.json`（`bizsim-causal-what-if/2`）\n1. 必填顶层字段：`schema: "bizsim-causal-what-if/2"`、`blueprint`（可选）、`title_zh`、`period_unit`（`week | month | quarter | year`）、`horizon`（`1..60`）、`nodes[]`、`scenarios[]`（至少含 `base` 与 1 个对比方案）。\n2. 4 类受控节点（硬护栏：`nodes <= 60`、`vital_lever <= 12`、当期拓扑无环）：\n   - `input`：`id`, `label_zh`, `basis_ref`（`B-*`）, `unit`, 可选 `schedule`（`{ "1": 2, "2": 1 }` + `default_value`）、`vital_lever: true`、`range: { min, max, step }`、`dist`、`red_team_note`。\n   - `formula`：限 14 个纯算子 `add | sub | mul | div | min | max | clamp | ceil | floor | if_gt | if_period_gte | step_tier | prev | lag`；跨期反馈**必须**用 `prev()`（引用 `stock`）或 `lag()`（`lag_periods >= 1`）。\n   - `stock`：`init_input` 或 `init_value`、`delta`（量纲须为 `stock/period`）、`floor`（资金余额常设 `null` 允许负值显露缺口）。\n   - `summary`：`agg`（`sum | min | max | avg | ending | first_period_gte | payback`）、`target`、可选 `threshold`、`is_headline: true`。\n3. 4 大内置分析视角（对应 4 个闭式 `formula_ref`，严格通过 `DECISION.json` 校验）：\n   - `calc.causal_eval.v2`：正向多方案对比与滑块求值\n   - `calc.causal_tornado.v2`：`tornado: { summary_id, perturbation_pct }` 敏感性排行\n   - `calc.causal_goalseek.v2`：`goal_seeks: [{ input_id, summary_id, comparator, target_value, lo, hi }]` 反向保底求解（无解诚实返 `unachievable_in_bounds`）\n   - `calc.causal_mc.v2`：`monte_carlo: { seed, trials, headline_id, success_comparator, success_threshold, trajectory_node_id? }` 固定种子区间把握（`trials <= 5000`，逐比特可复现）\n\n## 4. 确定性投影与红蓝/盲审闭环\n1. 运行 `./bin/bsim calc <run> --project` 自动计算 `computed` 并将 `## Derived Metrics`、`## Formula Ledger`（中文人话算式表）与 `## Scenario Matrix` 投影进 `scenarios/SCENARIOS.md`。\n2. **红队事前验尸（`critic`）**：直接攻击 `## Formula Ledger` 检查蓝图漏项（流失、账期、爬坡延迟、阶梯固定费跃升），提出可回填为压力情景的定量攻击参数与硬止损线。\n3. **独立盲审（`validator`）**：不读 `EXECUTE.md`，对照中文算式表与 `model.json` 核查血缘透传、`missing` 未入正向计算、以及红队 `CRITICAL` 风险未被 `DECISION.json` 抹平。\n4. 推进阶段前必过 `./bin/bsim check <run> --gate scenario` 与 `--gate structure`。',
}

/** Return the modeling SOP Markdown body for one registered method, or throw fail-closed. */
export function getSimulationMethodGuide(id: string): string {
  if (!Object.hasOwn(SIMULATION_METHOD_GUIDES, id)) {
    throw new Error(`unknown simulation method guide: ${id}`)
  }
  const found = SIMULATION_METHOD_GUIDES[id]
  if (!found) throw new Error(`unknown simulation method guide: ${id}`)
  return found
}
