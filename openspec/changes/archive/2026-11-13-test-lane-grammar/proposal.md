# Proposal: test-lane-grammar

## Why

The keyless suite is one command over one glob: 153 files and 1,130 cases in a
single ~32–41s pool. The directory names the subject (`lib/`, `cli/`,
`contracts/`), not the cost or the entry, so 53 suites that spawn `bsim` live
beside millisecond unit cases; the `tests/lib/README.md` list already names 21 of
them, but knowing which are expensive changed nothing about what ran. A new
suite is discovered only if one of five handwritten globs happens to reach it,
and the `test` script cannot express exclusion, so a `*.proc.test.mjs` rename
would still land in the unit glob. Skips are counted by convention, not by a
gate: 0 today, invisible tomorrow. And there is no single page that answers
"which evidence does this change need?" — the answer is spread across
`tests/README`, `docs/evaluation.md`, `CHARTER.md`, and the dev loop.

The gap is not coverage; it is selection. This change makes the cost and the
entry of every suite a declaration the runner enforces, and gives the choice one
home.

## 可观察断言

- 入口: a developer runs `pnpm test:unit` or `pnpm test` in a checkout; the
  runner prints the lane counts and one honest line per empty lane.
- 看到: `pnpm test:unit` finishes in seconds and contains no suite that spawns;
  `pnpm test` still passes 1,130 cases with 0 skipped; renaming a
  `*.proc.test.mjs` back to `*.test.mjs` makes the run refuse and name the file
  and the call; adding `test.skip` to a required lane fails the run.
- 反例: rename `tests/lib/gates/did-settlement.proc.test.mjs` to
  `did-settlement.test.mjs` and run `node checks/test/run.mjs --list`; the run
  must exit 2 with `unit-lane suites must not spawn … (calls initViaCli())`.
  Restore the name and it lists. Add `test.skip(...)` to a unit suite and run
  `pnpm test:unit`; it must exit 1 naming the skipped case.

## What Changes

- `checks/test/lanes.mjs`: the lane table and the pure grammar — `assignLane`,
  `discover`, `misdeclaration`, `laneViolations`, `suiteName`, `skippedByFile`.
- `checks/test/run.mjs`: the one test entry — discovery, lane selection, the
  misdeclaration refusal, per-lane JUnit, skip-is-red, and the coverage flags.
- `package.json`: `test`, `test:unit`, `test:proc`, `test:entry`, `test:checks`,
  and `test:coverage` delegate to the runner; `test:bilingual` follows the
  renamed files.
- 53 renames: every suite that spawns becomes `*.proc.test.mjs` (7 of them live
  under `tests/checks/` and stay in the path-owned checks lane).
- `tests/checks/suite-discovery.test.mjs`: the grammar's pure cases plus the live
  tree check (no orphan, no misdeclared unit suite).
- `tests/checks/coverage-scope.test.mjs`: follows the coverage flags to the
  runner and keeps the same guards.
- `tests/contracts/doc-structure.test.mjs`: lane-aware suite names.
- `docs/testing.md`: the policy page (lanes, change-class table, four rules);
  linked from `AGENTS.md`, `docs/00-index.md`, `docs/guides/60-dev-loop.md`,
  `tests/README.md`, and `docs/evaluation.md`.
- 明确不做：no product behavior; no test content rewrite; no vitest migration; no
  coverage-floor change; no pre-commit hook change; the `entry` lane stays empty
  (owner `client-module-graph`).

## Capabilities

### New Capabilities

- none: the change shapes the test harness; no product capability moves.

### Modified Capabilities

- none: no delta spec; the change is `skip_specs: true`.

## Impact

- Owner files: `checks/test/lanes.mjs`, `checks/test/run.mjs`, `package.json`,
  `tests/**` (53 renames + 3 suite edits), `docs/testing.md`, `AGENTS.md`,
  `docs/00-index.md`, `docs/guides/60-dev-loop.md`, `tests/README.md`,
  `docs/evaluation.md`.
- Compatibility: `pnpm test` keeps its meaning (all lanes) and its JUnit at
  `runtime/reports/test/junit.xml`; lane runs add `junit-<lane>.xml`. Coverage
  flags move from `package.json` to the runner; `test:coverage` keeps the same
  scope, thresholds, lcov path, and post-step. `test:bilingual` keeps its set.
- Acceptance: the runner refuses an orphan, a unit suite that spawns, and a
  skipped case in a required lane; the two red controls above are recorded.

## Decomposition

- source_issue: `2026-11-13-test-evidence-shape`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: three independent landing surfaces (lanes/policy, client module
  graph, model-visible evidence) with different owners, review risk, and
  prerequisites; the lane must land first because the other two run on it.
- not_split_because: the lane table, the runner, and the discovery guard are one
  surface: a table without the runner is prose, and a runner without the guard
  silently runs the wrong lane.
- landing_order: `test-lane-grammar` → `client-module-graph` → `model-visible-evidence`

## Change Focus

- primary owner: `checks/test/run.mjs`
- seam: gate
- bounded question: can every suite declare its cost and entry, and can the
  runner refuse a misdeclaration, an orphan, and a silent skip?
- adjacent contracts: `package.json` scripts; `tests/README` run contract;
  `docs/testing.md` policy; `checks/report/junit.mjs` (read only).
- evidence seam: `tests/checks/suite-discovery.test.mjs` (pure grammar + live tree).
- not in scope: the client module graph; the model-visible evidence; hook changes;
  coverage policy.
- triggered policies: none: tooling change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/test/lanes.mjs`
- discovery entry: `pnpm test` output and the runner's refusal message
- earliest capture layer: the pure grammar test, before any suite runs
