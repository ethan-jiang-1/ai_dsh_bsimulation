# Design: process-superseded-check-fail-resolution

## Context

`bsim check --gate <g>` appends `check:<g> | FAIL` on failure and omits `PASS` rows on success by design, because `bsim advance --to <phase>` re-evaluates every gate in `phaseGates(runType, phase, version)` and appends `advance:<phase> | PASS`. In `packages/bizsim-pack/src/cockpit/process.mjs`, `aggregateGates` keyed strictly on `row.gate`, so a prior `check:brief | FAIL` stayed `last: "FAIL"` permanently and caused `stageOf` to mark `closed` (`state: 'current'`) as `'blocked'` with `exception: { key: 'gate' }`.

## Goals / Non-Goals

- **Goal**: Mark `check:<g>` failures as resolved when a subsequent `advance:<phase> PASS` covers `g` via `phaseGates`, render `closed` + `accepted_working_view` as `stage: 'done'` when no unresolved fail remains, and include `'check:brief'` in `PHASE_LOG_GATES.reviewed`.
- **Non-Goal**: Do not change `commands/check.mjs` logging behavior or `phaseStates` (`closed.state` remains `'current'` for compatibility).

## Decisions

- Keep the public `gates[]` item shape `{ gate, attempts, fails, last, at }` unchanged in `buildProcessDetail`, and pass an internal `unresolvedFails` set from `aggregateGates` into `stageOf` so `fails` and `last` remain truthful audit records while superseded failures no longer trigger `blocked`.
- In `stageOf(phase, state, unresolvedFails)`: when `phase.state === 'current'`, return `'blocked'` if any `phase.gates` item is in `unresolvedFails` (or any non-check gate has `/FAIL/i.test(gate.last)`), otherwise return `'done'` when `phase.id === 'closed' && state?.status === 'accepted_working_view'`, else `'active'`.

## Alternatives

- Writing `check:<g> | PASS` on every passing `bsim check`: rejected because it alters the append-only audit contract and still wouldn't help runs that fixed artifacts and jumped straight to `bsim advance`.

## Risks / Trade-offs

- If an older run has `advance:<phase> PASS` without `state.run_type` / `state.run_schema_version`, fallback to `state?.run_type ?? 'decision_review'` and `state?.run_schema_version ?? 0` safely resolves standard gates; any `check:* FAIL` occurring *after* the latest covering `advance` re-enters `unresolvedFails`.

## Migration Plan

- Pure read-only derivation change; existing `logs/checks.md` files work immediately with no migration.
