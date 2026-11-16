# Proposal: census-case-baseline

## Why

The suite census fixed BUG-079's silent suite loss, but it records only path
and lane. A suite can lose a whole `test(...)` block while every selection gate
stays green: `run.spec.mjs` dropped from 24 to 23 cases, the suite still passes,
the census still matches, and `--list` still shows the same 169 files
([`BUG-087`](../../../_backlog/bugs/BUG-087-census-misses-test-cases.md)).

Contract: `checks/test/suite-census.json` is the tracked baseline for the suite
set; the pending migration's AC6 asks "the same `test(` count per moved file". A
path/lane census is not that baseline.

## 可观察断言

- 入口: `node --test tests/checks/suite-discovery.test.mjs` and `node checks/test/run.mjs --list` after removing one `test(...)` block from a suite.
- 看到: the census guard names the suite and `census N, live M`; a matching tree stays green; `pnpm test:census` regenerates the baseline with the new count.
- 反例: disable the count comparison; the new count test goes red with a missing `test count changed` error.

## What Changes

- `checks/test/suite-census.json` becomes schema 2: each entry carries `lane`
  and `tests` (the `test(` count for that file).
- `checks/test/lanes.mjs` gains `testCount`; `writeCensus` records the count and
  `censusErrors` reports a count change with the file and expected/observed
  numbers. The runner and the live-tree test inherit it.
- `tests/checks/suite-discovery.test.mjs` adds `the census pins each suite's case count`
  and updates the removed/lane/new fixtures to the schema-2 shape.
- `docs/testing.md` and `tests/README.md` state that the catalog is a path/lane/count
  baseline, not a file list.
- 明确不做：changing the suite set, any test body, lane suffixes, or the `--list`
  output on a matching tree.

## Capabilities

### New Capabilities

- none: a dev-gate baseline; no product capability changes.

### Modified Capabilities

- none: the census is a tracked test-infrastructure baseline.

## Impact

- Owner files: `checks/test/lanes.mjs`, `checks/test/suite-census.json`, `tests/checks/suite-discovery.test.mjs`, `docs/testing.md`, `tests/README.md`.
- Compatibility: a matching tree keeps the same `--list`; a deliberate test
  rename/count change is accepted only through `pnpm test:census`.
- Acceptance: the new count test is red before the comparison; `pnpm test:checks`,
  `pnpm test`, and `prove-red` for BUG-087.

## Decomposition

- source_issue: `BUG-087-census-misses-test-cases`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one tracked baseline and one comparator.
- not_split_because: the schema, writer, and comparator are one census contract.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `censusErrors` / `writeCensus` in `checks/test/lanes.mjs`
- seam: gate
- bounded question: Does the tracked census pin each suite's case count, not only its path and lane?
- adjacent contracts: `discover`, the lane grammar, `--list`, `suite-discovery`.
- evidence seam: `tests/checks/suite-discovery.test.mjs` temp count cases plus the live census.
- not in scope: changing the suite set, any test body, or the `--list` shape.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `censusErrors` / `writeCensus` in `checks/test/lanes.mjs`
- discovery entry: `pnpm test:census` / `pnpm test`
- earliest capture layer: the runner's census preflight and the suite-discovery guard
