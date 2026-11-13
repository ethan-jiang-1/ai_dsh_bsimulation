# Tasks

## 1. Grammar and runner

- [x] 1.1 Red test first: the pure grammar cases in `tests/checks/suite-discovery.test.mjs` fail before `checks/test/lanes.mjs` exists (`assignLane`, `misdeclaration`, `skippedByFile` unresolved).
- [x] 1.2 `checks/test/lanes.mjs`: the lane table, longest-suffix assignment, the path-owned checks lane, the misdeclaration predicate, the JUnit skip counter, `suiteName`.
- [x] 1.3 `checks/test/run.mjs`: discovery, refusal (orphan / misdeclared / empty lane), lane selection, per-lane JUnit, skip-is-red, coverage flags.
- [x] 1.4 53 `git mv` renames to `*.proc.test.mjs` (7 under `tests/checks/` keep the checks lane); no content edits.

## 2. Wiring and policy

- [x] 2.1 `package.json`: `test`, `test:unit`, `test:proc`, `test:entry`, `test:checks`, `test:coverage` delegate; `test:bilingual` follows the renames.
- [x] 2.2 `tests/checks/coverage-scope.test.mjs` follows the coverage flags to the runner; `tests/contracts/doc-structure.test.mjs` strips the lane suffix.
- [x] 2.3 `docs/testing.md`: lanes, change-class table, four rules; linked from `AGENTS.md`, `docs/00-index.md`, `docs/guides/60-dev-loop.md`, `tests/README.md`, `docs/evaluation.md`.
- [x] 2.4 Live references updated to the renamed files (12 files: docs, spec-trace, READMEs, two suite self-references); archives not rewritten.

## 3. Sighting

- [x] 3.1 Real entry: a developer runs `pnpm test:unit` and `pnpm test` in the repo; the runner prints `test: 60 file(s) (unit=60) in 3.3s` and `test: 153 file(s) (checks=47 unit=60 proc=46 entry=0) in 31.9s`, plus `SKIP lane entry: no suites yet (owner: client-module-graph)`.
- [x] 3.2 Falsifier: rename `did-settlement.proc.test.mjs` → `did-settlement.test.mjs`; `node checks/test/run.mjs --list` exits 2 with `unit-lane suites must not spawn … (calls initViaCli())`; restore exits 0. Add `test.skip(...)` to a unit suite; `pnpm test:unit` exits 1 with `tests/lib/gates/posture.test.mjs: 1 skipped case(s) in lane unit`; remove it, exits 0.

## Delivery Record

- 外部行为: `pnpm test` still runs every keyless suite in one process and writes `runtime/reports/test/junit.xml`, but discovery is now the lane table: each suite declares its cost and entry by suffix (`*.test.mjs` unit, `*.proc.test.mjs` proc, `*.entry.test.mjs` entry, `tests/checks/` checks). `pnpm test:unit` runs only the in-process lane in seconds; the runner refuses an orphan, a unit suite that spawns, and a skipped case in a required lane. `pnpm test:coverage` keeps the same scope, thresholds, lcov path, and post-step. A new page `docs/testing.md` is the one place to choose evidence.
- 影响面: `checks/test/lanes.mjs`, `checks/test/run.mjs`, `package.json`, 53 renames under `tests/`, `tests/checks/suite-discovery.test.mjs`, `tests/checks/coverage-scope.test.mjs`, `tests/contracts/doc-structure.test.mjs`, `docs/testing.md`, `AGENTS.md`, `docs/00-index.md`, `docs/guides/60-dev-loop.md`, `docs/evaluation.md`, `tests/README.md`, 12 live-reference files.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node checks/test/run.mjs --lane unit` — 465 pass, 0 fail, 3.3s; `--lane checks` — 265 pass, 4.9s; `--lane proc` — 400 pass, 28.5s; `pnpm test` — 1,130 pass, 0 skipped, 31.9s (the corpus grew from 1,126 by the four new grammar tests); `pnpm test:coverage` — 1,130 pass, 36.3s, lines 97.14 / branches 85.98 / functions 98.27, `coverage: PASS (87 product file(s))`; `pnpm test:bilingual` — 80 pass, 2.5s; `pnpm verify:fast` — 15 gates PASS.
- 证据坐标: `runtime/reports/test/junit.xml` (all), `junit-unit.xml` / `junit-proc.xml` / `junit-checks.xml` (lane runs), `runtime/reports/test/lcov.info`, `runtime/reports/verify/latest.json`.
- 先红检查: (1) misdeclaration — `git mv tests/lib/gates/did-settlement.proc.test.mjs tests/lib/gates/did-settlement.test.mjs` then `node checks/test/run.mjs --list` exits 2, stderr `unit-lane suites must not spawn; rename them to *.proc.test.mjs: tests/lib/gates/did-settlement.test.mjs (calls initViaCli())`; restored → exit 0. (2) skip — append `test.skip('temporary skip control', () => {})` to `tests/lib/gates/posture.test.mjs`, `node checks/test/run.mjs --lane unit` exits 1 with `tests/lib/gates/posture.test.mjs: 1 skipped case(s) in lane unit`; removed → exit 0.
- 未执行的检查: `pack-artifact` and `pack-install` were skipped by the fast gate; this change touches only the test entry and docs, not the pack. The `entry` lane has no suites yet (owner `client-module-graph`); `test:entry` refuses without `--allow-empty`, and the package script passes it so the empty state prints. No live page/model run was needed. Coverage totals moved by ≤0.02pp against identical product source between runs; the gate (and the baseline) is the authority, not the printed total.

## Deviation Register

- none: one lane table, one runner, one policy page; the rename is mechanical and every live reference moved with it. The `entry` lane is deliberately empty and named; the client entry card fills it.
