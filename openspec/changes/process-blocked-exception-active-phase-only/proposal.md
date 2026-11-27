# Proposal: process-blocked-exception-active-phase-only

## Why

When a run has `status: 'blocked'`, `exceptionOf` in `packages/bizsim-pack/src/cockpit/process.mjs` evaluates `if (state.status === 'blocked') return { key: 'blocked' };` across all 8 phases in `PHASES.map(...)`. Completed (`done`) and future (`pending`/`skipped`) phases therefore carry `{ key: 'blocked' }`, causing `ProcessTab` to repeat the red blocked banner across every phase row and eight duplicate exception entries.

## 可观察断言

- 入口: 打开处于 `status: "blocked"` 的案件并进入右侧栏 `BizSim -> 过程 / Process`
- 看到: 只有当前阻塞阶段携带 `运行已暂停：需人工处置` 红字异常，已完成和未开始阶段不再群发阻塞告警
- 反例: 若 `exceptionOf` 在 `state.status === 'blocked'` 时忽略 `phase.state === 'blocked'` 检查，新增回归测试 `tests/lib/cockpit/cockpit-process.spec.mjs :: buildProcessDetail attaches blocked exception only to the active blocked phase` 立即变红

## What Changes

- Scope the `state.status === 'blocked'` check in `exceptionOf` (`packages/bizsim-pack/src/cockpit/process.mjs`) to `phase.state === 'blocked'`.
- Add a regression test in `tests/lib/cockpit/cockpit-process.spec.mjs`.
- 明确不做：不改变 `phaseStates`、`reviewed` 上的 `pev.verdict === 'fail'`（`validation` 异常），也不改变单个阻塞阶段的 `gate` 异常行为。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: Ensure `buildProcessDetail` scopes the `blocked` phase exception strictly to phases in `'blocked'` state.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/process.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`
- Compatibility: `done`, `pending`, `skipped`, and `n/a` phases retain `exception: null` under `status: 'blocked'` unless overridden by `reviewed` PEV failure or gate failure.
- Acceptance: `tests/lib/cockpit/cockpit-process.spec.mjs` passes after failing red under the unfixed condition (`BUG-309`).

## Decomposition

- source_issue: `BUG-309-process-blocked-stamps-all-phases`
- change_count: 1
- this_change: process-blocked-exception-active-phase-only
- carried_issues: none
- why_this_many: Single predicate fix in `exceptionOf`.
- not_split_because: Self-contained server projection defect.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/process.mjs`
- seam: ui
- bounded question: Which phases should receive `{ key: 'blocked' }` from `exceptionOf` when `state.status === 'blocked'`?
- adjacent contracts: `phaseStates` and `pev` validation failure in `cockpit/process.mjs`
- evidence seam: `tests/lib/cockpit/cockpit-process.spec.mjs`
- not in scope: Client `ProcessTab` UI layout or `BUG-306` `closedDelivered`/subagent handling
- triggered policies: none

## Approval

- none: not a protected surface
- decision: approved

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/process.mjs`
- discovery entry: `ProcessTab`
- earliest capture layer: cockpit projection
