---
status: 已结
opened: 2026-12-26
type: Feature
review: user
reviewed: 2026-12-26
reviewer: human:bowhead
review_note: AC1: tests/lib/gates/basis-v13.e2e.ts (bsim basis --write, checkViewAgreement, v12 compat, 7f091153); AC2: tests/lib/method/basis-admission.e2e.ts + tests/lib/method/whatif-scenarios.e2e.ts (5-state admission, conditional_refs, multi-scenario calc/reconcile, ea52b5ba); AC3: tests/lib/gates/brief-v13-crosscheck.e2e.ts (4-way briefCrossCheck + --sync-facts, 943eca35); AC4: pnpm verify --strict-warnings 32/32 PASS + subagent audits 94717d86 & 44976157 APPROVED + human acceptance on 2026-12-26
---

# Issue: 数字真源脊柱 v13：依据单源投影、what-if 多情景重算与简报四向对账（#11/#12/#1）

> 研究来源：[live-run-reliability-and-trust-ux](../../research/2026-12-26-live-run-reliability-and-trust-ux/README.md) · [定稿底稿](../../research/2026-12-26-live-run-reliability-and-trust-ux/live-run-reliability-and-trust-ux.md)

## 问题与期望结果

当前数字真源链路存在三处致命断层：
1. **Basis 双视图漂移与毒数据闯入计算（`#11`）**：`checkViewAgreement` 显式排除了 `value`、`unit`、`time_scope`，`BASIS.md` 与 `basis.json` 差 10 倍也能过门禁；`numericBasisValues` 不过滤 `status` / `use_mode`，`conflicting` / `stale` / `excluded` / `blocked` 项照样被 `bsim calc` 算进 `base`；
2. **`what-if` 情景矩阵脱钩（`#12`）**：`base` 由 `bsim calc` 确定性重算，但 `SCENARIOS.md` 里最影响拍板的 `upside` / `downside` `outputs` 与 `delta` 门禁仅验非空，实际靠模型心算手填；
3. **简报四向跨文档断链（`#1`）**：`checkBrief` 未对账 `basis.json`、`model.json`/`timeseries.json`、`panel/verdicts/*.json` 及最新 `VALIDATE.md` / `DISPOSITION.md`，关键缺口、反对席位或延后风险可能从决策台静默消失，未算过的数字也可能冒充公式重算值。

期望结果：以 `RUN_SCHEMA_VERSION = 13` 分层启用强门禁（v7–v12 历史归档零破坏），打通 `basis.json`（唯一结构化输入源）→ `model.json`（多情景确定性重算）→ `DECISION.json`（四向机器对账）的数字真源脊柱。

## 当前情况

- 当前 `RUN_SCHEMA_VERSION = 12`（见 [state.ts](../../packages/bizsim-pack/src/lib/state.ts)）。
- Basis 门禁与计算准入位于 [gates/basis.ts](../../packages/bizsim-pack/src/lib/gates/basis.ts) 与 [calc.ts](../../packages/bizsim-pack/src/lib/calc.ts)。
- `what-if` 运行时与矩阵校验位于 [what-if.ts](../../packages/bizsim-pack/src/lib/methods/what-if.ts) 与 [studio-helpers.ts](../../packages/bizsim-pack/src/lib/methods/studio-helpers.ts)。
- 简报核心与门禁位于 [brief-core.ts](../../packages/bizsim-pack/src/lib/brief-core.ts) 与 [gates/brief.ts](../../packages/bizsim-pack/src/lib/gates/brief.ts)。
- 对应调研结论 `#11`、`#12`、`#1` 已定稿并通过定性前对抗自审，本卡停在 `推敲中` 供用户 Review。

## 未决问题

- 本卡包含 **2 个 `class: protected` 变更**（`basis-single-source-v13` 涉及 `RUN_SCHEMA_VERSION = 13` 语义升级，`brief-four-way-crosscheck` 涉及 `DECISION.json` 强对账与溯源边界），请确认范围与后续人工 `Approval` 安排。
- 请确认 `conditional` 状态项准入策略：禁止标 `use_mode: base`，但在 `use_mode: scenario|sensitivity` 下允许进入确定性计算并强制由引擎透出 `conditional_refs` 标黄提示。

## 下一步

用户审阅确认并授权 `protected` 方向后，执行 `pnpm backlog:move 2026-12-26-02-numeric-truth-spine-v13 --status 待落地`，按顺序逐片开启 `basis-single-source-v13` → `whatif-multi-scenario-calc` → `brief-four-way-crosscheck`（`protected` 变更开工前须补齐人工 `Approval`）。

## 方案与取舍

- **`#11` Basis 单源投影与准入策略**：
  - 新增 `bsim basis --write <run>`（须持 `withGuardedCaseLock`，硬拒绝冻结后/已结案/阻塞/已替代运行，仅允许 `phase === 'basis' && state.basis_digest === null` 时执行）：经 `document.ts` 精确替换 `basis/BASIS.md` 的 `## Basis Items` 表格片段（完整保留其余章节，文法异常 Fail-Closed），同步纳入 `carrier-consistency.spec.ts` 校验；
  - `checkViewAgreement` 纳入归一化数值/量纲/时间口径一致校验（兼容千分位与反引号，零容忍量级偏差）；封堵矛盾组合（`status: conditional` 禁标 `use_mode: base`，`missing`/`conflicting`/`stale`/`excluded` 强制 `use_mode: blocked`）；
  - `calc.ts` 将裸 `numericBasisValues` 升级为单一准入函数 `eligibleBasisForCalc`（硬拒绝 5 态 `missing`/`conflicting`/`stale`/`excluded`/`blocked` 闯入一切确定性计算，`conditional` 放行并自动透出 `conditional_refs: B-*[]`）；同步修订 [simulation-method.md](../../docs/architecture/simulation-method.md) 与 [basis/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/basis/SKILL.md)；
  - 升 `RUN_SCHEMA_VERSION = 13`，v7–v12 历史归档案件零破坏；开工第一步全仓排查并同步迁移硬编码 `run_schema_version === 12` 的测试断言（如 `tests/cli/runs.e2e.ts`），并在涉及 `presets/lead/skills/` 改动时按 `docs/engineering/evaluation.md` 在 Delivery Record 记录 `pnpm probe:eval -- --self-check` 结果。
- **`#12` `what-if` 多情景确定性引擎**：
  - 激活 `scenarios/model.json.scenarios[]`（`{ id, label?, overrides?: Record<"B-*", number>, uncomputed_reason? }`，`base` 的 `overrides` 为空）；所有 `overrides` 键须通过 `#11` 同款 5 态准入并满足 `DRIVER_DOMAIN_RULES` 与同单位同量纲规则；
  - `bsim calc <run>` 统一重算 `derived[]`（`base`）及每个声明情景的 `outputs` 与相对 `base` 的 `deltas`；无法走闭式公式的定性冲击情景必填非占位 `uncomputed_reason`；
  - 纯函数沉淀到 [what-if.ts](../../packages/bizsim-pack/src/shared/what-if.ts)（Host/CLI/Gate/Client 同源计算）；v13+ `checkWhatIfScenario` 校验 `SCENARIOS.md ## Scenario Matrix` 与 `model.json.scenarios[]` 一一对应且引用值一致。
- **`#1` `DECISION.json` 四向跨文档硬对账**：
  - 补齐 v13 `DECISION.json` 机器链接字段（`gaps[].basis_ref`、`change[].metric_id` / `scenario_id` / `strategy_id` / `formula_ref`，同步更新模板与 `synthesize/SKILL.md`）；
  - 在 `checkBrief` 新增结构化 `briefCrossCheck`（`run_schema_version >= 13` 强门禁，v9–v12 豁免）：① 对账 `basis.json`（`B-*` 存在性、`decision_critical` 缺口必进 `gaps[]`、`change[].current` 一致）；② 对账 `model.json`/`timeseries.json`（公式确在本案算出，非 `not_computed` 行按 `effect_kind` 区分 `level`/`duration`/`ratio`/`ending_cash` 与 `delta` 精确匹配）；③ 对账 `panel/verdicts/*.json`（`quick_review` 豁免，`oppose`/`strong_oppose` 必进 `against.dissent[]`）；④ 对账最新 `VALIDATE.md` 与 `DISPOSITION.md`（`quick_review` 豁免，区分 `pev/a` 与活跃 `pev/c`，`defer` 的 `CRITICAL`/`MAJOR` finding 归一化小写后必进 `instrument.validation.conditions[]` 且状态非 `satisfied`）；
  - 新增 `bsim brief --sync-facts <run>` 自动预填/同步客观事实字段，单一对账函数服务 `checkBrief` 与后续 `projection.ts`。
- **取舍**：放弃把公式放进 `BASIS.md`，放弃自动迁移 v7–v12 历史案，放弃在本卡同步修改 UI（交互与展示归入后续双沙盘与决策台卡，保持 `R-049` 边界干净）。
- **禁区与触发器核对**：守住 [R-019](../../openspec/rejected/run.md#r-019)（`bsim` 单写者）、[R-028](../../openspec/rejected/run.md#r-028)（v13 分层兼容 v7–v12）、[R-032](../../openspec/rejected/artifacts.md#r-032)（`BASIS.md` 只存声明输入）、[R-033](../../openspec/rejected/artifacts.md#r-033)（无静默单位换算）、[R-034](../../openspec/rejected/artifacts.md#r-034)（`DECISION.json` 单简报源）、[R-035](../../openspec/rejected/artifacts.md#r-035)（专家席位不平均）、[R-049](../../openspec/rejected/repo.md#r-049)；已排查 [triggers.md](../../openspec/triggers.md)（保持 `T-003` Monte Carlo 延后）。

## OpenSpec 落点

- capability: `openspec/specs/artifacts/basis/spec.md`, `openspec/specs/artifacts/scenarios/spec.md`, `openspec/specs/artifacts/decision-brief/spec.md`, `openspec/specs/run/gates/spec.md`
- 入口: `bsim basis --write`、`bsim calc`、`bsim brief --sync-facts`、`bsim check --gate basis|scenario|brief`、`basis` / `simulate` / `synthesize` skills
- 看到: `basis.json` 成为唯一结构化输入源；多情景 `upside`/`downside` 由确定性引擎重算并对账；`DECISION.json` 与四份底层真源实现机器闭环对账并输出结构化对账结果
- 反例: `BASIS.md` 与 `basis.json` 数量级差 10 倍却过 `basis` 门禁；`conflicting`/`stale`/`blocked` 项参与 `bsim calc`；`SCENARIOS.md` `downside` 手填错数过 `scenario` 门禁；`DECISION.json` 遗漏 `decision_critical` 缺失项或 `oppose` 专家席位却过 `brief` 门禁；v12 历史归档夹具因 v13 门禁而回归失败
- 证据面: `tests/lib/gates/artifact-gates.spec.ts`、`tests/lib/gates/scenario.spec.ts`、`tests/lib/gates/brief.e2e.ts`、`tests/lib/method/calc.spec.ts`、`tests/lib/method/round1-numeric-truth.spec.ts`、`tests/lib/case/compat.e2e.ts`、`tests/contracts/carrier-consistency.spec.ts`、`tests/contracts/owner-pair-parity.spec.ts`、`pnpm verify`
- 明确不做: 不自动迁移 v7–v12 历史案件、不做静默币种/单位换算、不引入自由表达式/Monte Carlo、不在本卡修改驾驶舱 UI 组件

## 验收标准

- **AC1**：`bsim basis --write <run>` 持锁且拒绝冻结后/已结案/阻塞/已替代运行，经 `document.ts` 仅替换 `## Basis Items` 表格并保留其余章节；`checkViewAgreement` 拦下数值/量纲/时间口径偏差；封堵 `conditional + base` 及 4 态非 `blocked` 矛盾组合；`RUN_SCHEMA_VERSION = 13` 且 v7–v12 归档夹具零回归。
- **AC2**：`eligibleBasisForCalc` 硬拒绝 5 态（`missing`/`conflicting`/`stale`/`excluded`/`blocked`）进入确定性计算，依赖 `conditional` 时引擎强制透出 `conditional_refs`；`bsim calc` 重算 `model.json.scenarios[]` 的 `outputs` 与 `deltas`（定性情景必填非占位 `uncomputed_reason`）；v13+ `checkWhatIfScenario` 对账 `SCENARIOS.md` 情景矩阵。
- **AC3**：v13 `DECISION.json` 补齐机器链接字段，模板与 `synthesize/SKILL.md` 同步；`checkBrief` 的 `briefCrossCheck` 完成四向硬对账（`change[]` 按 `effect_kind` 精确区分水平值与 `delta`，归一化 `defer` 的 `CRITICAL`/`MAJOR` findings 强制入 `conditions[]`）；`bsim brief --sync-facts <run>` 确定性预填客观事实字段。
- **AC4**：`carrier-consistency.spec.ts`、`owner-pair-parity.spec.ts`、`compat.e2e.ts`、`pnpm verify`、`pnpm test` 全绿；两项 `protected` 变更获人工 `Approval` 与独立复审。

## Change map

- change_count: 3
- changes: basis-single-source-v13, whatif-multi-scenario-calc, brief-four-way-crosscheck
- why_this_many: 按能力域与 `protected` 审批边界拆为 3 片：① `basis-single-source-v13`（`protected`，升 v13，`artifacts/basis` + `run/gates`）；② `whatif-multi-scenario-calc`（`standard`，`artifacts/scenarios` + `artifacts/basis`）；③ `brief-four-way-crosscheck`（`protected`，`artifacts/decision-brief` + `run/gates`），严守 `R-049` 上限。
- not_split_because: 三片构成 `basis.json → model.json → DECISION.json` 连续的 v13 数字真源脊柱，顺序落地后共同闭环。
- landing_order: basis-single-source-v13 → whatif-multi-scenario-calc → brief-four-way-crosscheck

## 落地关联

- change: `basis-single-source-v13` (archived 2026-12-26)
- change: `whatif-multi-scenario-calc` (archived 2026-12-26)
- change: `brief-four-way-crosscheck` (archived 2026-12-26)
