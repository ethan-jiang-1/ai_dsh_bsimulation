# Proposal: suite-set-census

## Why

Hiding one suite is enough to lose evidence without a red gate. Rename
`tests/lib/run/run.spec.mjs` to `run.spec.mjs.hidden` and
`node checks/test/run.mjs --list` reports `spec: 65` instead of 66, while
`tests/checks/suite-discovery.test.mjs` still passes 5/5. The live-tree check
only asserts `files.length > 100`; nothing records the suite set that existed
before the move.

Contract: `tests/checks/suite-discovery.test.mjs` is the discovery guard, and
the runner is the one place that selects evidence. A move that drops a suite, or
changes its lane, must be a visible diff against a tracked baseline, not a
smaller green run.

Source card: [`BUG-079`](../../../_backlog/bugs/BUG-079-suite-discovery-no-census.md).

## 可观察断言

- 入口: `node checks/test/run.mjs --list` and `node --test tests/checks/suite-discovery.test.mjs` after hiding a suite or renaming its suffix.
- 看到: the runner and the test both name the missing/changed suite with its lane; a legitimate addition is accepted after `pnpm test:census`; `--list` keeps its per-lane output on a matching tree.
- 反例: delete one entry from the tracked census; the new live-tree test goes red with the suite path and lane.

## What Changes

- `checks/test/lanes.mjs` gains `censusErrors`/`writeCensus` over a tracked
  `checks/test/suite-census.json` (path → lane) and one `census.mjs` command to
  regenerate it deliberately.
- `checks/test/run.mjs` refuses to select a lane when the live tree and census
  disagree, before `--list` or a run; the message names every missing, changed,
  or new suite.
- `tests/checks/suite-discovery.test.mjs` asserts the live tree matches the
  census and covers a removed suite, a lane change, and a new suite against a
  temp census.
- `package.json` exposes `pnpm test:census`; `docs/testing.md` and
  `tests/README.md` state that the census is a tracked baseline, not a derived
  output.
- 明确不做：changing lane suffixes, the suite set, any suite's test body, or the
  `--list` output shape on a matching tree.

## Capabilities

### New Capabilities

- none: a dev-gate fix; no product capability changes.

### Modified Capabilities

- none: the discovery guard already owns the suite set; this adds its baseline.

## Impact

- Owner files: `checks/test/lanes.mjs`, `checks/test/run.mjs`, `checks/test/census.mjs`, `checks/test/suite-census.json`, `tests/checks/suite-discovery.test.mjs`, `package.json`, `docs/testing.md`, `tests/README.md`.
- Compatibility: a matching tree keeps the same `--list` output and lane runs;
  only a stale census fails; `pnpm test:census` is the deliberate update path.
- Acceptance: the new census test is red before the census exists and green
  after; `pnpm test:checks`, `pnpm test`, and `prove-red` for BUG-079.

## Decomposition

- source_issue: `BUG-079-suite-discovery-no-census`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one tracked suite baseline and one runner preflight.
- not_split_because: the census data, the comparator, and the runner guard are one selection contract.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `censusErrors` / `writeCensus` in `checks/test/lanes.mjs`
- seam: gate
- bounded question: Did the suite set or a suite's lane change since the last deliberate baseline?
- adjacent contracts: `discover`, `assignLane`, `misdeclaration`, the runner's `--list`.
- evidence seam: `tests/checks/suite-discovery.test.mjs` live-tree and three-direction temp cases, plus `--list` on the live tree.
- not in scope: changing the suite set, lane suffixes, test bodies, or the matching-tree `--list` output.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `censusErrors` in `checks/test/lanes.mjs`
- discovery entry: `pnpm test` / `pnpm test:census` / `node checks/test/run.mjs --list`
- earliest capture layer: the runner preflight before lane selection
