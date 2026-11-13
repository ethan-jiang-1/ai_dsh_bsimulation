# Tasks

## 1. Grammar and rename

- [x] 1.1 Red test first: the suffix-grammar test in `tests/checks/suite-discovery.test.mjs` fails against the old `.proc` grammar and passes once `lanes.mjs` declares spec/e2e/entry/checks.
- [x] 1.2 `checks/test/lanes.mjs`: LANES ids/suffixes, `SUFFIXES`, `isSuiteFile`, lane-aware `suiteName`, and the checks-suffix misdeclaration.
- [x] 1.3 113 `git mv` renames (`60 *.spec.mjs`, `46 *.e2e.mjs`, `7 tests/checks/*.test.mjs`); no content edits.
- [x] 1.4 `package.json`: `test:spec`, `test:e2e`, `test:entry`, `test:checks`; `test:unit` / `test:proc` removed; `test:bilingual` follows the paths.

## 2. References

- [x] 2.1 `docs/testing.md`: lane table, commands, reserved future suffixes, `pnpm test` vs DSH's unit-only `test`.
- [x] 2.2 `tests/README.md`, `AGENTS.md`, `docs/guides/60-dev-loop.md`, `tests/lib/README.md`: lane names, commands, suffix rules.
- [x] 2.3 Live references updated: full paths and bare basenames in docs, spec-trace, cards, test fixtures; archives untouched.
- [x] 2.4 Live issue `test-evidence-shape` acceptance updated to `.e2e.mjs` / 1,132; D127's suffix list superseded by D129.

## 3. Sighting

- [x] 3.1 Real entry: `node checks/test/run.mjs --list` reports `checks 47 / spec 60 / e2e 46 / entry 0`; `pnpm test:spec` runs 60 files in seconds; `pnpm test` runs 153 files, 1,132 cases.
- [x] 3.2 Falsifier: `git mv tests/lib/gates/did-settlement.e2e.mjs tests/lib/gates/did-settlement.spec.mjs` then `node checks/test/run.mjs --list` exits 2 with `tests/lib/gates/did-settlement.spec.mjs (calls initViaCli())`; restored → exit 0.

## Delivery Record

- 外部行为: a test file's suffix now names its evidence type and is exhaustive: `.spec.mjs` in-process, `.e2e.mjs` spawns the product, `.entry.mjs` real browser/host/tarball, `tests/checks/*.test.mjs` the dev gates. The suffixes do not overlap, so a plain glob selects the same lane the runner does. The lane commands are `test:spec` / `test:e2e` / `test:entry` / `test:checks`; `pnpm test` still runs every lane.
- 影响面: `checks/test/lanes.mjs`, `checks/test/run.mjs`, `package.json`, 113 renames under `tests/`, `tests/checks/{suite-discovery,portable-paths,repo-gates}.test.mjs`, `tests/contracts/{doc-structure,client-harness}.spec.mjs`, `docs/testing.md`, `tests/README.md`, `AGENTS.md`, `docs/guides/60-dev-loop.md`, `docs/spec-trace.md`, `docs/decisions.md`, live cards.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node checks/test/run.mjs --list` — checks 47 / spec 60 / e2e 46 / entry 0; `pnpm test` — 153 files, 1,132 pass, 0 skipped, 25.1s; `pnpm test:spec` — 60 files green; `pnpm test:coverage` — 97.17 / 85.96 / 98.27, `coverage: PASS (87 product file(s))`; `pnpm test:bilingual` — 80 pass; `pnpm verify:fast` — 15 gates PASS.
- 证据坐标: `runtime/reports/test/junit.xml`, `junit-spec.xml`, `runtime/reports/test/lcov.info`, `runtime/reports/verify/latest.json`.
- 先红检查: `did-settlement.e2e.mjs` → `.spec.mjs`; `node checks/test/run.mjs --list` exits 2 with `the lane grammar is broken … did-settlement.spec.mjs (calls initViaCli())`; restored → exit 0. The suffix-grammar unit test also fails against the old `.proc` table.
- 未执行的检查: no future `.snapshot` / `.expected.e2e` / `.perf` / `.stress` / `.bench` lane was created (reserved names only); `pack-artifact` / `pack-install` skipped by the fast gate (no pack surface change). No live page/model run was needed.

## Deviation Register

- none: the four suffixes are exhaustive and non-overlapping; `pnpm test` keeps "all lanes" (documented against DSH's unit-only `test`), and the entry lane stays empty with a named owner.
