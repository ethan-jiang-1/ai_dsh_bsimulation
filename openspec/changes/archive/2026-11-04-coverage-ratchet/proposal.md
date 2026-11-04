# Proposal: 2026-11-04-coverage-ratchet

## Why

`pnpm test:coverage` has three global thresholds. A global number cannot see one
file: a new 300-line module at 0% can be averaged away by the existing files, and
the branch number sat only 0.31pp above the floor when this change started. The
floor was real, but it was not a per-file ratchet.

Node 22.23 already emits lcov, so the missing piece is not a coverage tool; it is
a reviewed per-file baseline.

## What Changes

- `test:coverage` writes `runtime/reports/test/lcov.info`; `posttest:coverage`
  runs the per-file gate.
- Add `coverage:gate` and `checks/quality/coverage-baseline.json`:
  - a file absent from the baseline must meet the new-file floor
    (lines/functions 90, branches 85);
  - a product file with no lcov record counts as 0% and fails the floor;
  - a baseline entry with no record fails (stale/renamed);
  - the lcov **total** branch percentage must meet `branchFloor` (85.5); Node
    truncates a decimal `--test-coverage-branches`, so the gate owns this
    number;
  - an existing file below its per-file baseline is an advisory, not a hard
    failure (per-file coverage moved by more than 1pp between identical runs).
- Add branch tests for `adopt`, `compat`, `uninstall`, and `trace --events`; the
  measured branch number moved from 85.31 to 85.71.
- 明确不做：c8/nyc, a product behavior change, a per-function floor (that is the
  later CRAP step), or hiding low-coverage files.

## Capabilities

### New Capabilities

- none: this is repository tooling.

### Modified Capabilities

- none: `skip_specs`; no product behavior changes.

## Impact

- Owner files: `package.json`, new `checks/quality/coverage-gate.mjs`,
  `checks/verify/coverage.mjs`, `checks/quality/coverage-baseline.json`,
  `tests/checks/coverage-gate.test.mjs`, `tests/checks/coverage-scope.test.mjs`,
  the branch tests, `checks/README.md`, `docs/decisions.md`.
- Compatibility: no artifact or schema change; `pnpm test:coverage` now fails on
  a per-file regression, and the branch floor is 85.5.
- Acceptance: lcov emitted; baseline check green on the real tree; fixtures for
  a drop, a new 0% file, and a stale entry each go red; three coverage runs at or
  above 85.5.

## Decomposition

- source_issue: `2026-11-04-coverage-ratchet`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one reporter, one baseline, one gate, and the tests that lift
  the branch floor; the same acceptance surface.
- not_split_because: the gate and baseline must land together; a floor without
  the per-file check was the original gap.
- landing_order: none

## Change Focus

- primary owner: `checks/quality/coverage-gate.mjs`
- seam: gate
- bounded question: can one file's coverage regress while the global number stays
  green?
- adjacent contracts: none product-facing; tests only
- evidence seam: `tests/checks/coverage-gate.test.mjs` + one full coverage run
- not in scope: a coverage tool, a product change, a per-function CRAP gate
- triggered policies: `openspec/policies/evidence-and-claims.md` (a gate must
  prove it can go red), `openspec/policies/simple-reliable-control.md` (one
  checker, one baseline)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/quality/coverage-gate.mjs` +
  `checks/quality/coverage-baseline.json`
- discovery entry: `pnpm test:coverage` → `pnpm coverage:gate`
- earliest capture layer: `tests/checks/coverage-gate.test.mjs`
