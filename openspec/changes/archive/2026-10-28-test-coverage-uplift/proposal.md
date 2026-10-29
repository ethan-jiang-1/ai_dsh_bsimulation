# Proposal: 2026-10-28-test-coverage-uplift

## Why

Phase 1 grouped the test tree, but the suite still lacks a declared type matrix
and leaves important refusal branches untested: `case-archive` is at 38.10%
branch coverage, `case-export` at 56.60%, `case-tar` at 71.88%, `session-log` at
80.36%, `gates/brief` at 73.91%, and `commands/brief` at 50%. A green suite that
does not exercise the failure paths is not a sufficient A− test asset.

## What Changes

- Add a six-row test-type matrix to `tests/README`: unit, contract, CLI,
  installation, dev-gate, and live probe (the last explicitly outside `pnpm test`).
- Add `tests/lib/case/case-archive.test.mjs` and `case-export.test.mjs` for
  refusal and malformed-input paths, not new happy paths.
- Extend existing session-log, gate-brief, and CLI-brief tests for malformed,
  legacy, and no-brief paths.
- Add dependency-free property/loop tests for table parsing, tar path safety,
  and malformed session lines.
- Raise the `test:coverage` branch floor from 75 to 85 after the measured value
  reaches 85.
- 明确不做：no product behavior changes, no jsdom/browser dependency, no
  run-protocol split, and no rewrite of existing assertions.

## Capabilities

### New Capabilities

- none: no behavior owner.

### Modified Capabilities

- none: `skip_specs: true`; test/tooling only.

## Impact

- Owner files: `tests/README.md`, `tests/lib/case/`, `tests/lib/evidence/`,
  `tests/lib/gates/`, `tests/cli/brief.test.mjs`, `package.json`.
- Compatibility: none; public behavior unchanged.
- Acceptance: branch coverage ≥85% (96.07/85.06/96.11 at landing); `pnpm test` green; `pnpm verify` 13 gates;
  type matrix matches the directories; `spec-trace` 1:1.

## Decomposition

- source_issue: `2026-10-28-test-coverage-uplift`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one test-asset delivery; no independent capability or landing
  boundary.
- not_split_because: the type matrix, error tests, and coverage floor share one
  acceptance and one test run; splitting would create half-applied floors.
- landing_order: 2026-10-28-test-coverage-uplift

## Change Focus

- primary owner: tests
- seam: config
- bounded question: can the suite's failure paths and type inventory be made
  explicit enough to hold an 85% branch floor without changing behavior?
- adjacent contracts: `docs/spec-trace.md` proof names; `tests/README` type matrix
- evidence seam: `pnpm test:coverage` >=85 branches; new refusal tests
- not in scope: product code, browser dependency, run-protocol split, new
  behavioral requirements
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/`
- discovery entry: `tests/README.md`
- earliest capture layer: the failing branch fixture
