---
status: 已修
opened: 2026-12-13
severity: P1
fix: multi-period-cashflow-contract-hardening
family: multi-period-cashflow-contract-hardening
review: agent
reviewed: 2026-12-13
reviewer: subagent:5aaae149-0335-4cf3-b85c-6abdeb5fa60c
review_note: backlog:prove-red BUG-730-lead-carriers-omit-multi-period-cashflow-routing RED then GREEN
---

# BUG-730: Shipped Lead carriers (CURRENT.md, bsim status, simulate skill, reference/PHASES|OWNERS|EVIDENCE.md) omit simulation.method and multi-period-cashflow routing

## 症状

初始化并推进一个 `--method multi-period-cashflow` 案件时，Lead 赖以发现阶段目标、读取状态与进入建模阶段的随包指令载体仍完全停留在 `what-if` 单方法前提下：
1. 生成的 `CURRENT.md` 指南（由 `deriveCompass` 派生）既不显示当前案件的 `simulation` 方法，也不引导加载 `multi-period-cashflow` 技能或产出 `scenarios/timeseries.json`；
2. `bsim status <runDir>` 输出 JSON 只有 `['run_id', 'run_type', 'language', 'phase', 'status', 'run_schema_version', 'agent_pack', 'pack_accept', 'iteration', 'revision', 'active_decision', 'active_candidate', 'session_id']`，完全没有 `simulation` 字段；
3. `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md` 硬编码撰写 `scenarios/model.json` 与 `## Derived Metrics`，且未在步骤中按 `simulation.method` 分流加载 `multi-period-cashflow` 技能；
4. 案件 `scaffold/templates/run/reference/{PHASES,OWNERS,EVIDENCE}.md` 仍无条件写死模拟产物为 `scenarios/model.json`。

这违反：
- `openspec/specs/agent/orchestration/spec.md` §"Shipped carriers stay aligned with phase and gate contracts"（随包技能与手册须与机器阶段/门禁产物契约保持一致）及 §"Case manual and shipped skills stay self-contained and machine-aligned with CLI and gates"；
- `openspec/specs/run/protocol/spec.md` & `openspec/specs/run/gates/spec.md`（`CURRENT.md` 与 `bsim status` 需如实投影案件派生状态）。

## 根因

`trigger → mechanism → symptom`：
1. Trigger：新建或打开一个 `simulation.method === 'multi-period-cashflow'` 的案件并进入 Lead 执行链（`CURRENT.md` → `simulate` 技能 → `reference/*`）。
2. Mechanism：Wave 2/3 引入了 `state.simulation` 与按需技能 `presets/lead/skills/multi-period-cashflow/SKILL.md`，但未更新 4 处上游引导载体：
   - `packages/bizsim-pack/src/lib/navigation.ts` (`deriveCompass`) 与 `packages/bizsim-pack/src/lib/gates/structure.ts`（`CURRENT.md` 单一来源契约校验）未纳入 `- simulation:` 或方法路由提示；
   - `packages/bizsim-pack/scripts/bsim/args.ts` (`statusOf`) 漏掉 `simulation: simulationMethodOf(state)`；
   - `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md` 缺少当案件为 `multi-period-cashflow` 时转入 `multi-period-cashflow` 技能/产物路径的明确分支；
   - `packages/bizsim-pack/scaffold/templates/run/reference/{PHASES,OWNERS,EVIDENCE}.md` 仅列出 `scenarios/model.json`。
   于是在真实端到端多期现金流案件中，Lead 读 `CURRENT.md` → `simulate` 后直接写入 `scenarios/model.json`，并在 `bsim advance --to simulated` 时卡死于 `structure`/`scenario` 门禁。
3. Boundary：常驻预设补丁预算（`R-015`：`lead <= 6200 B`、`totals <= 16500 B`、`skillCatalog <= 2200 B`）不得超限；`what-if` 既有案件 `CURRENT.md` 与技能路由保持完整清晰；`CURRENT.md` 与 `checkStructure` 对派生字段单一权威的校验须同步演进（禁止静态/手写漂移）。
4. Falsifier：若 `statusOf`、`deriveCompass`、`simulate/SKILL.md` 与 `reference/*` 显式投影并按 `simulation.method` 分流（同时通过 `carrier-consistency.spec.ts` 与 `surface` 预算校验），则新初始化 `multi-period-cashflow` 案件的 `CURRENT.md` 与 `bsim status` 会明确展示 `multi-period-cashflow` 与 `scenarios/timeseries.json`。

## 复现

使用打包 CLI `packages/bizsim-pack/scripts/bsim/cli.mjs`：
1. 运行 `node packages/bizsim-pack/scripts/bsim/cli.mjs init --workspace <ws> --bp tests/fixtures/bp/sample.md --type decision_review --slug cf-nav --method multi-period-cashflow`；
2. 读取 `<runDir>/CURRENT.md` 并执行 `node packages/bizsim-pack/scripts/bsim/cli.mjs status <runDir>`；
3. 读取 `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`。

实测观测输出（2026-12-13 验证）：
```text
[PROBE 10 - CURRENT.md / bsim status] {
  currentMdMentionsCashflow: false,
  statusJsonKeys: [
    'run_id', 'run_type', 'language', 'phase', 'status',
    'run_schema_version', 'agent_pack', 'pack_accept',
    'iteration', 'revision', 'active_decision',
    'active_candidate', 'session_id'
  ]
}
```
同时 `presets/lead/skills/simulate/SKILL.md` 未提及 `multi-period-cashflow` 或 `scenarios/timeseries.json`。

## 本该红的检查

`tests/contracts/carrier-consistency.spec.ts` 仅验证了 `multi-period-cashflow/SKILL.md` 文件存在且文中只写了合法 CLI 动词，未检查 `CURRENT.md`、`bsim status`、`simulate` 技能和 `reference/*` 是否在 `multi-period-cashflow` 案件中完成闭环分流。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-724
- 同组: BUG-724
- 不并组: BUG-721/722/723/726 (already fixed in Change 1: host-typed-tools-and-calc-hardening)

## 修好判据

- 永久回归: tests/contracts/carrier-consistency.spec.ts :: multi-period-cashflow cases expose simulation method in CURRENT.md and bsim status and route simulate carriers to timeseries.json
- 边界要求：`sizes.presets.lead.patchBytes <= 6200` 与 `sizes.totals.skillCatalogBytes <= 2200` 保持绿灯（`R-015`）；`what-if` 案件路由与 `checkStructure` 校验同步匹配，不破坏旧 `v7..v11` 只读可读性（`R-028`）。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "multi-period-cashflow cases expose simulation method in CURRENT.md and bsim status and route simulate carriers to timeseries.json" tests/contracts/carrier-consistency.spec.ts` -> failed: `did not match /^- simulation: multi-period-cashflow$/m`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-730-lead-carriers-omit-multi-period-cashflow-routing`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/navigation.ts
+++ b/packages/bizsim-pack/src/lib/navigation.ts
@@ -242,7 +242,6 @@
     `- run_type: ${current.run_type}`,
     `- posture: ${postureSummary(runDir)}`,
     `- language: ${language}`,
-    `- simulation: ${simulationMethodOf(current).method}`,
     `- iteration: ${current.iteration}`,
     `- schema: ${current.run_schema_version ?? 'legacy'}`,
     `- active_decision: ${current.active_decision ?? 'none'}`,
```

## 修复关联

- `packages/bizsim-pack/src/lib/navigation.ts`
- `packages/bizsim-pack/scripts/bsim/args.ts`
- `packages/bizsim-pack/src/lib/gates/structure.ts`
- `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`
- `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`
- `tests/contracts/carrier-consistency.spec.ts`
- `openspec/specs/agent/orchestration/spec.md`
