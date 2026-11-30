---
status: 已结
opened: 2026-11-30
type: Task
review: agent
reviewed: 2026-11-30
reviewer: subagent:c6a3d4b9-edb5-4456-97dc-e34d32f89c50
review_note: AC1: openspec/config.yaml rules.specs+context+ops verified via openspec instructions --json; AC2: openspec/schemas/bizsim/schema.yaml DAG+templates verified via openspec schema validate bizsim & lane-ssot.test.mjs; AC3: openspec/methods/issues-to-openspec.md 5-col Catalog+9-step checklist & checks/gates/process.mjs#parseCapabilityCatalog verified via repo-gates.test.mjs; AC4: openspec/triggers.md T-028 & tools/openspec/new-change.mjs discovery hints; AC5: test:checks 64 suites/530 tests, openspec:check, verify:fast 21/21 PASS
---

# Issue: 配对 OpenSpec 控制面（config.yaml、bizsim schema、薄 Catalog 与巡检触发器）

## 问题与期望结果

结合研究题 [`2026-11-30-openspec-specs-truth-and-governance`](../../research/2026-11-30-openspec-specs-truth-and-governance/README.md) 对 DSH 插件双面架构与 `@fission-ai/openspec@2.1.1` 源码的核验，当前 `openspec/` 控制面存在 4 处结构性断点：

1. [`openspec/config.yaml`](../../openspec/config.yaml) 写了 `rules.proposal`/`design`/`tasks`，唯独**空白 `rules.specs`**（导致 delta 编写与 inline sync 合并失去最重要的契约约束），且 `context` 塞入 6.3KB 流程细则却未写清 DSH 插件“确定性软件面 + 模型可见面”双面本质与主 Spec 红线；
2. [`openspec/schemas/bizsim/schema.yaml`](../../openspec/schemas/bizsim/schema.yaml) 的 DAG 仍是 `design.requires: [proposal]`（`specs` 与 `design` 并行，未把契约置于设计之前），`specs` 指令仍沿用通用 CSV 样板，且 [`templates/spec.md`](../../openspec/schemas/bizsim/templates/spec.md) 只给 `## ADDED Requirements`，心理诱导 Coding Agent 不断追加而非 `MODIFIED`/`REMOVED`；
3. [`openspec/methods/issues-to-openspec.md`](../../openspec/methods/issues-to-openspec.md) 的能力表仅列 2 列，缺少面向长期增长的薄 **Capability Catalog**（`Domain` / `Purpose` / `Keywords` / `不负责什么`）与受控重基线剧本；
4. [`openspec/triggers.md`](../../openspec/triggers.md) 缺少周期巡检与废弃清理触发器，[`tools/openspec/new-change.mjs`](../../tools/openspec/new-change.mjs) 缺少两步窄发现命令提示。

期望结果：配对整个 `openspec/` 软控制面，使任意水平的 Coding Agent 调 `openspec instructions` 时拿到对齐 DSH 插件双面本质、收紧 DAG（`proposal → specs → design → tasks`）、支持两步窄发现与高信噪比 delta 约束的精准指导。

## 当前情况

- 活卡 0，active change 0；`openspec validate --all --strict` 与 `pnpm verify:fast` 绿；
- 详尽诊断见 [`diagnosis-and-guardrails.md`](../../research/2026-11-30-openspec-specs-truth-and-governance/diagnosis-and-guardrails.md)。

## 未决问题

- 无未决问题；目标架构已在 [`rebaseline-mapping.md`](../../research/2026-11-30-openspec-specs-truth-and-governance/rebaseline-mapping.md) 定性。

## 下一步

1. 转入 `待落地` 并创建 `openspec-control-plane-and-catalog`（`skip_specs: true`，纯 tooling/process/schema 变更）。
2. 按 AC1–AC5 实施并实测 `openspec instructions {proposal,specs,design,tasks,apply,archive} --json`、`pnpm openspec:check`、`pnpm verify:fast` 与 `pnpm test` 相关套件。

## 方案与取舍

- **收紧 `bizsim` schema DAG 为 `design.requires: [proposal, specs]`**：当变更声明 `skip_specs: true` 时，OpenSpec `ArtifactGraph` 原生将 `specs` 标为 `skipped` 并立即解锁 `design`；当变更需要写 delta 时，强制设计读取行为契约再展开实现，消除 `specs` 与 `design` 脱节。
- **不新增第二个 `bizsim-compact` schema**：按 OpenSpec 原生模型，日常变更留在唯一 `bizsim` schema，低频结构迁移走受控重基线剧本，避免维护两套 schema 漂移。
- **`config.yaml#context` 保持短而恒定**：不把完整 Catalog 或流程手册复制进 `context`（防上下文膨胀与第二事实源）；Catalog 保持外部薄表、由 `process` 门禁 1:1 校验。

## 验收标准

- **AC1**：`openspec/config.yaml` 精炼 `context`（明确 DSH 插件双面本质、主 Spec 仅外部行为、Catalog 仅导航、Path 为稳定身份），补全 `rules.specs`（两步发现、优先 `MODIFIED`/`REMOVED`、禁止内部符号/仓库 lint/Bug 单号/死版本、覆盖模型可见面）并补强 `operations.{apply,archive}.guidance`。
- **AC2**：`openspec/schemas/bizsim/schema.yaml` 收紧 `design.requires: [proposal, specs]`，重写 `proposal`/`specs`/`design`/`tasks`/`apply` 指令贴合 DSH 插件双面模型与柔韧 Capability 增长原则，保持 `tests/checks/test/lane-ssot.test.mjs` 全绿；`templates/spec.md` 与 `templates/design.md` 与 schema 指令 1:1 对齐（`spec.md` 并列提示 `MODIFIED`/`ADDED`/`REMOVED`/`RENAMED`）。
- **AC3**：`openspec/methods/issues-to-openspec.md` 升级为薄 Capability Catalog（保留当前 13 域与盘面 1:1 对齐，新增 `Domain`/`Purpose`/`Keywords`/`不负责什么` 列，供 Issue 3 重基线直接切 5 域 17 能力），并补充“日常迭代 vs 受控重基线”边界与 9 步检查清单。
- **AC4**：`openspec/triggers.md` 新增周期巡检/容量水位/废弃清扫触发器；`tools/openspec/new-change.mjs` 输出两步窄发现命令提示（`openspec instructions` + `openspec show --no-scenarios`）。
- **AC5**：实测 `openspec schema validate bizsim`、`openspec instructions {proposal,specs,design,tasks,apply,archive} --json`（临时验证 change 后清理）、`pnpm openspec:check`、`pnpm verify:fast` 与 `tests/checks/test/lane-ssot.test.mjs`、`tests/checks/gates/schema-gate.test.mjs` 全部通过。

## Change map

- change_count: 1
- changes: `openspec-control-plane-and-catalog`
- why_this_many: 单一工具链/控制面契约（`config.yaml`、`schemas/bizsim/`、薄 Catalog、`triggers.md`、`new-change.mjs`），无产品运行时行为变化，用 1 个 `skip_specs: true` 变更一次落地。
- not_split_because: `config.yaml` 的 `rules` 与 `schemas/bizsim/schema.yaml` 的 artifact ID/DAG 及模板互为一体，拆分会导致中间态双重契约漂移。
- landing_order: 1/1（Phase 1 第 1 步，先于 Issue 2 硬门禁与 Phase 2 存量重基线）

## 落地关联

- change: `openspec-control-plane-and-catalog` (archived 2026-11-30)
