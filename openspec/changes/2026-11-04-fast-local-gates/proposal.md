# Proposal: 2026-11-04-fast-local-gates

## Why

Every commit currently runs `pnpm verify` + `pnpm test`, including the open and
archive commits of every change, which are documentation-only. The test suite
also re-runs the real tarball install that `pnpm verify` has just done, so the
same 45–250s proof is paid twice. In the 2026-11-04 quality program this turned
15 commits into a multi-hour loop once external load rose.

## What Changes

- `pnpm verify:fast` runs every gate except `pack-artifact` and `pack-install`;
  the report records the skipped gates and the CLI prints `SKIP`.
- `dev/hooks/pre-commit` classifies the staged paths: `_backlog/`, `openspec/`,
  `docs/`, and root `*.md` use fast verify; code, tests, fixtures, or config use
  full `verify` + `test`.
- `dev/hooks/pre-push` runs the full `pnpm verify` + `pnpm test`; CI keeps
  running verify, test, and coverage.
- `tests/checks/install-gate.test.mjs` reuses a passing `pack-install` result
  from `verify` for the same staged tree (30-minute window) and only runs the
  smoke when no fresh result exists. The real install is executed once on the
  common pre-commit/pre-push path.
- 明确不做：path-to-test selection, caching a gate result, or removing any gate
  from the full surface.

## Capabilities

### New Capabilities

- none: this is local tooling.

### Modified Capabilities

- none: `skip_specs`; no product behavior changes.

## Impact

- Owner files: `package.json`, `checks/verify/verify.mjs`,
  `checks/gates/index.mjs`, `dev/hooks/pre-commit`, new `dev/hooks/pre-push`,
  `tests/checks/local-gates.test.mjs`, `tests/README.md`, `checks/README.md`,
  `dev/README.md`, `docs/guides/60-dev-loop.md`, `AGENTS.md`, D106.
- Compatibility: no product artifact or schema change. A docs-only commit no
  longer pays for pack gates; the full pair still runs at pre-push and CI.
- Acceptance: fast verify skips exactly the two pack gates and can still go red;
  the hooks are path-aware and executable; the install test reuses a fresh
  verify report and falls back to the real gate; a new test pins the wiring.

## Decomposition

- source_issue: `2026-11-04-fast-local-gates`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one gate-selection flag, two hooks, and the removal of the
  duplicate install test share one acceptance surface.
- not_split_because: removing the duplicate install test without pre-push would
  leave a local gap; adding pre-push without the duplicate removal keeps the
  slow proof twice.
- landing_order: none

## Change Focus

- primary owner: `checks/verify/verify.mjs` + `dev/hooks/`
- seam: gate
- bounded question: can a docs-only commit skip the pack gates and the full
  suite while push/CI still proves the full surface?
- adjacent contracts: `pack-install` ownership; the pre-commit hook; CI
- evidence seam: `tests/checks/local-gates.test.mjs` + a fast/full verify run
- not in scope: path-to-suite selection, gate-result caching, CI changes
- triggered policies: `openspec/policies/evidence-and-claims.md` (a gate must
  go red; skipped gates are named), `openspec/policies/simple-reliable-control.md`
  (one install owner)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/verify/verify.mjs` (`--skip-pack`) + `dev/hooks/`
- discovery entry: `dev/README.md` + `docs/guides/60-dev-loop.md`
- earliest capture layer: `tests/checks/local-gates.test.mjs`
