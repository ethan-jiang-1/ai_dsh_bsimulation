# Proposal: 2026-12-21-hostile-artifact-gate-totality

## Why

`2026-12-21-guard-decision-table-hostile-shape` 的 hostile-artifact 矩阵发现两处 gate totality 缺口，共享同一条 requirement（`openspec/specs/run/gates/spec.md` "Case artifact reads stay contained and fail closed on wrong file kinds"）：

- BUG-857：`state.json` 缺失时，`runGate(runDir, 'brief' | 'final' | 'pev' | 'all')` 的错误是 `state: state.json missing in <绝对 runDir>`，泄漏宿主绝对路径。
- BUG-858：`assessment/ASSESSMENT.md` 是目录时，直接调用 `checkBrief(runDir)` 抛 `ArtifactReadError`，而不是返回 `{ok:false, errors}`（经 `runGate` 才被兜住）。

## 可观察断言

- 入口: `pnpm test:spec` — `tests/lib/gates/hostile-artifact-matrix.spec.ts`
- 看到: `state.json` 缺失时 `runGate` 的 brief / final / pev / all 都返回 `{ok:false, errors}`，错误为 `state: state.json is missing`（不含 runDir）；`checkBrief(runDir)` 对目录 ASSESSMENT.md 返回 `{ok:false, errors}` 而不抛；矩阵的 `state.json missing` 行重新纳入。
- 反例: 恢复 `state.ts` 的旧 message 或 `checkBrief` 的旧 catch → 两条新回归各自变红；恢复修复 → 绿。

## What Changes

- `packages/bizsim-pack/src/lib/state.ts`：`readState` 两处 missing 分支去掉 `${runDir}`，改成 `state.json is missing`。
- `packages/bizsim-pack/src/lib/gates/brief.ts`：`checkBrief` 的外层 catch 把 `isArtifactReadError` 转成 `{ok:false, errors:[errorMessageOf(error)]}`（与 GrammarError 分支并列）。
- `tests/lib/gates/hostile-artifact-matrix.spec.ts`：恢复 `state.json missing` 矩阵行，并新增两条按卡回归：`state.json missing is rejected without leaking the run dir`、`checkBrief returns data when ASSESSMENT.md is a directory`；再加 `direct gate functions stay total on the hostile artifacts` 扫过全部 16 个 gate 函数。
- 扫描发现同机制兄弟：`checkAssessment`（ASSESSMENT.md 目录）、`checkAssessment`/`checkFinal`/`checkSources`（`assessment/DECISIONS.md` 目录）、`checkAssessment`/`checkAuthorize`/`checkFinal`/`checkFrame`/`checkReview`（`decisions/DECISIONS.md` 目录）也直抛 ArtifactReadError。新增 `packages/bizsim-pack/src/lib/gates/gate-data.ts` 的 `gateData` 包住 assessment / authorize / frame / review / sources 五个 gate；`checkFinal` 补 `isArtifactReadError` 分支。
- `probes/analyze/defect-families.json`：按 closeout 规则登记新 family `hostile-artifact-gate-totality`（label/owner/asset/status）。
- 明确不做：不改 `runGate` 的 catch，不动 vendor；同 contract 的 gate 直抛兄弟在本 change 的 sweep 里一起修（见下）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/gate-data.ts`, `packages/bizsim-pack/src/lib/gates/{assessment,authorize,frame,review,sources,final}.ts`, `tests/lib/gates/hostile-artifact-matrix.spec.ts`, `tests/cli/commands-errors.spec.ts`, `tests/cli/concurrency.e2e.ts`, `tests/lib/run/lock-internals.spec.ts`, `probes/analyze/defect-families.json`
- Compatibility: 错误文案去掉了路径；无 API 变化。
- Acceptance: 两条新回归 + hostile-artifact 矩阵；`pnpm test:spec`、`pnpm test:e2e`、`pnpm verify`。

## Decomposition

- source_issue: `BUG-857-hostile-artifact-gate-totality-gaps`
- change_count: 1
- this_change: 1/1
- carried_issues: `BUG-858-checkbrief-directory-throw`
- why_this_many: one contract family: gate artifact reads return contained data (no host path, no throw) on hostile shapes; 2 cards, one landing.
- not_split_because: the same requirement and the same matrix asset; one diff, one review.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/state.ts`
- seam: gate
- bounded question: hostile artifact 的 gate 读取是否返回 contained data（无宿主路径、不向调用者抛错）？
- adjacent contracts: `openspec/specs/run/gates/spec.md`, `tests/lib/gates/hostile-artifact-matrix.spec.ts`
- evidence seam: `tests/lib/gates/hostile-artifact-matrix.spec.ts`
- not in scope: `runGate` 的 catch；vendor
- triggered policies: `openspec/rejected/repo.md` R-049, R-052, R-053, R-057 (checked; no new rejected route)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/gate-data.ts`
- discovery entry: `tests/lib/gates/hostile-artifact-matrix.spec.ts`
- earliest capture layer: `tests/lib/gates/hostile-artifact-matrix.spec.ts`
