# Proposal: 2026-12-21-guard-decision-table-hostile-shape

## Why

E/F/G 的 reviewer 在实现和 `pnpm verify` 已通过后仍连续指出新 guard 自己的问题：v8 navigation 与 gates/structure 各自算 gate line；rerun 水位修正又引入三种新错判；`adoptionGuardsRejection` 在 malformed `conditions` 上抛；`invalidatePresentEvidence` 对 symlink 删了外部文件。**新 guard 是新契约，不是修复的附属品**（Round 1 复盘 §4 / §5.5）。

## 可观察断言

- 入口: `pnpm test:spec`（`tests/lib/gates/hostile-artifact-matrix.spec.ts`）+ `openspec/schemas/bizsim/templates/design.md`、`openspec/methods/bug-fix.md`。
- 看到: design 模板有六格 `Guard Decision Table`，bug-fix 方法要求 reviewer 第一轮逐格 falsify；共享 hostile-artifact 矩阵先断言 baseline 的 brief / final / PEV 全绿，再把同一个坏 artifact 喂给 `runGate` 的 brief / final / PEV / all：消费该 artifact 的 gate 返回 `{ok:false, errors}` 且错误点名 artifact，四个入口都不抛、不带宿主绝对路径。
- 反例: 把 `evaluateGate` 的 catch 去掉（恢复 gate 抛错），矩阵变红；恢复则绿。

## What Changes

- `openspec/schemas/bizsim/templates/design.md` 增加 `Guard Decision Table`：六格 缺省 / malformed / 旧版本或旧身份 / 新身份 / 同 session & 新 session / 失败后重试，治理 guard 另加 symlink / 不可读输入。
- `openspec/methods/bug-fix.md` Step 6 / Step 8 写明先填决策表、reviewer 第一轮逐格 falsify。
- 新增 `tests/lib/gates/hostile-artifact-matrix.spec.ts`：先断言 baseline 的 brief / final / PEV 全绿；state.json hostile 形态（missing 暂缺，见 BUG-857）+ DECISION.json / DECISIONS.md / FINAL.md / ASSESSMENT.md 目录形态逐 gate（brief / final / pev / all）断言：消费该 artifact 的 gate 返回 `{ok:false, errors}` 且错误点名 artifact，不抛异常、无绝对路径。
- `tests/lib/README.md` suite 表与 `docs/engineering/testing.md` 入口。
- 新发现的两个 gate totality 缺口记在 `BUG-857`（`state.json` missing 的绝对路径泄漏）与 `BUG-858`（`checkBrief` 目录直抛）；矩阵暂时排除 state.json missing 行并在注释引用 BUG-857。
- 明确不做：不改运行时；不修 BUG-857 / BUG-858；不新建 gate 框架。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `openspec/schemas/bizsim/templates/design.md`, `openspec/methods/bug-fix.md`, `tests/lib/gates/hostile-artifact-matrix.spec.ts`, `tests/lib/README.md`, `docs/engineering/testing.md`
- Compatibility: docs/tests only.
- Acceptance: new matrix; `pnpm test:spec`; `pnpm verify`.

## Decomposition

- source_issue: `2026-12-21-guard-decision-table-hostile-shape`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 决策表与 hostile-shape 矩阵是同一个「新 guard 按契约测」的资产，不拆。
- not_split_because: 模板要求与测试证据互为验收。
- landing_order: 1/1

## Change Focus

- primary owner: `tests/lib/gates/hostile-artifact-matrix.spec.ts`
- seam: gate
- bounded question: 一个新 guard 有没有六格决策表，且同一个坏 artifact 喂给每个 gate 都返回结构化失败而不是 throw / 泄漏宿主路径？
- adjacent contracts: `openspec/methods/bug-fix.md`, `openspec/schemas/bizsim/templates/design.md`, `tests/helpers/adversarial.ts`
- evidence seam: `tests/lib/gates/hostile-artifact-matrix.spec.ts`
- not in scope: 运行时修改；修复 BUG-857 / BUG-858；新的 gate 框架
- triggered policies: `openspec/rejected/repo.md` R-049, R-052, R-053, R-057 (checked; no new rejected route)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/lib/gates/hostile-artifact-matrix.spec.ts`
- discovery entry: `docs/engineering/testing.md` (Guard decision table and hostile-artifact matrix)
- earliest capture layer: `tests/lib/gates/hostile-artifact-matrix.spec.ts`
