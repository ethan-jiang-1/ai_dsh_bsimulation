# Design

## Context

Sibling gates already use `readRunState` (`gates/read-state.mjs`) or push `readState` failures into `errors`. `gates/basis.mjs` still had `runVersion(runDir)` catching all errors from `readState(runDir)` and returning `0`, silently downgrading corrupt or symlink-escaped `state.json` into a legacy `v0` pass.

## Goals / Non-Goals

- Goals: use `readRunState(runDir)` in `checkBasis`, push `stateRead.error` into `errors`, and compute `requireFrame` from `stateRead.state?.run_schema_version`.
- Non-Goals: no change to legitimate legacy `state.json` (valid JSON object without `run_schema_version`) skipping `frame_ref`.

## Decisions

- Import `readRunState` from `./read-state.mjs` in `gates/basis.mjs`, removing `readState` import and `runVersion`'s `catch { return 0; }`.

## Alternatives

- `none: readRunState is the shared gate state-read owner`.

## Risks / Trade-offs

- Low risk: matches `gates/sources.mjs`, `gates/structure.mjs`, and CHARTER §3.

## Migration Plan

- None required.
