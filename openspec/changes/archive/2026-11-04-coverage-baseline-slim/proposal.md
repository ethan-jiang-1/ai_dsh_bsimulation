# Proposal: 2026-11-04-coverage-baseline-slim

## Why

`checks/quality/coverage-baseline.json` keeps line/branch/function metrics for
83 files plus a one-point tolerance. A drop is printed as an advisory, never a
failure; identical runs moved `gates/trace.mjs` by 12pp and `gates/structure.mjs`
by 6pp. The advisory is noise, and the 426-line metric file is data the gate
cannot enforce.

The part worth keeping is concrete: a new file must meet the floor, a known
file with no record is suspicious, the path list cannot go stale, and the total
branch percentage must clear 85.5.

## What Changes

- `coverage-baseline.json` becomes `{ branchFloor, newFileFloor, files: [paths] }`;
  the 83 metric entries are gone.
- `coverageProblems` drops metrics-per-file/tolerance/advisory. A file on the
  known list may be below the floor (existing debt); a file absent from it must
  meet the new-file floor; a known file with no lcov record and a stale path
  fail; the total branch floor is a hard error.
- `--update` writes the current `productFiles(root)` path list and preserves the
  floors; no coverage run is needed to update the list.
- `coverage:gate` prints errors only; the advisory line is gone.
- D108 supersedes D105's per-file advisory layer.
- 明确不做：per-file metrics, tolerance, warnings, or a test-isolation fix (a
  future research card if per-file precision is wanted).

## Capabilities

### New Capabilities

- none: this is repository tooling.

### Modified Capabilities

- none: `skip_specs`; no product behavior changes.

## Impact

- Owner files: `checks/quality/coverage-gate.mjs`,
  `checks/quality/coverage-baseline.json`, `checks/verify/coverage.mjs`,
  `tests/checks/coverage-gate.test.mjs`, `checks/README.md`, `docs/decisions.md`.
- Compatibility: no artifact/schema change; a known file can sit below the floor
  (as before); a new file cannot.
- Acceptance: baseline ≤ ~100 lines; no `warnings`/`tolerance`/`metrics` in the
  gate; fixtures cover known-low, new-low, known-no-record, stale, total branch,
  and update; `pnpm test:coverage` passes at ≥85.5.

## Decomposition

- source_issue: `2026-11-04-coverage-baseline-slim`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: gate, baseline, tests, and docs are one acceptance surface.
- not_split_because: changing the gate without the baseline/tests leaves either
  dead data or a mismatch between the two.
- landing_order: none

## Change Focus

- primary owner: `checks/quality/coverage-gate.mjs`
- seam: gate
- bounded question: can the coverage gate protect new files and the total branch
  floor without a per-file advisory nobody reads?
- adjacent contracts: `test:coverage` bottom, `coverage:gate`
- evidence seam: `tests/checks/coverage-gate.test.mjs` + a full coverage run
- not in scope: per-file exact comparison, test-isolation fix, c8/nyc
- triggered policies: `openspec/policies/evidence-and-claims.md` (a gate must be
  able to go red), `openspec/policies/simple-reliable-control.md` (one source)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/quality/coverage-gate.mjs`
- discovery entry: `checks/README.md` + `pnpm test:coverage`
- earliest capture layer: `tests/checks/coverage-gate.test.mjs`
