# Proposal: 2026-10-28-test-tree-layering

## Why

`tests/lib/` holds 43 test files in one flat directory and `tests/helpers/run.mjs`
is a 519-line builder for every run artifact. The README maps help discovery, but
the directory still exposes every seam at once, and the helper's single file
couples unrelated fixtures. This is the main remaining blocker to an A− score on
code/test layering.

## What Changes

- Move the 43 `tests/lib/*.test.mjs` files into seven concern directories:
  `state/`, `gates/`, `evidence/`, `case/`, `host/`, `cockpit/`, `core/`.
- Split `tests/helpers/run.mjs` into thin `tests/helpers/bundle/*` modules and
  leave `run.mjs` as a barrel re-exporting the existing API.
- Update `docs/spec-trace.md` proof paths, `tests/README`, `tests/lib/README`,
  and the test/coverage globs.
- Add a test-layout guard: a flat `tests/lib/*.test.mjs` or an unlisted helper
  module fails the contract suite.
- 明确不做：no test rewrites, no product behavior changes, no spec delta, no
  `run-protocol` split, and no change to test names or assertions.

## Capabilities

### New Capabilities

- none: no behavior owner.

### Modified Capabilities

- none: `skip_specs: true`; this is test/tooling structure.

## Impact

- Owner files: `tests/lib/`, `tests/helpers/`, `tests/README.md`,
  `docs/spec-trace.md`, `package.json`.
- Compatibility: none; all test names and 583 tests stay the same.
- Acceptance: `pnpm verify` 13 gates; `pnpm test` 585; `spec-trace` 1:1;
  layout/map guards green.

## Decomposition

- source_issue: `2026-10-28-test-tree-layering`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: the tree move, helper split, proof updates, and guard share one
  acceptance and must land together to keep proof paths coherent.
- not_split_because: splitting by directory would leave the proof table in a
  half-migrated state and create no independent acceptance boundary.
- landing_order: 2026-10-28-test-tree-layering

## Change Focus

- primary owner: tests
- seam: config
- bounded question: can the 43 lib suites be grouped and the 519-line helper be
  split without changing a test name or a product behavior?
- adjacent contracts: `docs/spec-trace.md` proof paths; `package.json` test globs
- evidence seam: `pnpm test` 583, `spec-trace` 1:1, layout/map guards
- not in scope: test rewrites, product code, run-protocol split, coverage uplift
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/lib/`
- discovery entry: `tests/README.md` and `tests/lib/README.md`
- earliest capture layer: the test directory tree
