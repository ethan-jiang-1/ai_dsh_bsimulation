# Tasks

## 1. Bound the candidate set

- [x] 1.1 Red first: `tests/lib/evidence/session-log-cost.spec.mjs` — add `a child outside
  the parent catalogue is not discovered`, `a catalogued child outside the parent bucket is
  discovered by id`, `a parent outside this home discovers nothing`; run them against the
  old `scanSessionCandidates` path (they go red on the uncatalogued sibling/decoy and on the
  absent-parent case).
- [x] 1.2 `session-log.mjs`: add `childSessionCandidates` (catalog → bucket fallback →
  nothing) and `readCatalogChildIds`; delete `scanSessionCandidates`; make
  `listChildSubagents` consume the new rule.
- [x] 1.3 `trace.mjs`: `childSessionsForRun` reads the named candidates (header verify +
  summarize, keep the workspace match and `unavailable`); `findWorkspaceSessions` leaves the
  child-discovery path.
- [x] 1.4 Update the pinned module surface and the fixtures that encoded the old parentless
  discovery (`session-log.spec.mjs`, `session-log-cost.spec.mjs`, `defensive-coverage.spec.mjs`).

## 2. Sighting

- [x] 2.1 Real entry: run `bsim trace ~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion --json`
  with `DSH_HOME` on the 4.3 GB daily home, on a case-only home, and on a home with 5,000
  decoy sessions; record the timings and the nine child sessions.
- [x] 2.2 Falsifier: restore `scanSessionCandidates` in `childSessionCandidates`; the named
  regression goes red; restore the bound.

## Delivery Record

- 外部行为: `bsim trace --json` and the cockpit process projection list the same child
  sessions, resolved from the parent log's catalog; a parent absent from the home lists no
  children and no longer scans the home.
- 影响面: `packages/bizsim-pack/src/lib/session-log.mjs`,
  `packages/bizsim-pack/src/lib/trace.mjs`,
  `tests/lib/evidence/session-log-cost.spec.mjs`,
  `tests/lib/evidence/session-log.spec.mjs`,
  `tests/lib/evidence/trace.spec.mjs`,
  `tests/contracts/module-surface.spec.mjs`,
  `tests/contracts/defensive-coverage.spec.mjs`,
  `tests/contracts/cockpit-documents.spec.mjs`, `checks/test/suite-census.json`,
  `checks/mutants/baseline.json`
- 验收面: L0, L2
- 证据等级: deterministic test
- 失败类: persistence/read-scope (which candidates a projection reads) and gate input
  (child sessions feed `check --gate trace`/`--gate pev`)
- 选层理由: the bound is a property of the reader over real session logs; an in-process
  `.spec` sees the candidate set and the read shape, which is the cheapest rung that can
  distinguish "read the parent's children" from "read the home". A CLI E2E would add the
  same check at more cost.
- 台阶: 3 (deterministic behavior over a real store layout) + real-entry sighting
- 实际跑了什么: the touched suites (104 cases: session-log, session-log-cost, trace,
  trace-run, trajectory-diagnose, cockpit-process, cockpit-documents, module-surface,
  defensive-coverage) — 104 pass; the gate e2e suite plus `tests/cli/surface.e2e.mjs` —
  106 pass; `pnpm test:spec` — 924 pass / 0 fail (105 files); `pnpm verify:fast` — PASS
  (10s). The full `pnpm test` lane was also run (2,011 cases) but is not green on this
  tree for pre-existing reasons unrelated to the change (artifact record stale since the
  da6c411e cut, stale mutants baseline at HEAD, one cockpit blocked-run e2e; verified by
  stashing this change's pack files), so it is not counted as evidence. Real entry below:
  `bsim trace --json` on
  `~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion` with
  `DSH_HOME` = the 4.3 GB daily home (0.07–0.10s, 0 children without the parent there),
  a case-only home (0.25s, 9 children), and a home with 5,000 decoy sessions (0.27s,
  9 children). Before the change, the same command took 2.69–3.80s on the daily home and
  2.19–2.83s with the 5,000 decoys.
- 证据坐标: `tests/lib/evidence/session-log-cost.spec.mjs` :: `a child outside the parent
  catalogue is not discovered`, `a catalogued child outside the parent bucket is discovered
  by id`, `an external-only catalogue does not fall back to the bucket`, `a parent outside
  this home discovers nothing`; `tests/lib/evidence/trace.spec.mjs` :: `trace child discovery
  ignores a matching child outside the parent catalogue`, `a catalogued child that ran in
  another run of the workspace is not counted`; `tests/lib/evidence/session-log.spec.mjs`
  :: `listChildSubagents and process projection discover bare-UUID DSH subagent sessions`;
  real entry below
- 先红检查: with `session-log.mjs`/`trace.mjs` checked out at `53d4f377` (pre-change), the
  cost suite is 2 pass / 4 fail and `trace.spec.mjs` is 32 pass / 1 fail (39 total, 5 red) —
  `not ok 3 - a child outside the parent catalogue is not discovered`, `not ok 4 - a
  catalogued child outside the parent bucket is discovered by id`, `not ok 5 - an
  external-only catalogue does not fall back to the bucket`, `not ok 6 - a parent outside
  this home discovers nothing`, `not ok 23 - trace child discovery ignores a matching child
  outside the parent catalogue`. The working-directory filter is a restored invariant, not
  a new one, so its test is green on the pre-change source. The change restores 6/6 and
  33/33.
- 未执行的检查: a green full `pnpm test` (see 实际跑了什么 — the remaining failures are
  pre-existing); the live Web process tab (the projection function is exercised, the page
  is not opened)

## Deviation Register

- none: the landing matches the proposal; the parent-log read in the cockpit projection is
  the accepted cost of replacing a bucket scan, recorded in design.md "Risks / Trade-offs".
