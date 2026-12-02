# Proposal: dsh-v4-turn-end-and-child-trace

## Why

Two defects share one DSH v4 turn-provenance contract (`run/gates::Trace gate requires provable turn provenance and goal completion` and `run/gates::The trace gate reports child session evidence`):

1. **`BUG-376`**: Upstream DSH v4 (`vendor/dsh/packages/core/session/src/types.ts::TurnEndReasonMap`) never emits `turn/failed` or `turn/aborted`; failed, aborted, max-tokens, and interrupted turns all emit `type: "turn/end"` with `data.reason.kind !== "completed"`. Because `session-log.mjs` (`summarizeSessionLog`, `sessionTimeline`) and `trajectory-diagnose.mjs` (`applyLifecycleEvent`) only matched phantom `turn/failed` / `turn/aborted` and treated every `turn/end` as normal completion, `bsim check --gate trace`, `bsim trace`, `freezeTraceSummary`, and `diagnoseRun` were completely blind to real DSH v4 model/turn failures.
2. **`BUG-378`**: `trace.mjs::childSessionsForRun` dropped child turn outcome (`turnEnded`, `lastTurnOutcome`, `aborted`, `assistantText`) and `gates/trace.mjs::checkTrace` only checked `!child.unavailable` and preset name, allowing crashed (401/malformed `turn/end` error), permanently stalled (no `turn/end`), or zero-output child subagents to pass `trace` and satisfy required worker roles (`analyst`/`critic`/`panelist`/`validator`).

## 可观察断言

- 入口: `bsim check <run> --gate trace`、`bsim trace <run> --events`、`diagnoseRun(runDir)` 与 `freezeTraceSummary(runDir)`
- 看到: 真实 DSH v4 的非完成 `turn/end`（`reason.kind` 为 `error` / `aborted` / `max-tokens` / `interrupted`）在 Lead 与子代理日志上均使 `trace` 门禁失败、在 `trace`/冻结摘要/`diagnoseRun` 中记入 `aborted` 与非 `end` 结果，且崩溃/卡死/零输出子代理不再被计为已满足必需角色
- 反例: 撤回 `session-log.mjs::classifyTurnEnd` 或 `gates/trace.mjs::checkTrace` 子会话完成校验，两条回归测试（`BUG-376` 与 `BUG-378`）各自立即变红

## What Changes

- Introduce one single-owner classifier `classifyTurnEnd(type, data)` in `packages/bizsim-pack/src/lib/session-log.mjs` covering DSH v4 `turn/end` `data.reason.kind` (`completed` vs `error`/`aborted`/`blocked`/`max-tokens`/`interrupted`/`forked`) and legacy `turn/failed`/`turn/aborted`, plus timeline detail formatting for `turn/end` and `llm/retry`.
- Reuse `classifyTurnEnd` in `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs::applyLifecycleEvent` (deleting the second copy of turn-end classification).
- Propagate `turnEnded`, `lastTurnOutcome`, `aborted`, and `hasAssistantText` in `packages/bizsim-pack/src/lib/trace.mjs::childSessionsForRun` (and show non-completed child outcome in `traceRun`).
- Require child subagents in `packages/bizsim-pack/src/lib/gates/trace.mjs::checkTrace` to have completed `turn/end` (`lastTurnOutcome === 'end'`) and visible assistant output before satisfying required worker roles.
- Pin `classifyTurnEnd` in `tests/contracts/module-surface.spec.mjs`, add per-card regression tests in `tests/lib/evidence/trace.spec.mjs`, and refresh `checks/test/suite-census.json`.
- 明确不做：不改 `cockpit/process.mjs::readSubagents` 的 `{ sessionId, mode, role, available }` 契约；不改 `vendor/dsh`；不触碰会话扫描边界或 `BSIM_HOME`（C4 簇）。

## Capabilities

### New Capabilities

- none: conforms to existing `run/gates` requirements

### Modified Capabilities

- none: contract-conforming cluster fix (`x-conforms-to: run/gates::Trace gate requires provable turn provenance and goal completion`, `run/gates::The trace gate reports child session evidence`)

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, `packages/bizsim-pack/src/lib/trace.mjs`, `packages/bizsim-pack/src/lib/gates/trace.mjs`, `tests/lib/evidence/trace.spec.mjs`, `tests/contracts/module-surface.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: backward-compatible with legacy synthetic `turn/failed`/`turn/aborted` and minimal `turn/end` fixtures omitting `data.reason`; rejects real DSH v4 failed/aborted/stalled Lead and child turns
- Acceptance: `tests/lib/evidence/{trace,session-log,trajectory-interrupted,trajectory-diagnose}.spec.mjs`, `tests/contracts/{module-surface,cockpit-documents}.spec.mjs`, `tests/cli/surface.e2e.mjs`, `pnpm backlog:prove-red` on both cards, `pnpm verify:fast`

## Decomposition

- source_issue: `BUG-376-trace-and-diagnosis-blind-to-dsh-turn-end-error-and-abort`
- change_count: 1
- this_change: 1/1
- carried_issues: `BUG-378-trace-gate-accepts-crashed-and-stalled-child-subagents`
- why_this_many: one contract family (DSH v4 turn-outcome provenance for Lead and child subagents across the trace/diagnosis pipeline); 2 cards, one landing.
- not_split_because: child crash rejection (`BUG-378`) depends directly on `summarizeSessionLog` classifying DSH v4 `turn/end` `data.reason.kind` (`BUG-376`).
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/gates/trace.mjs`
- seam: gate
- bounded question: How are DSH v4 `turn/end` outcomes classified once and enforced for both Lead and child subagents in `trace` and diagnosis?
- adjacent contracts: `run/evidence` (session log reading and trace freezing)
- evidence seam: `tests/lib/evidence/trace.spec.mjs` (in-process `runGate('trace')`, `summarizeSessionLog`, `diagnoseRun`, `traceEvents`, `freezeTraceSummary`)
- not in scope: bounded session bucket scanning / `BSIM_HOME` (BUG-345/346/347/356/392..396); `process.mjs` subagent button schema
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/session-log.mjs::classifyTurnEnd` + `packages/bizsim-pack/src/lib/gates/trace.mjs::checkTrace`
- discovery entry: `tests/lib/evidence/trace.spec.mjs`
- earliest capture layer: `tests/lib/evidence/` (spec lane)
