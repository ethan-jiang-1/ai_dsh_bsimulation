# Proposal: process-superseded-check-fail-resolution

## Why

When a case records a `check:<gate> | FAIL` row in `logs/checks.md` (for example `check:brief | FAIL`), fixes the issue, and proceeds directly via `bsim advance --to reviewed` / `advance --to closed` and `bsim publish` (`accepted_working_view`), `bsim check` intentionally does not append a `check:<gate> | PASS` row. `buildProcessDetail` in `packages/bizsim-pack/src/cockpit/process.mjs` aggregates gates solely by exact `row.gate` string, so `check:brief` keeps `last: "FAIL"`, `stageOf` marks the published `closed` phase as `'blocked'` with `exception: { key: 'gate' }`, and `PHASE_LOG_GATES.reviewed` omits `check:brief` even though `PHASE_GATES.reviewed` enforces `brief` (`BUG-311`).

## 可观察断言

- 入口: 打开已完成 `advance --to closed` 并 `publish`（`status: accepted_working_view`）但历史上曾有 `check:brief FAIL` 的案件，查看右侧栏 `BizSim -> 过程 / Process`（或请求 `/bizsim/projection?detail=process`）。
- 看到: `closed` 阶段显示已完成（`stage: "done"`、`exception: null`、`summary.key: "closedDelivered"`），同时保留历史失败计数（`fails: 1`）；而若在最近一次覆盖 `advance` 之后再次出现未解决的 `check:* FAIL`，则仍显示 `blocked` 与 `{ key: 'gate' }`。
- 反例: 若移除 `process.mjs` 中由覆盖的 `advance:<phase> PASS` 消解历史 `check:<g> FAIL` 的判断，新增回归 `tests/lib/cockpit/cockpit-process.spec.mjs :: closed published run with earlier check:brief FAIL does not render blocked` 立即变红。

## What Changes

- Track resolved `check:<gate>` failures in `packages/bizsim-pack/src/cockpit/process.mjs` when a later `advance:<phase> PASS` re-evaluates and passes `<gate>` per `phaseGates`, resetting resolution if a later `check:<gate> FAIL` occurs.
- Derive `stage: 'done'` for a `closed` + `accepted_working_view` phase when no unresolved gate failure remains, while preserving `state: 'current'` and keeping `fails` counts intact.
- Add `'check:brief'` to `PHASE_LOG_GATES.reviewed` in `packages/bizsim-pack/src/lib/check.mjs`.
- Add regression test in `tests/lib/cockpit/cockpit-process.spec.mjs` and update `openspec/specs/cockpit/spec.md` + `docs/reference/spec-trace.md`.
- 明确不做：不改变 `commands/check.mjs`“通过不写日志”的追加策略，不改变 `phaseStates` 的 `closed.state === 'current'` 约定，也不掩盖晚于最后一次覆盖 `advance` 的 `check:* FAIL`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: Resolve earlier `check:<gate> FAIL` rows when a later covering `advance:<phase> PASS` passes the gate, and render `closed` + `accepted_working_view` without unresolved failures as `stage: 'done'` with `exception: null`.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/lib/check.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`
- Compatibility: Historical `fails` counts remain preserved; post-close or post-advance unresolved `check:* FAIL` rows still block the phase with `{ key: 'gate' }`.
- Acceptance: `tests/lib/cockpit/cockpit-process.spec.mjs` and `tests/lib/gates/gates.spec.mjs` pass after failing red on the unfixed tree (`BUG-311`).

## Decomposition

- source_issue: `BUG-311-cockpit-closed-phase-blocked-by-past-check-fail`
- change_count: 1
- this_change: process-superseded-check-fail-resolution
- carried_issues: none
- why_this_many: One cockpit process gate-resolution contract across `process.mjs` and `check.mjs`.
- not_split_because: `PHASE_LOG_GATES` and `buildProcessDetail` stage derivation implement one process projection rule.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/process.mjs`
- seam: ui
- bounded question: How should `buildProcessDetail` classify historical `check:<gate> FAIL` rows that were re-evaluated and passed by a subsequent `advance:<phase> PASS`?
- adjacent contracts: `phaseGates` and `PHASE_LOG_GATES` in `packages/bizsim-pack/src/lib/check.mjs`
- evidence seam: `tests/lib/cockpit/cockpit-process.spec.mjs`
- not in scope: Changing `bsim check` audit logging or `phaseStates` machine state enum
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/process.mjs`
- discovery entry: `ProcessTab`
- earliest capture layer: cockpit process projection
