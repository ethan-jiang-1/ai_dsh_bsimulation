# Proposal: 2026-11-04-local-gates-simplify

## Why

`fast-local-gates` reduced a docs commit from ~65s to 7s, but added a
staged-path classifier, a report-tree/30-minute reuse cache, an install-test
double path, and hook-text tests. That is a second policy for what a gate is,
and a second piece of state, for a saving one command already delivers.

The same change left duplicate proofs elsewhere: CI runs `pnpm test` and then
`pnpm test:coverage` (same suite), and two tests re-run gates that `pnpm verify`
already runs on the real tree.

## What Changes

- `dev/hooks/pre-commit` runs one command: `pnpm verify:fast`; the vendor guard
  stays. `pre-push` remains the full `pnpm verify` + `pnpm test`.
- `checks/verify/verify.mjs` no longer writes `tree` (the reuse cache is gone).
- `tests/checks/install-gate.test.mjs` runs `checkPackInstall` directly again.
- `tests/checks/local-gates.test.mjs` keeps only the `runAllGates` skip behavior.
- CI keyless runs `pnpm verify` + `pnpm test:coverage`; `test:coverage` already
  runs the suite, so the separate `pnpm test` is removed.
- The real-tree assertions in `static-shapes` and `complexity` tests are removed;
  their fixture negative tests stay.
- D107 supersedes D106's classifier/reuse clauses; docs point at the two-tier
  model.
- 明确不做：a spec-trace gate-proof format for the install test (one duplicate
  remains at push/CI), path-to-test selection, gate caching, CI job changes.

## Capabilities

### New Capabilities

- none: local tooling and tests.

### Modified Capabilities

- none: `skip_specs`; no product behavior changes.

## Impact

- Owner files: `dev/hooks/pre-commit`, `checks/verify/verify.mjs`,
  `tests/checks/install-gate.test.mjs`, `tests/checks/local-gates.test.mjs`,
  `tests/checks/static-shapes.test.mjs`, `tests/checks/complexity.test.mjs`,
  `.github/workflows/release-canary.yml`, `AGENTS.md`, `dev/README.md`,
  `docs/guides/60-dev-loop.md`, `docs/guides/64-repo-hygiene.md`,
  `checks/README.md`, `tests/README.md`, `docs/decisions.md`.
- Compatibility: no artifact/schema change; every commit is 7s, push is full;
  CI loses a duplicate suite run.
- Acceptance: pre-commit has no classifier; verify reports no `tree`; install
  test is direct; CI runs coverage once; fixture tests still go red on their
  negative cases.

## Decomposition

- source_issue: `2026-11-04-local-gates-simplify`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one simplification of the local proof boundary, plus the two
  duplicate real-tree proofs and the CI duplicate that belong to the same
  acceptance surface.
- not_split_because: removing the cache without restoring the direct test or the
  CI run leaves a hole; splitting would land half a boundary.
- landing_order: none

## Change Focus

- primary owner: `dev/hooks/pre-commit` + `checks/verify/verify.mjs`
- seam: gate
- bounded question: what is the smallest local gate that still proves the full
  surface at push/CI?
- adjacent contracts: `pack-install` ownership; CI workflow
- evidence seam: `pnpm verify:fast` 7s; full verify 25s; test 40s; CI diff
- not in scope: spec-trace gate proofs, test selection by path, caching
- triggered policies: `openspec/policies/simple-reliable-control.md` (one
  decision), `openspec/policies/evidence-and-claims.md` (skipped gates named)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `dev/hooks/pre-commit` + `checks/verify/verify.mjs`
- discovery entry: `dev/README.md` + `docs/guides/60-dev-loop.md`
- earliest capture layer: `tests/checks/local-gates.test.mjs`
